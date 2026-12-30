const auto=document.getElementById('auto'),id=document.getElementById('id'),copy=document.getElementById('copy');
id.textContent=chrome.runtime.id;
chrome.storage.local.get({autoClaim:false},r=>auto.checked=!!r.autoClaim);
auto.onchange=()=>chrome.storage.local.set({autoClaim:auto.checked});
copy.onclick=async()=>{try{await navigator.clipboard.writeText(chrome.runtime.id);copy.textContent='Скопировано';}catch{copy.textContent='Скопируйте ID вручную';}};
