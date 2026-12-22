// Normalización de presentación y captura, sin migrar los datos existentes.
export const nombreMayusculas=value=>String(value??"").normalize("NFC").trim().replace(/\s+/gu," ").toLocaleUpperCase("es-MX");
export const contarLetras=value=>(nombreMayusculas(value).match(/\p{L}/gu)||[]).length;
export function nombreCompletoValido(value){
  const n=nombreMayusculas(value);
  return contarLetras(n)>=12 && n.split(" ").length>=2 && /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(n);
}
export function mayusculasAlEscribir(input){
  const mostrar=()=>{
    const value=input.value.toLocaleUpperCase("es-MX");
    if(input.value===value)return;
    const start=input.selectionStart,end=input.selectionEnd;
    input.value=value;
    if(start!==null&&end!==null)try{input.setSelectionRange(start,end);}catch{}
  };
  input.addEventListener("input",e=>{if(!e.isComposing)mostrar();});
  input.addEventListener("compositionend",mostrar);
  input.addEventListener("blur",()=>{input.value=nombreMayusculas(input.value);});
}
export function normalizarCatalogo(data){
  return Object.fromEntries(Object.entries(data||{}).map(([id,item])=>[id,item&&typeof item==="object"?{...item,...(typeof item.nombre==="string"?{nombre:nombreMayusculas(item.nombre)}:{})}:item]));
}
