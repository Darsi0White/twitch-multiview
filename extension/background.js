chrome.runtime.onMessageExternal.addListener((message,sender,reply)=>{
  if(message?.type!=='multiview:points'||!Array.isArray(message.channels))return;
  const requested=new Set(message.channels.filter(x=>typeof x==='string'&&/^[a-z0-9_]{1,25}$/.test(x)));
  (async()=>{
    const tabs=await chrome.tabs.query({url:'https://www.twitch.tv/*'});
    const results=await Promise.all(tabs.map(async tab=>{try{return await chrome.tabs.sendMessage(tab.id,{type:'multiview:read'});}catch{return null;}}));
    const channels=Object.create(null);
    for(const result of results){if(result&&requested.has(result.channel)&&!channels[result.channel])channels[result.channel]={balance:result.balance,bonusAvailable:!!result.bonusAvailable,autoClaim:!!result.autoClaim};}
    reply({ok:true,channels});
  })().catch(()=>reply({ok:false}));return true;
});
