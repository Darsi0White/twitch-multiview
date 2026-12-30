(() => {
  const BONUS='[data-test-selector="claimable-bonus__icon"], [data-test-selector="claimable-bonus"], button[data-a-target="claimable-bonus"], button[data-test-selector="claimable-bonus__button"]';
  const ROOT='[data-test-selector="community-points-summary"], .community-points-summary';
  const RESERVED=new Set(['directory','downloads','settings','subscriptions','inventory','wallet','videos','search','u','p','user','embed','login','signup','popout','moderator']);
  let autoClaim=false, lastClick=0, lastButton=null;
  chrome.storage.local.get({autoClaim:false},r=>{autoClaim=!!r.autoClaim;});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.autoClaim)autoClaim=!!changes.autoClaim.newValue;});
  function channel(){const parts=location.pathname.split('/').filter(Boolean);return parts.length===1&&/^[a-z0-9_]{1,25}$/i.test(parts[0])&&!RESERVED.has(parts[0].toLowerCase())?parts[0].toLowerCase():null;}
  function visible(el){return !!(el&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');}
  function bonusButton(){for(const el of document.querySelectorAll(BONUS)){const b=el.closest('button')||el.querySelector('button');if(b&&visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&!/Destructive/.test(b.className))return b;}return null;}
  function balance(){for(const root of document.querySelectorAll(ROOT)){if(!visible(root))continue;const el=root.querySelector('[data-test-selector="balance-string"], [data-a-target="balance-string"], .animated-number');const text=(el?.textContent||'').trim();if(text&&/^[\d\s.,\u00a0\u202f]+(?:[kKmMbBкКмМ])?$/.test(text))return text;}return null;}
  function snapshot(){if(!channel())return null;return {channel:channel(),balance:balance(),bonusAvailable:!!bonusButton(),autoClaim};}
  function tick(){if(!autoClaim||!channel())return;const b=bonusButton();if(!b){lastButton=null;return;}if(b===lastButton||Date.now()-lastClick<5000)return;lastButton=b;lastClick=Date.now();b.click();}
  // Only clicks a real, visible native reward button. Never fakes watch time or calls private APIs.
  setInterval(tick,2000);
  chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{if(message?.type==='multiview:read')sendResponse(snapshot());});
})();
