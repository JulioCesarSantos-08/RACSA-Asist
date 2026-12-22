(() => {
  const safeRead = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const safeWrite = (key,value) => { try { localStorage.setItem(key,value); } catch {} };
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
  let deferred = null, loggedIn = false, dialog = null, askedThisPage = false;
  const day = 86400000;
  function eligible(force=false) { return !standalone() && (deferred || ios) && (force || (!askedThisPage && Date.now() - Number(safeRead("racsa_install_deferred")||0)>7*day)); }
  function closeDialog(remember=true){dialog?.remove();dialog=null;if(remember)safeWrite("racsa_install_deferred",Date.now());}
  function showInstall(force=false) {
    if (dialog || !eligible(force) || document.querySelector(".splash")) return false;
    askedThisPage=true;
    dialog=document.createElement("div");dialog.className="install-dialog";dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-labelledby","installTitle");
    dialog.innerHTML='<article><div class="install-brand"><img src="imagenes/pwa-192.png" alt=""><div><h2 id="installTitle">Instala RACSA</h2><p class="muted">Acceso rápido a tus asistencias</p></div></div><p>Agrega la aplicación a tu pantalla de inicio para registrar tu jornada con mayor facilidad.</p><p class="hint" id="iosInstall" hidden>En Safari, toca Compartir y elige <strong>Agregar a pantalla de inicio</strong>. Confirma con Agregar.</p><button class="btn btn-primary" id="installNow">Instalar aplicación</button><button class="btn btn-outline" id="installLater">En otro momento</button></article>';
    document.body.append(dialog);
    const installNow=dialog.querySelector("#installNow");
    if(!deferred && ios){dialog.querySelector("#iosInstall").hidden=false;installNow.textContent="Entendido";}
    installNow.onclick=async()=>{
      if(deferred){const event=deferred;deferred=null;try{await event.prompt();const choice=await event.userChoice;closeDialog(choice.outcome!=="accepted");}catch{closeDialog();}}
      else closeDialog();
    };
    dialog.querySelector("#installLater").onclick=()=>closeDialog();
    dialog.addEventListener("keydown",e=>{if(e.key==="Tab"){const buttons=[...dialog.querySelectorAll("button")];if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===buttons.at(-1)){e.preventDefault();buttons[0].focus();}}});
    dialog.addEventListener("keydown",e=>{if(e.key==="Escape")closeDialog();});
    installNow.focus();
    return true;
  }
  addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferred=e;if(loggedIn)showInstall();});
  addEventListener("appinstalled",()=>{deferred=null;closeDialog(false);updateInstallButton();});
  function updateInstallButton(){const btn=document.getElementById("btnInstallApp");if(!btn)return;btn.hidden=standalone();btn.onclick=()=>{if(showInstall(true))return;alert(standalone()?"La aplicación ya está instalada.":"Si tu navegador permite instalarla, busca Instalar aplicación o Agregar a pantalla de inicio en su menú.");};}
  const ready = new Promise(resolve=>{
    const start=()=>{
      updateInstallButton();
      // Only the start page plays the introduction. Web and installed first launches are tracked separately.
      if(!document.body.classList.contains("login-page")){resolve();return;}
      const key=standalone()?"racsa_intro_installed_v2":"racsa_intro_web_v2";
      const last=Number(safeRead(key)||0);
      if(last&&Date.now()-last<30*day){resolve();return;}
      const root=document.createElement("div");root.className="splash";root.setAttribute("aria-label","Bienvenido a RACSA");
      root.innerHTML='<div class="splash-scene"></div><div class="splash-shade"></div><div class="splash-glow"></div><div class="splash-brand"><img src="imagenes/logo1.png" alt="RACSA · Un nuevo concepto de riego"><p>Control de asistencia</p></div><div class="splash-bottom"><div class="splash-track"><div class="splash-progress"></div></div><button type="button" class="splash-skip">Omitir</button></div>';
      for(let i=0;i<12;i++){const drop=document.createElement("span");drop.className="splash-drop";drop.style.cssText="width:3px;height:5px;left:"+(7+i*7.3)+"%;top:"+(72+(i%3)*5)+"%;animation-delay:"+(i*.19)+"s";root.append(drop);}
      document.body.append(root);safeWrite(key,Date.now());
      let ended=false;const finish=()=>{if(ended)return;ended=true;root.classList.add("fade");setTimeout(()=>{root.remove();resolve();},300);};root.querySelector("button").onclick=finish;setTimeout(finish,matchMedia("(prefers-reduced-motion: reduce)").matches?900:6700);
    };
    if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
  });
  window.racsaPwa={ready,authenticated:()=>{loggedIn=true;updateInstallButton();ready.then(()=>setTimeout(()=>showInstall(),1000));},install:()=>showInstall(true)};
  if("serviceWorker" in navigator && location.protocol!=="file:")addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(e=>console.warn("PWA",e)));
})();
