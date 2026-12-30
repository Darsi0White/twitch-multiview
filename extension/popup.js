const auto=document.getElementById('auto'),id=document.getElementById('id'),copy=document.getElementById('copy'),list=document.getElementById('list');
id.textContent=chrome.runtime.id;
chrome.storage.local.get({autoClaim:false},r=>auto.checked=!!r.autoClaim);
auto.onchange=()=>chrome.storage.local.set({autoClaim:auto.checked});
copy.onclick=async()=>{try{await navigator.clipboard.writeText(chrome.runtime.id);copy.textContent='Скопировано';}catch{copy.textContent='Скопируйте ID вручную';}};
const el=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
const states={playing:'видео играет',paused:'пауза',buffering:'буферизация',ended:'видео завершено',unknown:'видео не найдено'};
let busy=false;
async function refresh(){
  if(busy)return;busy=true;
  try{
    const response=await chrome.runtime.sendMessage({type:'multiview:diagnostics'});
    if(!response?.ok)throw Error('Нет ответа расширения');
    const rows=response.rows||[];list.replaceChildren();
    if(!rows.length){list.textContent='Открой обычную страницу канала Twitch и авторизуйся. После установки расширения обнови уже открытые вкладки.';return;}
    for(const r of rows){
      const article=el('article',''),top=el('div','','row'),open=el('button','Перейти','secondary');
      open.onclick=async()=>{await chrome.tabs.update(r.tabId,{active:true});};
      top.append(el('strong',r.channel),open);article.append(top);
      article.append(el('div',r.balance??'Баланс недоступен','number'));
      let note='Начальное значение ещё не получено';
      if(r.firstBalance!==null&&r.balance!==null){const elapsed=Math.max(0,Math.floor((r.observedAt-r.observedSince)/60000));note='Было '+r.firstBalance+' · '+elapsed+' мин. наблюдения · '+(r.balance===r.firstBalance?'изменение не видно':'баланс изменился');}
      article.append(el('div',note,'change'),el('div',(states[r.videoState]||'статус неизвестен')+' · '+(r.visibility==='visible'?'вкладка видима':r.visibility==='hidden'?'вкладка в фоне':'видимость неизвестна'),'status'));
      if(r.bonusAvailable)article.append(el('div','Доступен сундук','status'));list.append(article);
    }
  }catch{list.textContent='Не удалось прочитать данные. Обнови открытые страницы Twitch и повтори.';}finally{busy=false;}
}
document.getElementById('refresh').onclick=refresh;
refresh();setInterval(refresh,5000);
