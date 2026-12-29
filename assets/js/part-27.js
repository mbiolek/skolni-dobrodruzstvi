/* Školní dobrodružství 50.8.73 – odolné dokončení aktualizací PWA.
 * 50.8.93: nabídka i bez řídicího workeru, reload po aktivaci, bez falešné hlášky po první instalaci. */
(()=>{'use strict';
const box=document.getElementById('pwa31bar'),msg=document.getElementById('pwa31msg'),actions=document.getElementById('pwa31actions');
if(!box||!msg||!actions)return;
const supported=location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
if(!supported||!('serviceWorker' in navigator))return;
const meter=document.createElement('div');meter.id='sd5086-progress';meter.hidden=true;
meter.innerHTML='<div class="sd5086-track" role="progressbar" aria-label="Stahování aktualizace" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div><small id="sd5086-progress-label">0 %</small>';
box.insertBefore(meter,actions);
const track=meter.querySelector('.sd5086-track'),fill=track.querySelector('span'),count=meter.querySelector('small');
let reg=null,installing=null,hiddenInstall=false,updateRequested=false,refreshing=false,hasController=!!navigator.serviceWorker.controller,lastLogBucket=-1,lastReadyVersion="nová",offeredWorker=null;
let readyPoll=null,readyPollCount=0,completedVersion="";
function diagnostic(type,detail){try{window.schoolDiagnostic?.(type,detail)}catch(_){}}
function hide(){box.style.display='none'}
function show(text,buttons=[],progress=null){
 msg.textContent=text;
 actions.replaceChildren();
 buttons.forEach(([label,fn,secondary])=>{const b=document.createElement('button');b.type='button';b.textContent=label;if(secondary)b.className='secondary';b.onclick=fn;actions.append(b)});
 if(progress){
   const percent=Math.max(0,Math.min(100,Math.round((progress.done||0)*100/Math.max(1,progress.total||1))));
   meter.hidden=false;track.setAttribute('aria-valuenow',String(percent));fill.style.width=percent+'%';
   count.textContent=`${percent} % · ${progress.done||0} z ${progress.total||0} souborů`;
 }else meter.hidden=true;
 box.style.display='block';
}
function stopReadyChecks(){if(readyPoll!==null){clearInterval(readyPoll);readyPoll=null;}readyPollCount=0;}
function reconcileCompleted(){
 if(updateRequested||hiddenInstall)return;
 if(reg?.waiting){stopReadyChecks();offer(reg);return;}
 if(installing?.state==='redundant'){
  stopReadyChecks();show('Aktualizace nebyla dokončena, aktuální verze je stále použitelná.',[
   ['Zkusit znovu',()=>reg?.update().catch(err=>diagnostic('update-error',String(err)))],['Zavřít',hide,true]
  ]);return;
 }
 if(installing?.state==='installed'&&!navigator.serviceWorker.controller){stopReadyChecks();hide();return;}
 // 50.8.93: first installation activates by itself (skipWaiting) – nothing to confirm.
 if(installing&&(installing.state==='activating'||installing.state==='activated')&&!reg?.waiting){stopReadyChecks();hide();return;}
 if(readyPollCount>=12){
   show('Soubory jsou stažené, ale prohlížeč zatím nepotvrdil připravenost aktualizace.',[
    ['Zkontrolovat dokončení',()=>{if(reg?.waiting){offer(reg);return;}reg?.update().then(()=>{if(reg?.waiting)offer(reg)}).catch(err=>diagnostic('update-error',String(err)))}],
    ['Skrýt oznámení',()=>{hiddenInstall=true;stopReadyChecks();hide()},true]
   ]);
 }
}
function scheduleReadyChecks(){
 if(readyPoll!==null)return;
 readyPollCount=0;
 readyPoll=setInterval(()=>{
  readyPollCount++;
  reconcileCompleted();
  if(reg?.waiting || readyPollCount>=60)stopReadyChecks();
 },500);
 reconcileCompleted();
}
function offer(registration){
 if(!registration?.waiting)return;
 stopReadyChecks();
 const w=registration.waiting;
 // 50.8.93: only a true first installation (no active worker) activates automatically.
 // A page without a controller (e.g. another window still holds the old version)
 // must still get the offer, otherwise the bar hung on "Čekám na potvrzení prohlížeče…".
 if(!registration.active){hide();return;}
 const ready=()=>{
   updateRequested=true;diagnostic('update','user accepted update');
   show('Aktualizuji aplikaci. Zachovám tvoje profily i výsledky.');
   // An uncontrolled page gets no reliable controllerchange: reload once the worker is active.
   w.addEventListener('statechange',()=>{if(w.state==='activated'&&!refreshing){refreshing=true;location.reload();}});
   w.postMessage({type:'SKIP_WAITING'});
 };
 if(offeredWorker===w)return;offeredWorker=w;
 diagnostic('update','download ready '+lastReadyVersion);
 show('Nová verze Školního dobrodružství je stažená. Chceš ji nyní použít?',[
  ['Aktualizovat nyní',ready],['Později',()=>{hiddenInstall=true;hide()},true]
 ]);
}
function onProgress(data){
 if(data?.type!=='SD_UPDATE_PROGRESS')return;
 // Late 'downloading 100 %' messages must never overwrite a ready update offer.
 if(offeredWorker&&reg?.waiting)return;
 if(data.stage==='downloading'){
   const p=Math.floor((data.done||0)*5/Math.max(data.total||1,1));
   if(lastLogBucket!==p){lastLogBucket=p;diagnostic('update-progress',`${data.version}: ${data.done}/${data.total} souborů`)}
   const completed=Number(data.total)>0&&Number(data.done)>=Number(data.total);
   if(completed){
     completedVersion=data.version||'nová';lastReadyVersion=completedVersion;
     if(reg?.waiting){offer(reg);return;}
     if(!hiddenInstall){show('Všechny soubory jsou stažené. Ověřuji připravenost aktualizace…',[
       ['Zkontrolovat dokončení',()=>reconcileCompleted()],
       ['Skrýt průběh',()=>{hiddenInstall=true;stopReadyChecks();hide()},true]
     ],data)}
     scheduleReadyChecks();
   } else if(!hiddenInstall){show('Stahuji novou verzi '+data.version+'. Aplikaci můžeš dál používat.',[
    ['Skrýt průběh',()=>{hiddenInstall=true;hide()},true]
   ],data)}
 } else if(data.stage==='ready'){
   lastReadyVersion=data.version||completedVersion||'nová';
   diagnostic('update','download completed '+data.version);
   if(reg?.waiting)offer(reg);
   else {if(!hiddenInstall)show('Nová verze je stažená. Čekám na potvrzení prohlížeče…',[
     ['Zkontrolovat dokončení',()=>reconcileCompleted()],
     ['Skrýt průběh',()=>{hiddenInstall=true;stopReadyChecks();hide()},true]
   ]);scheduleReadyChecks();}
 } else if(data.stage==='error'){
   diagnostic('update-error',data.detail||'chyba stahování');
   show('Aktualizaci se nepodařilo dokončit. Současná verze zůstává funkční.',[
    ['Zkusit znovu',()=>reg?.update().catch(err=>diagnostic('update-error',String(err)))],['Zavřít',hide,true]
   ]);
 }
}
navigator.serviceWorker.addEventListener('message',event=>onProgress(event.data));
navigator.serviceWorker.addEventListener('controllerchange',()=>{
 if(refreshing)return;
 // A new worker can only activate after an explicit choice or a first installation.
 const nowControlled=!!navigator.serviceWorker.controller;
 if(nowControlled && hasController){
   refreshing=true;stopReadyChecks();diagnostic('update','new worker activated – reload');
   location.reload();
 } else hasController=nowControlled;
});
function watch(worker){
 if(!worker||worker===installing)return;
 stopReadyChecks();installing=worker;offeredWorker=null;hiddenInstall=false;lastLogBucket=-1;
 diagnostic('update','install started');
 if(navigator.serviceWorker.controller)show('Zjištěna nová verze. Připravuji její bezpečné stažení…');
 worker.addEventListener('statechange',()=>{
  diagnostic('update',`worker state: ${worker.state}`);
  if(worker.state==='installed'){
    if(reg?.waiting)offer(reg);
    else if(navigator.serviceWorker.controller){show('Stažení dokončeno. Připravuji potvrzení aktualizace.');scheduleReadyChecks();}
    else hide();
  }
  if(worker.state==='activated' && !reg?.waiting && !updateRequested){stopReadyChecks();hide();}
  if(worker.state==='redundant' && !reg?.waiting){
    stopReadyChecks();show('Aktualizaci se nepodařilo dokončit. Současná verze zůstává funkční.',[
      ['Zkusit znovu',()=>reg?.update().catch(()=>{})],['Zavřít',hide,true]
    ]);
  }
 });
 worker.postMessage({type:'SD_UPDATE_GET_STATUS'});
}
navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(r=>{
 reg=r;
 if(r.installing)watch(r.installing);
 if(r.waiting)offer(r);
 r.addEventListener('updatefound',()=>watch(r.installing));
 r.update().catch(err=>diagnostic('update-error',String(err)));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)r.update().catch(()=>{})});
 window.addEventListener('focus',()=>r.update().catch(()=>{}));
 setInterval(()=>r.update().catch(()=>{}),60*60*1000);
}).catch(err=>{diagnostic('update-error','registrace: '+err);console.warn('Offline režim není dostupný',err)});
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();window.schoolInstallPrompt=event;
 if(reg?.installing||reg?.waiting)return;
 show('Školní dobrodružství si můžeš nainstalovat na plochu telefonu nebo počítače.',[
  ['Nainstalovat',async()=>{hide();const p=window.schoolInstallPrompt;if(p){p.prompt();await p.userChoice;window.schoolInstallPrompt=null}}],['Později',hide,true]
 ]);
});
window.addEventListener('appinstalled',hide);
})();
