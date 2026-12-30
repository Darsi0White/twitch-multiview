(() => {
  const BONUS='[data-test-selector="claimable-bonus__icon"], [data-test-selector="claimable-bonus"], button[data-a-target="claimable-bonus"], button[data-test-selector="claimable-bonus__button"]';
  const ROOT='[data-test-selector="community-points-summary"], .community-points-summary';
  const RESERVED=new Set(['directory','downloads','settings','subscriptions','inventory','wallet','videos','search','u','p','user','embed','login','signup','popout','moderator']);
  let autoClaim=false, lastClick=0, lastButton=null, observedChannel=null, firstBalance=null, observedSince=null;
  chrome.storage.local.get({autoClaim:false},r=>{autoClaim=!!r.autoClaim;});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.autoClaim)autoClaim=!!changes.autoClaim.newValue;});
  function channel(){const parts=location.pathname.split('/').filter(Boolean);return parts.length===1&&/^[a-z0-9_]{1,25}$/i.test(parts[0])&&!RESERVED.has(parts[0].toLowerCase())?parts[0].toLowerCase():null;}
  function visible(el){return !!(el&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');}
  function bonusButton(){for(const el of document.querySelectorAll(BONUS)){const b=el.closest('button')||el.querySelector('button');if(b&&visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&!/Destructive/.test(b.className))return b;}return null;}
  function balance(){for(const root of document.querySelectorAll(ROOT)){if(!visible(root))continue;const el=root.querySelector('[data-test-selector="balance-string"], [data-a-target="balance-string"], .animated-number');const text=(el?.textContent||'').trim();if(text&&/^[\d\s.,\u00a0\u202f]+(?:[kKmMbBкКмМ])?$/.test(text))return text;}return null;}
  function snapshot(){
    const login=channel();if(!login){observedChannel=null;firstBalance=null;observedSince=null;return null;}
    if(login!==observedChannel){observedChannel=login;firstBalance=null;observedSince=null;lastButton=null;}
    const current=balance();
    if(current!==null&&firstBalance===null){firstBalance=current;observedSince=Date.now();}
    const video=document.querySelector?.('video');
    const videoState=!video?'unknown':video.paused?'paused':video.ended?'ended':video.readyState<3?'buffering':'playing';
    return {channel:login,balance:current,bonusAvailable:!!bonusButton(),autoClaim,firstBalance,observedSince,observedAt:Date.now(),videoState,visibility:document.visibilityState||'unknown'};
  }
  function tick(){if(!autoClaim||!channel())return;const b=bonusButton();if(!b){lastButton=null;return;}if(b===lastButton||Date.now()-lastClick<5000)return;lastButton=b;lastClick=Date.now();b.click();}
  // Only clicks a real, visible native reward button. Never fakes watch time or calls private APIs.
  setInterval(tick,2000);
  snapshot();setInterval(snapshot,15000);
  chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{if(message?.type==='multiview:read')sendResponse(snapshot());});
})();
