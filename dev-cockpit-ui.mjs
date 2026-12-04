import {createDevCockpit} from './dev-cockpit-handoff.mjs';
export function installDevCockpit(config){
 if(window.MeviDevCockpitUI)return;
 const client=createDevCockpit({...config,handleRequest:async(req,valid)=>{
  const nav=window.MeviGoogleNav;
  if(!nav?.startDevHandoff)return 'failed';
  const state=await nav.startDevHandoff(req,valid);
  if(state==='needs_selection'&&valid()&&document.visibilityState==='visible'&&!nav.hasPlannedRoute()&&!nav.guidanceRunning()){
   window.MeviWebNavParity?.open?.();window.MeviWebNavParity?.input?.(req.destination);
  }
  return state;
 }});
 let status=null,dialog=null;
 const paint=message=>{if(status)status.textContent=message};
 async function poll(){
  if(!client.paired()||document.visibilityState!=='visible')return;
  try{await client.poll();paint('Gekoppelt – Aufträge werden empfangen.')}
  catch{paint(client.paired()?'Verbindung vorübergehend gestört.':'Bitte erneut koppeln.')}
 }
 function open(){
  if(dialog){dialog.showModal();return}
  dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','ChatGPT Navigation');
  dialog.style.cssText='max-width:90vw;width:440px;background:#142332;color:white;border:1px solid #6b8495;border-radius:12px;padding:20px;font:inherit';
  const title=document.createElement('h2');title.textContent='ChatGPT Navigation';
  const form=document.createElement('form');
  const label=document.createElement('label');label.textContent='Kopplungsschlüssel';
  const secret=document.createElement('input');secret.type='password';secret.autocomplete='off';secret.required=true;secret.pattern='[a-f0-9]{64}';secret.maxLength=64;
  secret.style.cssText='display:block;width:100%;margin:12px 0';
  label.append(secret);
  const pair=document.createElement('button');pair.type='submit';pair.textContent='Koppeln';
  const close=document.createElement('button');close.type='button';close.textContent='Schließen';close.onclick=()=>dialog.close();
  const disconnect=document.createElement('button');disconnect.type='button';disconnect.textContent='Trennen';disconnect.onclick=()=>{client.disconnect();paint('Nicht gekoppelt.')};
  status=document.createElement('p');status.setAttribute('role','status');
  form.append(label,pair,disconnect,close,status);dialog.append(title,form);document.body.append(dialog);
  form.onsubmit=async e=>{e.preventDefault();const value=secret.value;secret.value='';pair.disabled=true;
   try{await client.pair(value);paint('Gekoppelt. ChatGPT Voice über den vorhandenen Button starten.');void poll()}
   catch{paint('Kopplung fehlgeschlagen.');}finally{pair.disabled=false}
  };
  dialog.addEventListener('close',()=>{secret.value=''});
  paint(client.paired()?'Gekoppelt.':'Nicht gekoppelt.');dialog.showModal();
 }
 window.MeviDevCockpitUI=Object.freeze({open});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void poll()});
 window.addEventListener('pageshow',()=>void poll());
 setInterval(()=>void poll(),2000);
}
