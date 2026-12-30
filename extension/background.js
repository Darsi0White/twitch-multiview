async function readTabs(){
  const tabs=await chrome.tabs.query({url:'https://www.twitch.tv/*'});
  return (await Promise.all(tabs.map(async tab=>{
    try{const data=await chrome.tabs.sendMessage(tab.id,{type:'multiview:read'});return data?.channel?{...data,tabId:tab.id}:null;}catch{return null;}
  }))).filter(Boolean);
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.type!=='multiview:diagnostics')return;
  readTabs().then(rows=>reply({ok:true,rows}),()=>reply({ok:false}));return true;
});
chrome.runtime.onMessageExternal.addListener((message,sender,reply)=>{
  if(message?.type!=='multiview:points'||!Array.isArray(message.channels))return;
  const requested=new Set(message.channels.filter(x=>typeof x==='string'&&/^[a-z0-9_]{1,25}$/.test(x)));
  (async()=>{
    const results=await readTabs();
    const channels=Object.create(null);
    for(const result of results){if(requested.has(result.channel)&&(!channels[result.channel]||channels[result.channel].balance===null))channels[result.channel]={balance:result.balance,bonusAvailable:!!result.bonusAvailable,autoClaim:!!result.autoClaim};}
    reply({ok:true,channels});
  })().catch(()=>reply({ok:false}));return true;
});
