import { nombreMayusculas, normalizarCatalogo, mayusculasAlEscribir } from "./nombres.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getDatabase, ref, get, set, update, remove, query, orderByChild, equalTo, runTransaction, onValue } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBZLk6DfCrt0TmWthRTFoN4JNb7x3FBY-Y",
  authDomain: "racsa-rg.firebaseapp.com",
  databaseURL: "https://racsa-rg-default-rtdb.firebaseio.com",
  projectId: "racsa-rg",
  storageBucket: "racsa-rg.firebasestorage.app",
  messagingSenderId: "348973311556",
  appId: "1:348973311556:web:72cf47c70fc1b6bea7be11"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

import { exportarReporte, crearReporte, descargarExcel, nombreReporte, rangoJornadas, estadoVisible, tieneSalida, huellaJornadas, eliminarSiCoincide, archivoCoincide, EXCEL_MIME } from "./excel.js";
const $=id=>document.getElementById(id);
let currentUser=null,perfil=null,isAdmin=false,scope="",usuarios={},sucursales={},baseJornadas=[],jornadasExcel=[],page=1,ready=false,loading=false,editingBranch=null;
const pageSize=35;
mayusculasAlEscribir($("sucNombre"));
const roleLabels={admin:"Administrador",encargado:"Encargado",empleado:"Empleado"};
const fmtNum=n=>new Intl.NumberFormat("es-MX").format(n);
const hora=ts=>ts?new Intl.DateTimeFormat("es-MX",{hour:"2-digit",minute:"2-digit",hour12:true}).format(ts):"—";
const horaDur=min=>Number.isFinite(min)?Math.floor(min/60)+" h "+min%60+" min":"—";
function calcularMinutos(j){if(!tieneSalida(j))return null;if(Number.isFinite(j.minutos))return Math.max(0,j.minutos);if(j.entradaTs&&j.salidaTs)return Math.max(0,Math.round((j.salidaTs-j.entradaTs)/60000));return null;}
function msg(text="",type=""){const el=$("adminMsg");el.textContent=text;el.className="msg "+type;}
function sucMsg(text="",type=""){const el=$("msgSucursal");el.textContent=text;el.className="msg "+type;}
function node(tag,text="",cls=""){const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;}
function btn(text,fn,cls="btn-mini"){const el=node("button",text,cls);el.type="button";el.onclick=fn;return el;}
function opt(value,label){const o=node("option",label);o.value=value;return o;}
function fillSelect(el,arr,firstValue="",firstLabel="Todos"){const previous=el.value;el.replaceChildren(opt(firstValue,firstLabel),...arr.map(([k,v])=>opt(k,v)));if([...el.options].some(x=>x.value===previous))el.value=previous;else el.value=firstValue;}
function table(headers){const t=node("table","","data-table");const h=node("thead"),r=node("tr");headers.forEach(label=>{const th=node("th",label);th.scope="col";r.append(th);});h.append(r);const body=node("tbody");t.append(h,body);return [t,body];}
function cell(tr,content){const td=node("td");if(content instanceof Node)td.append(content);else td.textContent=content??"—";tr.append(td);return td;}
function empty(el,text){el.replaceChildren(node("div",text,"empty"));}
function selectedLabel(id){return $(id).selectedOptions[0]?.textContent||"Todos";}
function guardAdmin(){if(!ready||!isAdmin)throw new Error("Acción reservada a administradores.");}
async function cargarCatalogos(){
  if(isAdmin){
    const [s,u]=await Promise.all([get(ref(db,"sucursales")),get(ref(db,"usuarios"))]);sucursales=normalizarCatalogo(s.val());usuarios=normalizarCatalogo(u.val());
  }else{
    // Never request the global collections from a supervisor.
    const [s,u]=await Promise.all([get(ref(db,"sucursales/"+scope)),get(query(ref(db,"usuarios"),orderByChild("sucursalId"),equalTo(scope)))]);
    sucursales=normalizarCatalogo(s.exists()?{[scope]:s.val()}:{});usuarios=normalizarCatalogo(Object.fromEntries(Object.entries(u.val()||{}).filter(([,v])=>v?.sucursalId===scope)));
  }
  cargarFiltros();if(isAdmin){renderSucursales();renderUsuarios();}
}
function cargarFiltros(){
  fillSelect($("fSucursal"),Object.entries(sucursales).sort((a,b)=>(a[1].nombre||a[0]).localeCompare(b[1].nombre||b[0])).map(([id,s])=>[id,s.nombre||id]),"","Todas");
  if(!isAdmin){$("fSucursal").replaceChildren(opt(scope,sucursales[scope]?.nombre||scope));$("fSucursal").disabled=true;}
  fillSelect($("fUsuario"),Object.entries(usuarios).sort((a,b)=>(a[1].nombre||"").localeCompare(b[1].nombre||"")).map(([uid,u])=>[uid,u.nombre||uid]),"","Todos");
}
function flatten(data){return Object.entries(data||{}).flatMap(([uid,days])=>Object.entries(days||{}).map(([fechaKey,j])=>({...j,uid,fechaKey,nombre:nombreMayusculas(j?.nombre),sucursalNombre:nombreMayusculas(j?.sucursalNombre)}))).sort((a,b)=>b.fechaKey.localeCompare(a.fechaKey)||(a.nombre||"").localeCompare(b.nombre||""));}
async function cargarJornadas(){
  if(!ready||loading)return;loading=true;$("btnExportarExcel").disabled=true;$("btnLimpiarHistorial").disabled=true;$("btnRefrescarJornadas").disabled=true;jornadasExcel=[];baseJornadas=[];empty($("listaJornadas"),"Cargando registros...");for(const id of ["stTotal","stMin","stHoras","stOpen","stClosed"])$(id).textContent="—";$("reportCount").textContent="Consultando Firebase...";msg();
  try{
    if(isAdmin){baseJornadas=flatten((await get(ref(db,"jornadas"))).val());}
    else{
      const scoped={};
      // Each query filters by the actual historical branch, not just the user's current assignment.
      const ids=Object.keys(usuarios);
      for(let i=0;i<ids.length;i+=12){await Promise.all(ids.slice(i,i+12).map(async uid=>{const s=await get(query(ref(db,"jornadas/"+uid),orderByChild("sucursalId"),equalTo(scope)));scoped[uid]=s.val()||{};}));}
      baseJornadas=flatten(scoped).filter(j=>j.sucursalId===scope);
    }
    if(isAdmin){
      const allBranches=new Map([...Object.entries(sucursales).map(([id,v])=>[id,v.nombre||id]),...baseJornadas.filter(j=>j.sucursalId&&!sucursales[j.sucursalId]).map(j=>[j.sucursalId,j.sucursalNombre||j.sucursalId])]);
      const allUsers=new Map([...Object.entries(usuarios).map(([id,v])=>[id,v.nombre||id]),...baseJornadas.filter(j=>j.uid&&!usuarios[j.uid]).map(j=>[j.uid,j.nombre||j.uid])]);
      fillSelect($("fSucursal"),Array.from(allBranches),"","Todas");fillSelect($("fUsuario"),Array.from(allUsers),"","Todos");
    }
    aplicarFiltros();
  }catch(e){baseJornadas=[];jornadasExcel=[];empty($("listaJornadas"),"No fue posible obtener las jornadas.");$("reportCount").textContent="Sin registros disponibles";$("btnExportarExcel").disabled=true;msg(isAdmin?"No se pudo cargar el historial. Verifica los permisos o la conexión.":"El acceso a las jornadas de esta sucursal no está autorizado o no está disponible. El administrador debe revisar las reglas de Firebase.","err");console.warn(e);}
  finally{loading=false;$("btnRefrescarJornadas").disabled=false;$("btnExportarExcel").disabled=!jornadasExcel.length;$("btnLimpiarHistorial").disabled=!isAdmin||!baseJornadas.length;}
}
function aplicarFiltros(){
  const s=$("fSucursal").value,u=$("fUsuario").value,e=$("fEstado").value,from=$("fFecha").value,to=$("fFechaFin").value;
  if(from&&to&&from>to){msg("La fecha inicial no puede ser posterior a la final.","err");jornadasExcel=[];}
  else {msg();jornadasExcel=baseJornadas.filter(j=>(!s||j.sucursalId===s)&&(!u||j.uid===u)&&(!e||(e==="cerrada"?tieneSalida(j):!tieneSalida(j)))&&(!from||j.fechaKey>=from)&&(!to||j.fechaKey<=to));}
  const total=jornadasExcel.reduce((sum,j)=>sum+(calcularMinutos(j)||0),0);const closed=jornadasExcel.filter(tieneSalida).length;
  $("stTotal").textContent=fmtNum(jornadasExcel.length);$("stMin").textContent=fmtNum(total);$("stHoras").textContent=horaDur(total);$("stOpen").textContent=fmtNum(jornadasExcel.length-closed)+" entradas sin salida";$("stClosed").textContent=fmtNum(closed)+" salidas";$("reportCount").textContent=fmtNum(jornadasExcel.length)+" jornadas en este reporte";$("btnExportarExcel").disabled=!jornadasExcel.length;page=1;renderJornadas();
}
function renderJornadas(){
  const el=$("listaJornadas"),n=jornadasExcel.length,totalPages=Math.max(1,Math.ceil(n/pageSize));page=Math.max(1,Math.min(page,totalPages));$("pageInfo").textContent="Página "+page+" de "+totalPages;$("prevPage").disabled=page<=1;$("nextPage").disabled=page>=totalPages;
  if(!n){empty(el,"No hay jornadas con esos filtros.");return;}
  const [t,b]=table(["Fecha","Empleado","Sucursal","Entrada","Salida","Tiempo","Estado"]);for(const j of jornadasExcel.slice((page-1)*pageSize,page*pageSize)){const tr=node("tr");cell(tr,j.fechaKey.split("-").reverse().join("/"));cell(tr,j.nombre||usuarios[j.uid]?.nombre||"Usuario");cell(tr,j.sucursalNombre||sucursales[j.sucursalId]?.nombre||"—");cell(tr,hora(j.entradaTs));cell(tr,hora(j.salidaTs));cell(tr,horaDur(calcularMinutos(j)));const closed=tieneSalida(j);cell(tr,node("span",estadoVisible(j),"pill "+(closed?"pill-closed":"pill-open")));b.append(tr);}el.replaceChildren(t);
}
function renderSucursales(){
  const el=$("listaSucursales");el.replaceChildren();
  const arr=Object.entries(sucursales).sort((a,b)=>(a[1].nombre||a[0]).localeCompare(b[1].nombre||b[0]));
  if(!arr.length){empty(el,"No hay sucursales.");return;}
  arr.forEach(([id,s])=>{const item=node("article","","item");item.append(node("h3",s.nombre||id,"item-title"),node("p","ID: "+id,"item-sub"),node("p","Latitud: "+s.lat+" · Longitud: "+s.lng,"item-sub"),node("p","Radio autorizado: "+s.radio_m+" m","item-sub"));const actions=node("div","","row-actions");actions.append(btn("Editar",()=>{editingBranch=id;$("sucId").value=id;$("sucId").readOnly=true;$("sucNombre").value=s.nombre||"";$("sucLat").value=s.lat;$("sucLng").value=s.lng;$("sucRadio").value=s.radio_m;$("formSucursal").scrollIntoView({behavior:"smooth",block:"center"});}),btn("Eliminar",async()=>{if(!confirm("¿Eliminar "+(s.nombre||id)+"? Las jornadas históricas permanecerán."))return;try{guardAdmin();await remove(ref(db,"sucursales/"+id));await cargarCatalogos();await cargarJornadas();msg("Sucursal eliminada.","ok");}catch(e){msg("No se pudo eliminar la sucursal.","err");}},"btn-mini danger"));item.append(actions);el.append(item);});
}
function clearBranch(){editingBranch=null;$("sucId").readOnly=false;$("formSucursal").reset();sucMsg();}
$("formSucursal").onsubmit=async e=>{
  e.preventDefault();sucMsg();try{guardAdmin();const id=$("sucId").value.trim().toLowerCase().replace(/\s+/g,"_").replace(/[^a-z0-9_]/g,""),nombre=nombreMayusculas($("sucNombre").value),lat=Number($("sucLat").value),lng=Number($("sucLng").value),radio=Number($("sucRadio").value);if(!id||!nombre||!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180||!Number.isFinite(radio)||radio<10)throw new Error("Verifica los datos de la sucursal.");if(sucursales[id]&&editingBranch!==id&&!confirm("Ese ID ya existe. ¿Actualizar la sucursal?"))return;$("btnCrearSucursal").disabled=true;await set(ref(db,"sucursales/"+id),{nombre,lat,lng,radio_m:radio});clearBranch();sucMsg("Sucursal guardada correctamente.","ok");await cargarCatalogos();}catch(e){sucMsg(e.message||"No se pudo guardar.","err");}finally{$("btnCrearSucursal").disabled=false;}
};
$("btnCancelarSucursal").onclick=clearBranch;
function renderUsuarios(){
  const el=$("listaUsuarios"),search=$("buscarUsuario").value.trim().toLowerCase(),arr=Object.entries(usuarios).filter(([uid,u])=>[u.nombre,u.rol,sucursales[u.sucursalId]?.nombre,uid].some(x=>String(x||"").toLowerCase().includes(search))).sort((a,b)=>(a[1].nombre||"").localeCompare(b[1].nombre||""));
  if(!arr.length){empty(el,"No hay usuarios.");return;}
  const [t,b]=table(["Usuario","Rol","Sucursal","Estado","Acciones"]);
  arr.forEach(([uid,u])=>{
    const tr=node("tr"),name=node("div",u.nombre||"Sin nombre");name.append(node("span",uid,"uid"));cell(tr,name);
    const role=node("select","","select");role.setAttribute("aria-label","Rol de "+(u.nombre||uid));role.append(...Object.entries(roleLabels).map(([id,label])=>opt(id,label)));role.value=u.rol||"empleado";cell(tr,role);
    const branch=node("select","","select");branch.setAttribute("aria-label","Sucursal de "+(u.nombre||uid));branch.append(opt("","Sin sucursal"),...Object.entries(sucursales).map(([id,s])=>opt(id,s.nombre||id)));branch.value=u.sucursalId||"";cell(tr,branch);
    const active=u.activo!==false;cell(tr,node("span",active?"Activo":"Inactivo","pill "+(active?"status-active":"status-inactive")));
    const actions=node("div","","row-actions"),save=btn("Guardar",async()=>{try{guardAdmin();if(uid===currentUser.uid&&role.value!=="admin"){msg("No puedes quitarte tu propio rol de administrador.","err");return;}save.disabled=true;await update(ref(db,"usuarios/"+uid),{rol:role.value,sucursalId:branch.value});await cargarCatalogos();await cargarJornadas();msg("Usuario actualizado.","ok");}catch{msg("No se pudo actualizar el usuario.","err");}finally{save.disabled=false;}});
    const toggle=btn(active?"Desactivar":"Activar",async()=>{if(uid===currentUser.uid){msg("No puedes desactivar tu propia cuenta.","err");return;}if(!confirm("¿Cambiar el estado de "+(u.nombre||uid)+"?"))return;try{guardAdmin();toggle.disabled=true;await update(ref(db,"usuarios/"+uid),{activo:!active});await cargarCatalogos();msg("Estado actualizado.","ok");}catch{msg("No se pudo cambiar el estado.","err");}finally{toggle.disabled=false;}},"btn-mini "+(active?"danger":""));
    actions.append(save,toggle);cell(tr,actions);b.append(tr);
  });el.replaceChildren(t);
}
const titles={jornadas:["Jornadas laborales","Consulta las asistencias y genera reportes."],usuarios:["Usuarios","Administra roles y sucursales de los empleados."],sucursales:["Sucursales","Configura los puntos de registro y sus geocercas."]};
document.querySelectorAll(".nav-link").forEach(button=>button.onclick=()=>{const section=button.dataset.section;if(!isAdmin&&section!=="jornadas")return;document.querySelectorAll(".nav-link").forEach(x=>{x.classList.toggle("active",x===button);x.removeAttribute("aria-current");});button.setAttribute("aria-current","page");document.querySelectorAll(".admin-section").forEach(s=>s.hidden=s.id!=="section-"+section);$("pageTitle").textContent=titles[section][0];$("pageDesc").textContent=titles[section][1];msg();window.scrollTo(0,0);});
$("fSucursal").onchange=()=>{if(!loading)aplicarFiltros();};["fUsuario","fEstado","fFecha","fFechaFin"].forEach(id=>$(id).onchange=()=>{if(!loading)aplicarFiltros();});$("btnLimpiarFiltros").onclick=()=>{if(isAdmin)$("fSucursal").value="";["fUsuario","fEstado","fFecha","fFechaFin"].forEach(id=>$(id).value="");if(!loading)aplicarFiltros();};$("prevPage").onclick=()=>{page--;renderJornadas();};$("nextPage").onclick=()=>{page++;renderJornadas();};
$("btnRefrescarJornadas").onclick=async()=>{try{await cargarCatalogos();await cargarJornadas();}catch{msg("No se pudieron actualizar los catálogos.","err");}};$("btnRefrescarUsuarios").onclick=async()=>{try{guardAdmin();await cargarCatalogos();await cargarJornadas();}catch{msg("No se pudo actualizar.","err");}};$("buscarUsuario").oninput=()=>{if(isAdmin)renderUsuarios();};
$("btnExportarExcel").onclick=()=>{
  if(loading||!jornadasExcel.length)return;
  try{exportarReporte(datosReporte(jornadasExcel),{sucursal:selectedLabel("fSucursal"),usuario:selectedLabel("fUsuario"),estado:selectedLabel("fEstado"),desde:$("fFecha").value,hasta:$("fFechaFin").value,autor:perfil.nombre||"RACSA"});msg("Reporte generado correctamente.","ok");}catch(e){msg("No se pudo generar el Excel: "+e.message,"err");}
};
$("btnVolver").onclick=()=>location.href="panel.html";$("btnLogout").onclick=async()=>{await signOut(auth);localStorage.removeItem("racsa_uid");localStorage.removeItem("racsa_rol");location.replace("index.html");};
onAuthStateChanged(auth,async user=>{
  if(!user){location.replace("index.html");return;}currentUser=user;
  try{perfil=(await get(ref(db,"usuarios/"+user.uid))).val();if(!perfil||perfil.activo===false||!["admin","encargado"].includes(perfil.rol)){location.replace("panel.html");return;}perfil={...perfil,nombre:nombreMayusculas(perfil.nombre)};isAdmin=perfil.rol==="admin";scope=perfil.sucursalId||"";if(!isAdmin&&!scope){$("authStatus").textContent="No tienes una sucursal asignada. Contacta al administrador.";return;}
    $("topSub").textContent=(perfil.nombre||"Usuario")+" · "+roleLabels[perfil.rol];$("adminHeader").textContent=isAdmin?"Administración RACSA":"Panel de encargado";document.querySelectorAll(".admin-only").forEach(el=>el.hidden=!isAdmin);$("adminLayout").hidden=false;$("authStatus").hidden=true;ready=true;
    window.racsaPwa?.authenticated();await cargarCatalogos();$("scopeLabel").textContent=isAdmin?"Vista global":sucursales[scope]?.nombre||scope;$("sidebarScope").textContent=isAdmin?"Control de asistencia":"Solo tu sucursal";await cargarJornadas();
  }catch(e){if(ready){msg("No se pudo cargar la información. Revisa la conexión y los permisos de Firebase.","err");empty($("listaJornadas"),"Información no disponible.");}else $("authStatus").textContent="No se pudo verificar tu acceso. Vuelve a iniciar sesión.";console.warn(e);}
});

