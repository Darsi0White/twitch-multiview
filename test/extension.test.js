import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../extension/content.js',import.meta.url),'utf8');
function fixture({autoClaim=true,pathname='/sasavot',present=true,balance='12.4K'}={}){
 let tick,message,clicks=0,enabled=autoClaim,now=10000,hasBonus=present,currentBalance=balance,video={paused:false,ended:false,readyState:4};
 const button={getClientRects:()=>[{}],disabled:false,getAttribute:()=>null,className:'button',click(){clicks++;},closest:()=>button};
 const root={getClientRects:()=>[{}],querySelector:()=>({textContent:currentBalance})};
 const ctx={location:{pathname},getComputedStyle:()=>({visibility:'visible'}),Date:{now:()=>now},document:{visibilityState:'visible',querySelector:()=>video,querySelectorAll:s=>s.includes('community-points-summary')?[root]:hasBonus?[button]:[]},setInterval:(fn,delay)=>{if(delay===2000)tick=fn;},chrome:{storage:{local:{get:(d,cb)=>cb({autoClaim:enabled})},onChanged:{addListener(){}}},runtime:{onMessage:{addListener(fn){message=fn;}}}}};
 vm.runInNewContext(source,ctx);
 return {setBalance:value=>{currentBalance=value;now+=300000;},pause:()=>{video.paused=true;},tick:()=>tick(),clicks:()=>clicks,read:()=>{let data;message({type:'multiview:read'},{},x=>data=x);return data;},hide:()=>{hasBonus=false;},show:()=>{hasBonus=true;now+=6000;}};
}
test('real visible bonus clicked once, visible balance returned without estimating',()=>{const f=fixture();f.tick();f.tick();assert.equal(f.clicks(),1);assert.equal(f.read().balance,'12.4K');assert.equal(f.read().channel,'sasavot');f.hide();f.tick();f.show();f.tick();assert.equal(f.clicks(),2);});
test('auto claim off or absent bonus never clicks',()=>{const off=fixture({autoClaim:false});off.tick();assert.equal(off.clicks(),0);const absent=fixture({present:false});absent.tick();assert.equal(absent.clicks(),0);assert.equal(absent.read().bonusAvailable,false);});
test('embedded chat or non-channel page never clicks',()=>{for(const pathname of ['/embed/sasavot/chat','/directory','/sasavot/videos']){const f=fixture({pathname});f.tick();assert.equal(f.clicks(),0);assert.equal(f.read(),null);}});
test('unrecognized balance is not invented',()=>{const f=fixture({balance:'unknown'});assert.equal(f.read().balance,null);});

test('diagnostic reports actual initial and later visible balances, not calculated rewards',()=>{const f=fixture({autoClaim:false,balance:'1200'});const initial=f.read();assert.equal(initial.firstBalance,'1200');assert.equal(initial.balance,'1200');assert.equal(initial.videoState,'playing');f.setBalance('1210');f.pause();const after=f.read();assert.equal(after.firstBalance,'1200');assert.equal(after.balance,'1210');assert.equal(after.observedAt-after.observedSince,300000);assert.equal(after.videoState,'paused');assert.equal(f.clicks(),0);});
