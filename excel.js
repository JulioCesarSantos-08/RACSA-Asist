// Self-contained XLSX exporter. No CDN, no macros, no CSV formula injection.
const encoder=new TextEncoder();
const xml=s=>String(s??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pre='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const col=n=>{let s="";while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
function c(ref,value,style=0){if(value===null||value===undefined||value==="")return '<c r="'+ref+'" s="'+style+'"/>';if(typeof value==="number"&&Number.isFinite(value))return '<c r="'+ref+'" s="'+style+'"><v>'+value+'</v></c>';return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';}
const row=(n,vals,styles=[],h)=>'<row r="'+n+'"'+(h?' ht="'+h+'" customHeight="1"':'')+'>'+vals.map((v,i)=>c(col(i+1)+n,v,styles[i]??0)).join("")+'</row>';
const formatDate=s=>s?s.split("-").reverse().join("/"):"Sin límite";
function serialDate(s){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||"");if(!m)return null;return Date.UTC(+m[1],+m[2]-1,+m[3])/86400000+25569;}
function serialTime(ts){if(!ts)return null;const d=new Date(ts);return (d.getHours()*3600+d.getMinutes()*60+d.getSeconds())/86400;}
function sheet(rows,widths,merges=[],filter="",freeze=0){return pre+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0" showGridLines="0">'+(freeze?'<pane ySplit="'+freeze+'" topLeftCell="A'+(freeze+1)+'" activePane="bottomLeft" state="frozen"/>':'')+'</sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+rows.join("")+'</sheetData>'+(filter?'<autoFilter ref="'+filter+'"/>':'')+(merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(x=>'<mergeCell ref="'+x+'"/>').join("")+'</mergeCells>':'')+'<pageMargins left="0.25" right="0.25" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>';}
const styles=pre+'<styleSheet xmlns="'+ns+'"><numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="hh:mm AM/PM"/><numFmt numFmtId="166" formatCode="[h]:mm"/></numFmts><fonts count="5"><font><sz val="11"/><name val="Calibri"/><color rgb="FF173729"/></font><font><b/><sz val="19"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF075C30"/></font><font><sz val="10"/><name val="Calibri"/><color rgb="FF526C5C"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF063D2B"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF087539"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF4ED"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><bottom style="thin"><color rgb="FFDCE8DF"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="166" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(a){let c=0xffffffff;for(const b of a)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
function zip(files){
  const parts=[],central=[];let offset=0,centralLen=0;
  const d=new Date(),dosDate=((Math.max(d.getFullYear(),1980)-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate(),dosTime=(d.getHours()<<11)|(d.getMinutes()<<5)|Math.floor(d.getSeconds()/2);
  for(const [filename,content] of Object.entries(files)){
    const name=encoder.encode(filename),data=encoder.encode(content),crc=crc32(data);
    const local=new Uint8Array(30+name.length),lv=new DataView(local.buffer);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x800,true);lv.setUint16(10,dosTime,true);lv.setUint16(12,dosDate,true);lv.setUint32(14,crc,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);local.set(name,30);
    const ce=new Uint8Array(46+name.length),cv=new DataView(ce.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(12,dosTime,true);cv.setUint16(14,dosDate,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);ce.set(name,46);
    parts.push(local,data);central.push(ce);offset+=local.length+data.length;centralLen+=ce.length;
  }
  const end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,central.length,true);ev.setUint16(10,central.length,true);ev.setUint32(12,centralLen,true);ev.setUint32(16,offset,true);const all=new Uint8Array(offset+centralLen+end.length);let p=0;for(const chunk of [...parts,...central,end]){all.set(chunk,p);p+=chunk.length;}return all;
}
export const tieneSalida=j=>j?.estado==="cerrada"||!!j?.salidaTs;
export const estadoVisible=j=>tieneSalida(j)?"Salidas":"Entrada";
export function rangoJornadas(jornadas){
  const dates=jornadas.map(j=>j.fechaKey).filter(d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return {desde:dates[0]||"",hasta:dates.at(-1)||""};
}
export function nombreReporte(jornadas){
  const {desde,hasta}=rangoJornadas(jornadas);
  const format=s=>s.split("-").reverse().join("-");
  return desde&&hasta?"jornadas-"+format(desde)+"_a_"+format(hasta)+".xlsx":"jornadas-sin-fechas.xlsx";
}
export const EXCEL_MIME="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export function descargarExcel(binary,filename){
  const blob=new Blob([binary],{type:EXCEL_MIME}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
export async function archivoCoincide(file,expected){
  if(!file||file.size!==expected.length)return false;
  const actual=new Uint8Array(await file.arrayBuffer());
  return actual.every((b,i)=>b===expected[i]);
}
// Stable comparison is independent of object key order and includes every field.
export function huellaJornadas(value){
  const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
  return JSON.stringify(sorted(value));
}
export function eliminarSiCoincide(value,huella){
  // undefined aborts a Firebase transaction. null deletes only this exact snapshot.
  if(value===null||value===undefined||huellaJornadas(value)!==huella)return undefined;
  return null;
}

export function crearReporte(jornadas,filters={}){
  if(jornadas.length>1048569)throw new Error("El reporte excede la capacidad de una hoja de Excel. Selecciona un periodo menor.");
  const total=jornadas.reduce((a,j)=>a+(Number.isFinite(j.minutos)?j.minutos:0),0),closed=jornadas.filter(tieneSalida).length;
  const rango=rangoJornadas(jornadas);const periodo=formatDate(rango.desde)+" al "+formatDate(rango.hasta),generado=new Date().toLocaleString("es-MX");
  const detalles=[row(1,["RACSA | CONTROL DE ASISTENCIAS"],[1],34),row(2,["Un nuevo concepto de riego"],[3],22),row(3,["Periodo: "+periodo],[3]),row(4,["Sucursal: "+(filters.sucursal||"Todas")+"   ·   Usuario: "+(filters.usuario||"Todos")+"   ·   Estado: "+(filters.estado||"Todos")],[3],26),row(5,["Generado: "+generado+"  |  "+(filters.autor||"RACSA")],[3]),row(6,["Fecha","Nombre","Rol","Sucursal","Estado","Entrada","Salida","Minutos","Tiempo trabajado"],Array(9).fill(2),28)];
  jornadas.forEach((j,i)=>{const mins=Number.isFinite(j.minutos)?j.minutos:null;detalles.push(row(i+7,[serialDate(j.fechaKey),j.nombre,j.rol,j.sucursalNombre,estadoVisible(j),serialTime(j.entradaTs),serialTime(j.salidaTs),mins,mins===null?null:mins/1440],[5,4,4,4,4,6,6,8,7]));});
  const summary=[row(1,["RACSA | RESUMEN DE ASISTENCIAS"],[1],34),row(2,["Un nuevo concepto de riego"],[3],23),row(3,["Periodo",periodo],[9,4]),row(4,["Sucursal",filters.sucursal||"Todas"],[9,4]),row(5,["Empleado",filters.usuario||"Todos"],[9,4]),row(6,["Estado",filters.estado||"Todos"],[9,4]),row(7,["Generado",generado],[9,4]),row(8,["Por",filters.autor||"RACSA"],[9,4]),row(10,["Indicador","Total"],[2,2],25),row(11,["Jornadas",jornadas.length],[9,8]),row(12,["Salidas registradas",closed],[9,8]),row(13,["Entradas sin salida",jornadas.length-closed],[9,8]),row(14,["Minutos trabajados",total],[9,8]),row(15,["Tiempo trabajado",total/1440],[9,10]),row(17,["El tiempo total corresponde a jornadas con duración registrada o calculable."],[3],25)];
  const completo=Object.prototype.hasOwnProperty.call(filters,"respaldoOriginal");
  const respaldoRows=[];
  if(completo){
    const raw=encoder.encode(JSON.stringify(filters.respaldoOriginal));
    respaldoRows.push(row(1,["RACSA | RESPALDO TÉCNICO"],[1],34),row(2,["Copia íntegra del nodo jornadas de Firebase. Conservar junto con el reporte."],[3],24),row(3,["Reconstrucción: concatenar los fragmentos Base64 en orden, decodificar a UTF-8 y leer como JSON."],[3],24),row(4,["Parte","JSON original en Base64"],[2,2],25));
    for(let i=0;i<raw.length;i+=12000)respaldoRows.push(row(5+i/12000,[i/12000+1,btoa(String.fromCharCode(...raw.subarray(i,i+12000)))],[8,4]));
    if(respaldoRows.length>1048576)throw new Error("El respaldo supera el tamaño máximo del Excel. No borres los registros.");
  }
  return zip({
    "[Content_Types].xml":pre+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+(completo?'<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>':'')+'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    "_rels/.rels":pre+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":pre+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Resumen" sheetId="1" r:id="rId1"/><sheet name="Jornadas" sheetId="2" r:id="rId2"/>'+(completo?'<sheet name="Respaldo técnico" sheetId="3" r:id="rId4"/>':'')+'</sheets></workbook>',
    "xl/_rels/workbook.xml.rels":pre+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="'+rel+'/styles" Target="styles.xml"/>'+(completo?'<Relationship Id="rId4" Type="'+rel+'/worksheet" Target="worksheets/sheet3.xml"/>':'')+'</Relationships>',
    "xl/styles.xml":styles,"xl/worksheets/sheet1.xml":sheet(summary,[31,65],["A1:B1","A2:B2","A17:B17"]),"xl/worksheets/sheet2.xml":sheet(detalles,[15,34,17,27,15,16,16,13,21],["A1:I1","A2:I2","A3:I3","A4:I4","A5:I5"],"A6:I"+Math.max(6,jornadas.length+6),6),...(completo?{"xl/worksheets/sheet3.xml":sheet(respaldoRows,[14,110],["A1:B1","A2:B2","A3:B3"],"",4)}:{})
  });
}
export function exportarReporte(jornadas,filters){
  descargarExcel(crearReporte(jornadas,filters),nombreReporte(jornadas));
}