// Monthly cleanup: requires a verified, byte-identical Excel backup and compare-and-delete.
let purgeSession=null, firebaseConnected=false;
const purgeDialog=$("purgeDialog");
const hasNativeSave=typeof window.showSaveFilePicker==="function"&&window.isSecureContext;
onValue(ref(db,".info/connected"),s=>{firebaseConnected=s.val()===true;actualizarPurge();});
function datosReporte(arr){return arr.map(j=>({...j,nombre:j.nombre||usuarios[j.uid]?.nombre||"Usuario",sucursalNombre:j.sucursalNombre||sucursales[j.sucursalId]?.nombre||"",minutos:calcularMinutos(j)}));}
function localDateKey(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function purgeStatus(text="",type=""){const el=$("purgeStatus");el.textContent=text;el.className="msg "+type;}
async function verificarAdminVigente(){
  guardAdmin();
  if(!auth.currentUser||auth.currentUser.uid!==currentUser?.uid)throw new Error("La sesión cambió. Vuelve a iniciar sesión.");
  if(!firebaseConnected||!navigator.onLine)throw new Error("Se necesita una conexión activa con Firebase.");
  const p=(await get(ref(db,"usuarios/"+currentUser.uid))).val();
  if(p?.rol!=="admin"||p?.activo===false)throw new Error("Tu cuenta ya no tiene permiso de administrador.");
}
function actualizarPurge(){
  const p=purgeSession;if(!p)return;
  const available=!!p.binary&&!p.busy&&!p.invalid;
  $("purgeSave").disabled=!available;$("purgeDownload").disabled=!available;$("purgeVerify").disabled=!available;
  $("purgeConfirm").disabled=!available||!p.verified||p.todayOpen;
  $("purgeDelete").disabled=!available||!p.verified||p.todayOpen||!firebaseConnected||!navigator.onLine||$("purgeConfirm").value.trim()!=="BORRAR TODO";
  $("purgeCancel").disabled=p.busy;$("purgeClose").disabled=p.busy;
}
function invalidarVerificacion(p){p.verified=false;p.file=null;p.handle=null;$("purgeConfirm").value="";actualizarPurge();}
function cerrarPurge(){if(purgeSession?.busy)return;purgeDialog.close();purgeSession=null;$("purgeFile").value="";}
purgeDialog.addEventListener("cancel",e=>{e.preventDefault();cerrarPurge();});
$("purgeCancel").onclick=cerrarPurge;$("purgeClose").onclick=cerrarPurge;$("purgeConfirm").oninput=actualizarPurge;
addEventListener("online",actualizarPurge);addEventListener("offline",actualizarPurge);
$("btnLimpiarHistorial").onclick=async()=>{
  if(!isAdmin||loading||purgeSession)return;
  const p={busy:true,binary:null,verified:false,invalid:false,todayOpen:false,file:null,handle:null};
  purgeSession=p;$("purgeConfirm").value="";$("purgeCount").textContent="—";$("purgeRange").textContent="Consultando...";$("purgeFilename").textContent="Preparando respaldo...";
  $("purgeOpenWarning").hidden=true;$("purgeVerify").hidden=true;$("purgeDownload").hidden=!hasNativeSave;
  $("purgeSave").textContent=hasNativeSave?"Guardar respaldo Excel":"Descargar respaldo Excel";purgeStatus("Consultando todas las jornadas, sin aplicar filtros...");
  purgeDialog.showModal();actualizarPurge();
  try{
    await verificarAdminVigente();
    const snap=await get(ref(db,"jornadas"));const original=snap.val();
    const arr=flatten(original);
    if(!arr.length)throw new Error("No hay jornadas en Firebase para eliminar.");
    p.huella=huellaJornadas(original);p.count=arr.length;
    p.todayOpen=arr.some(j=>j.fechaKey===localDateKey()&&!!j.entradaTs&&!tieneSalida(j));
    // Include exact original Firebase structure (including priorities, if present) in a technical worksheet.
    const range=rangoJornadas(arr),format=d=>d?d.split("-").reverse().join("/"):"Sin fecha";
    p.filename=nombreReporte(arr);
    p.binary=crearReporte(datosReporte(arr),{sucursal:"Todas",usuario:"Todos",estado:"Todos",autor:perfil.nombre||"RACSA",respaldoOriginal:snap.exportVal()});
    $("purgeCount").textContent=fmtNum(p.count);$("purgeRange").textContent=format(range.desde)+" a "+format(range.hasta);$("purgeFilename").textContent=p.filename;
    const open=arr.filter(j=>!tieneSalida(j)).length;
    if(open){$("purgeOpenWarning").hidden=false;$("purgeOpenWarning").textContent=p.todayOpen?"Hay entradas de hoy sin salida. Puedes guardar el respaldo, pero no eliminar hasta que esas jornadas finalicen.":"El respaldo incluye "+fmtNum(open)+" entradas históricas sin salida. También se eliminarán.";}
    purgeStatus("Respaldo completo preparado. Guarda el archivo y verifica que sus datos coincidan.");
  }catch(e){p.invalid=true;purgeStatus(e.message||"No se pudo preparar el respaldo.","err");}
  finally{p.busy=false;actualizarPurge();}
};
function descargaPurge(){
  const p=purgeSession;if(!p?.binary||p.busy||p.invalid)return;
  invalidarVerificacion(p);descargarExcel(p.binary,p.filename);$("purgeVerify").hidden=false;
  purgeStatus("Descarga solicitada. Cuando termine, selecciona el archivo guardado con «Verificar archivo guardado».");
}
$("purgeDownload").onclick=descargaPurge;
$("purgeSave").onclick=async()=>{
  const p=purgeSession;if(!p?.binary||p.busy||p.invalid)return;
  if(!hasNativeSave){descargaPurge();return;}
  invalidarVerificacion(p);p.busy=true;actualizarPurge();
  try{
    // Call the save picker directly from the user click, before any other asynchronous operation.
    const handle=await window.showSaveFilePicker({suggestedName:p.filename,types:[{description:"Libro de Excel",accept:{[EXCEL_MIME]:[".xlsx"]}}],excludeAcceptAllOption:true});
    const writable=await handle.createWritable();
    try{await writable.write(p.binary);await writable.close();}catch(e){try{await writable.abort();}catch{}throw e;}
    const file=await handle.getFile();
    if(!await archivoCoincide(file,p.binary))throw new Error("El archivo guardado no coincide con el respaldo.");
    p.handle=handle;p.file=file;p.verified=true;$("purgeFilename").textContent=file.name||p.filename;purgeStatus("Respaldo guardado y verificado correctamente. Conserva el archivo sin modificarlo.","ok");
  }catch(e){purgeStatus(e.name==="AbortError"?"Guardado cancelado. Todavía no puedes eliminar.":"No se pudo verificar el guardado. Usa Descargar respaldo y verifica manualmente.","err");$("purgeVerify").hidden=false;}
  finally{p.busy=false;actualizarPurge();}
};
$("purgeVerify").onclick=()=>{if(purgeSession?.binary&&!purgeSession.busy&&!purgeSession.invalid){$("purgeFile").value="";$("purgeFile").click();}};
$("purgeFile").onchange=async()=>{
  const p=purgeSession,file=$("purgeFile").files?.[0];if(!file||!p?.binary||p.busy||p.invalid)return;
  invalidarVerificacion(p);p.busy=true;actualizarPurge();
  try{if(!await archivoCoincide(file,p.binary))throw new Error("Este archivo no coincide con el respaldo completo generado. Selecciona el Excel correcto sin editarlo.");p.file=file;p.verified=true;$("purgeFilename").textContent=file.name||p.filename;purgeStatus("Respaldo verificado correctamente. Conserva el archivo en una ubicación segura.","ok");}
  catch(e){purgeStatus(e.message||"No se pudo leer el archivo seleccionado.","err");}
  finally{p.busy=false;actualizarPurge();}
};
$("purgeDelete").onclick=async()=>{
  const p=purgeSession;
  if(!p||p.busy||p.invalid||!p.verified||p.todayOpen||$("purgeConfirm").value.trim()!=="BORRAR TODO")return;
  p.busy=true;actualizarPurge();let committed=false;
  try{
    await verificarAdminVigente();
    try{
      const file=p.handle?await p.handle.getFile():p.file;
      if(!await archivoCoincide(file,p.binary))throw new Error("archivo distinto");
    }catch{invalidarVerificacion(p);$("purgeVerify").hidden=false;throw new Error("No se pudo volver a verificar el Excel guardado. Vuelve a guardarlo o verifica el archivo correcto.");}
    // Check again before submitting the transaction. The transaction also detects a write occurring after this check.
    const latest=await get(ref(db,"jornadas"));
    if(huellaJornadas(latest.val())!==p.huella){p.invalid=true;throw new Error("Las jornadas cambiaron desde el respaldo. Cierra esta ventana y genera uno nuevo; no se eliminó nada.");}
    if(flatten(latest.val()).some(j=>j.fechaKey===localDateKey()&&!!j.entradaTs&&!tieneSalida(j))){p.invalid=true;throw new Error("Existen entradas de hoy sin salida. No se eliminó nada.");}
    if(!firebaseConnected||!navigator.onLine)throw new Error("Se perdió la conexión con Firebase. No se inició la eliminación.");
    purgeStatus("Eliminando exactamente las jornadas respaldadas. No cierres esta página...");
    const result=await runTransaction(ref(db,"jornadas"),value=>eliminarSiCoincide(value,p.huella),{applyLocally:false});
    if(!result.committed){p.invalid=true;throw new Error("El historial cambió antes de confirmar la eliminación o no se pudo obtener una versión segura. No se eliminó nada. Genera un nuevo respaldo.");}
    committed=true;
  }catch(e){purgeStatus(e.message||"No se pudo eliminar el historial. Comprueba los permisos de Firebase.","err");}
  finally{p.busy=false;actualizarPurge();}
  if(committed){
    cerrarPurge();
    await cargarJornadas();
    msg("Se eliminaron las "+fmtNum(p.count)+" jornadas respaldadas. Conserva tu Excel: "+p.filename,"ok");
  }
};
