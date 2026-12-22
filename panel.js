import { nombreMayusculas } from "./nombres.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getDatabase, ref, get, runTransaction } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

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

const $ = id=>document.getElementById(id);
let currentUser=null, perfil=null, sucursal=null, ubicacionUsuario=null, jornadaHoy=null, jornadaFecha="", jornadaLista=false, busy=false, geoWatch=null, map=null, markerUsuario=null, circleUsuario=null, mapCentered=false, authReady=false;
const roleName={admin:"Administrador",encargado:"Encargado",empleado:"Empleado"};
const goLogin=()=>location.replace("index.html");
const pad=n=>String(n).padStart(2,"0");
const dateKey=()=>{const d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());};
const hora=ts=>ts?new Intl.DateTimeFormat("es-MX",{hour:"2-digit",minute:"2-digit",hour12:true}).format(ts):"—";
const duration=min=>Number.isFinite(min)&&min>=0?Math.floor(min/60)+" h "+(min%60)+" min":"—";
const minutes=j=>Number.isFinite(j?.minutos)?j.minutos:j?.entradaTs&&j?.salidaTs?Math.max(0,Math.round((j.salidaTs-j.entradaTs)/60000)):null;
const dateLabel=()=>new Intl.DateTimeFormat("es-MX",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());
function setMsg(text="",type=""){$("msgRegistro").textContent=text;$("msgRegistro").className="msg "+type;}
function setBadge(text,ok){$("txtAcceso").textContent=text;$("txtAcceso").className="badge "+(ok?"badge-ok":"badge-no");}
function distance(a,b){const rad=n=>n*Math.PI/180;const dlat=rad(b.lat-a.lat),dlng=rad(b.lng-a.lng);const x=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlng/2)**2;return 6371000*2*Math.atan2(Math.sqrt(Math.min(x,1)),Math.sqrt(Math.max(0,1-x)));}
function validBranch(s){return s&&typeof s.lat==="number"&&typeof s.lng==="number"&&Number.isFinite(s.lat)&&Number.isFinite(s.lng)&&Number(s.radio_m)>0;}
function evaluarAcceso(){
  $("txtDistancia").textContent="—";
  $("txtPrecision").textContent=ubicacionUsuario?"±"+Math.round(ubicacionUsuario.accuracy)+" m":"—";
  if(!ubicacionUsuario){setBadge("Bloqueado",false);return false;}
  if(!validBranch(sucursal)){setBadge("Sin sucursal",false);return false;}
  const d=distance(ubicacionUsuario,sucursal);$("txtDistancia").textContent=Math.round(d)+" m";
  const inside=d<=Number(sucursal.radio_m);setBadge(inside?"Dentro del rango":"Fuera del rango",inside);return inside;
}
function actualizarBotones(){
  const allow=authReady&&jornadaLista&&!busy&&evaluarAcceso();
  $("btnEntrada").disabled=!allow||!!jornadaHoy?.entradaTs;
  $("btnSalida").disabled=!allow||!jornadaHoy?.entradaTs||!!jornadaHoy?.salidaTs;
  $("btnUbicacion").disabled=!authReady||busy;
}
function pintarJornada(){
  $("fechaHoy").textContent=dateLabel();$("jornadaFecha").textContent="Hoy · "+dateKey().split("-").reverse().join("/");
  $("txtEntradaHoy").textContent=hora(jornadaHoy?.entradaTs);
  $("txtSalidaHoy").textContent=hora(jornadaHoy?.salidaTs);
  $("txtTiempoHoy").textContent=jornadaHoy?.entradaTs?duration(Math.max(0,Math.round(((jornadaHoy.salidaTs||Date.now())-jornadaHoy.entradaTs)/60000))):"—";
  const estado=$("jornadaEstado");estado.textContent=jornadaHoy?.salidaTs?"Salidas":jornadaHoy?.entradaTs?"Entrada":"Sin entrada";estado.className="pill "+(jornadaHoy?.salidaTs?"pill-closed":"pill-open");
  actualizarBotones();
}
async function cargarJornada(){
  const key=dateKey();jornadaLista=false;actualizarBotones();
  const snap=await get(ref(db,"jornadas/"+currentUser.uid+"/"+key));
  jornadaFecha=key;jornadaHoy=snap.val();jornadaLista=true;pintarJornada();
}
function safePopup(t){const el=document.createElement("span");el.textContent=t;return el;}
function initMap(){
  if(map||!window.L)return;
  // If a branch is missing, display a neutral national overview rather than implying a fake location.
  map=L.map("map").setView(validBranch(sucursal)?[sucursal.lat,sucursal.lng]:[23.6,-102.5],validBranch(sucursal)?16:5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"&copy; OpenStreetMap contributors"}).addTo(map);
  if(validBranch(sucursal))L.circle([sucursal.lat,sucursal.lng],{radius:Number(sucursal.radio_m),color:"#087539",fillColor:"#2aaa64",fillOpacity:.14}).addTo(map).bindPopup(safePopup("Área autorizada · "+(sucursal.nombre||"Sucursal")));
}
async function cargarSucursalesMapa(){
  if(!map)return;
  const snap=await get(ref(db,"sucursales"));const icon=L.icon({iconUrl:"imagenes/icono1.png",iconSize:[29,36],iconAnchor:[14,36]});
  Object.values(snap.val()||{}).forEach(s=>{if(!Number.isFinite(s?.lat)||!Number.isFinite(s?.lng))return;L.marker([s.lat,s.lng],{icon}).addTo(map).bindPopup(safePopup(nombreMayusculas(s.nombre||"Sucursal")));});
}
function pintarUsuario(center=false){
  if(!map||!ubicacionUsuario)return;
  const point=[ubicacionUsuario.lat,ubicacionUsuario.lng];
  if(markerUsuario)markerUsuario.setLatLng(point);else markerUsuario=L.circleMarker(point,{radius:8,color:"#fff",weight:3,fillColor:"#087eda",fillOpacity:1}).addTo(map).bindPopup("Tu ubicación");
  if(circleUsuario)circleUsuario.setLatLng(point).setRadius(ubicacionUsuario.accuracy);else circleUsuario=L.circle(point,{radius:ubicacionUsuario.accuracy,color:"#087eda",fillOpacity:.11}).addTo(map);
  if(center||!mapCentered){map.setView(point,16);mapCentered=true;}
}
function geoSuccess(p,center=false){
  ubicacionUsuario={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy};
  $("txtEstado").textContent="Ubicación actualizada";pintarUsuario(center);actualizarBotones();
}
function geoError(error){
  ubicacionUsuario=null;if(map&&markerUsuario){map.removeLayer(markerUsuario);markerUsuario=null;}if(map&&circleUsuario){map.removeLayer(circleUsuario);circleUsuario=null;}
  $("txtEstado").textContent=error?.code===1?"Permiso de ubicación no concedido. Actívalo en los ajustes del navegador.":error?.code===3?"No se pudo localizar a tiempo. Intenta nuevamente.":"No se pudo obtener tu ubicación. Activa el GPS.";
  actualizarBotones();
}
function stopWatch(){if(geoWatch!==null){navigator.geolocation.clearWatch(geoWatch);geoWatch=null;}}
function startWatch(){
  if(!authReady||document.hidden||geoWatch!==null)return;
  if(!navigator.geolocation){geoError();return;}
  $("txtEstado").textContent="Solicitando ubicación...";
  geoWatch=navigator.geolocation.watchPosition(p=>geoSuccess(p),geoError,{enableHighAccuracy:true,timeout:15000,maximumAge:10000});
}
function ubicacionFresca(center=false){
  if(!navigator.geolocation)return Promise.reject(new Error("Tu navegador no admite ubicación."));
  $("txtEstado").textContent="Obteniendo ubicación...";
  return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>{geoSuccess(p,center);resolve(ubicacionUsuario);},e=>{geoError(e);reject(new Error("No fue posible verificar tu ubicación."));},{enableHighAccuracy:true,maximumAge:0,timeout:15000}));
}
async function registrar(tipo){
  if(busy||!currentUser||!jornadaLista)return;
  busy=true;setMsg();actualizarBotones();
  try{
    if(!navigator.onLine)throw new Error("Se necesita internet para registrar una asistencia.");
    const pos=await ubicacionFresca(true);
    if(!evaluarAcceso())throw new Error("Estás fuera del rango de tu sucursal.");
    const key=dateKey();const now=Date.now();
    // Transaction preserves any record created from a second device; never overwrite an existing attendance.
    const result=await runTransaction(ref(db,"jornadas/"+currentUser.uid+"/"+key),existing=>{
      if(tipo==="entrada"){
        if(existing?.entradaTs)return;
        return {uid:currentUser.uid,nombre:perfil.nombre,rol:perfil.rol,sucursalId:perfil.sucursalId,sucursalNombre:sucursal?.nombre||"",entradaTs:now,salidaTs:null,estado:"abierta",entradaLat:pos.lat,entradaLng:pos.lng};
      }
      if(!existing?.entradaTs||existing.salidaTs)return;
      return {...existing,salidaTs:now,minutos:Math.max(0,Math.round((now-existing.entradaTs)/60000)),estado:"cerrada"};
    },{applyLocally:false});
    if(!result.committed)throw new Error(tipo==="entrada"?"La entrada ya fue registrada.":"No existe una entrada abierta para hoy.");
    jornadaFecha=key;jornadaHoy=result.snapshot.val();jornadaLista=true;
    setMsg(tipo==="entrada"?"Entrada registrada correctamente.":"Salida registrada correctamente.","ok");
  }catch(e){setMsg(e.message||"No se pudo registrar. Intenta nuevamente.","err");try{await cargarJornada();}catch{}}
  finally{busy=false;pintarJornada();}
}
function renderHistorial(arr){
  const list=$("historialList");list.replaceChildren();
  if(!arr.length){const el=document.createElement("div");el.className="empty";el.textContent="Todavía no tienes jornadas.";list.append(el);return;}
  arr.forEach(j=>{const item=document.createElement("article");item.className="item";const top=document.createElement("div");top.className="item-top";const title=document.createElement("div");title.className="item-title";title.textContent=j.fechaKey.split("-").reverse().join("/")+" · "+nombreMayusculas(j.sucursalNombre||"Sucursal");const pill=document.createElement("span");pill.className="pill "+(j.estado==="cerrada"||!!j.salidaTs?"pill-closed":"pill-open");pill.textContent=j.estado==="cerrada"||!!j.salidaTs?"Salidas":"Entrada";top.append(title,pill);const details=document.createElement("div");details.className="history-detail";[["Entrada",hora(j.entradaTs)],["Salida",hora(j.salidaTs)],["Tiempo",duration(minutes(j))]].forEach(([label,value])=>{const d=document.createElement("div");const small=document.createElement("small");small.textContent=label;d.append(small,document.createTextNode(value));details.append(d);});item.append(top,details);list.append(item);});
}
async function cargarHistorial(){
  if(!currentUser)return;$("historialList").textContent="Cargando jornadas...";
  try{const snap=await get(ref(db,"jornadas/"+currentUser.uid));const arr=Object.entries(snap.val()||{}).map(([fechaKey,j])=>({...j,fechaKey})).sort((a,b)=>b.fechaKey.localeCompare(a.fechaKey));renderHistorial(arr);}
  catch{$("historialList").textContent="No se pudo cargar tu historial. Intenta actualizar.";}
}
document.querySelectorAll(".tab").forEach(tab=>tab.onclick=()=>{
  document.querySelectorAll(".tab").forEach(t=>{t.classList.toggle("active",t===tab);t.removeAttribute("aria-current");});tab.setAttribute("aria-current","page");document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===tab.dataset.view));window.scrollTo(0,0);if(tab.dataset.view==="viewHistorial")cargarHistorial();if(tab.dataset.view==="viewRegistro"&&map)setTimeout(()=>map.invalidateSize(),100);
});
$("btnLogout").onclick=async()=>{stopWatch();await signOut(auth);goLogin();};$("btnUbicacion").onclick=async()=>{setMsg();try{await ubicacionFresca(true);startWatch();}catch(e){setMsg(e.message,"err");}};$("btnEntrada").onclick=()=>registrar("entrada");$("btnSalida").onclick=()=>registrar("salida");$("btnRefrescarHistorial").onclick=cargarHistorial;$("btnIrAdmin").onclick=()=>location.href="admin.html";
document.addEventListener("visibilitychange",()=>{if(document.hidden){stopWatch();ubicacionUsuario=null;actualizarBotones();}else if(authReady){startWatch();if(jornadaFecha!==dateKey())cargarJornada().catch(()=>setMsg("No se pudo actualizar la jornada.","err"));}});
addEventListener("pagehide",stopWatch);
addEventListener("online",()=>{if(authReady&&!busy)cargarJornada().catch(()=>{});});
setInterval(()=>{if(!authReady||busy||document.hidden)return;if(jornadaFecha!==dateKey()){jornadaLista=false;actualizarBotones();cargarJornada().catch(()=>setMsg("No se pudo cargar la jornada de hoy.","err"));}else pintarJornada();},30000);
onAuthStateChanged(auth,async user=>{
  if(!user){stopWatch();goLogin();return;}
  try{
    currentUser=user;const snap=await get(ref(db,"usuarios/"+user.uid));perfil=snap.val();
    if(perfil?.activo===false){await signOut(auth);goLogin();return;}
    if(!perfil||!perfil.nombre||!perfil.rol){location.replace("perfil.html");return;}
    perfil={...perfil,nombre:nombreMayusculas(perfil.nombre)};
    sucursal=perfil.sucursalId?(await get(ref(db,"sucursales/"+perfil.sucursalId))).val():null;
    if(sucursal)sucursal={...sucursal,nombre:nombreMayusculas(sucursal.nombre)};
    $("topSub").textContent=perfil.nombre+" · "+(roleName[perfil.rol]||perfil.rol);
    $("saludo").textContent="Hola, "+perfil.nombre.split(" ").slice(0,2).join(" ");
    $("welcomeSucursal").textContent=sucursal?.nombre||"Sucursal no asignada";
    $("cfgNombre").textContent=perfil.nombre;$("cfgRol").textContent=roleName[perfil.rol]||perfil.rol;$("cfgCorreo").textContent=user.email||"—";$("cfgSucursal").textContent=$("txtSucursal").textContent=sucursal?.nombre||"No asignada";
    $("avatar").textContent=perfil.nombre.trim().split(/\s+/).slice(0,2).map(x=>x[0].toUpperCase()).join("");
    if(["admin","encargado"].includes(perfil.rol)){$("adminBox").classList.remove("hidden");if(perfil.rol==="encargado"){$("adminTitle").textContent="Mi sucursal";$("adminDesc").textContent="Consulta las jornadas del personal de tu sucursal.";$("btnIrAdmin").textContent="Panel de encargado";}}
    authReady=true;try{initMap();cargarSucursalesMapa().catch(()=>{});}catch{}
    startWatch();window.racsaPwa?.authenticated();await cargarJornada();
  }catch(e){setMsg("No se pudo cargar tu perfil o jornada. Revisa tu conexión y vuelve a abrir la aplicación.","err");console.warn(e);}
});
