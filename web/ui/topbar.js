import {bindHostLinks} from '../platform/documents.js';
export function initializeTopbar(root=document) {
  bindHostLinks(root);
  const release=import.meta.url.match(/\/assets\/([a-f0-9]{16})\//)?.[1];
  if(release)root.getElementById('appBuild').textContent='Build '+release;
  const credits=root.getElementById('appCredits'),notices=root.getElementById('appNotices');
  let loaded=false;
  credits.addEventListener('toggle',async()=>{
    if(!credits.open||loaded)return;
    loaded=true;
    try{
      const response=await fetch(new URL('../vendor/NOTICES.txt',import.meta.url));
      if(!response.ok)throw Error();
      notices.textContent=await response.text();
    }catch{
      loaded=false;
      notices.textContent='Credits unavailable. Reopen to try again.';
    }
  });
  const dialog=root.getElementById('qrDialog');
  root.getElementById('qrOpen').onclick=()=>{if(!dialog.open)dialog.showModal();};
  root.getElementById('qrClose').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
}
