import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('unconfigured site boots into guest, saves channels, shows only confirmed live counts, removes channels',async()=>{
 const nodes=new Map(),storage=new Map(),players=[];let apiLive=false;
 function node(){return {hidden:false,value:'',style:{},clientWidth:1200,lastChild:{},children:[],classList:{toggle(){}},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},querySelector(){return this.submit??=node()},setAttribute(){},remove(){}}}
 function get(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}
 class Player {static READY='ready';static ONLINE='online';static OFFLINE='offline';static PLAYING='playing';static PAUSE='paused';static PLAYBACK_BLOCKED='blocked';constructor(id,options){this.id=id;this.options=options;this.events={};players.push(this);}addEventListener(e,fn){this.events[e]=fn;}pause(){this.paused=true;}play(){this.paused=false;this.playCalls=(this.playCalls||0)+1;}isPaused(){return this.paused??true;}setVolume(){}setMuted(value){this.muted=value;}getQualities(){return ['auto','720p60','160p30'];}getQuality(){return this.currentQuality||'auto';}setQuality(value){this.currentQuality=value;}}
 const w={Twitch:{Player},addEventListener(){}};
 const context=vm.createContext({document:{getElementById:get,createElement:node,querySelectorAll:()=>[]},window:w,Twitch:w.Twitch,location:{hostname:'example.com',search:''},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fetch:async path=>({ok:true,json:async()=>path.includes('guest-streams')?{channels:{sasavot:{live:apiLive,viewers:apiLive?12:null}}}:{configured:false}}),setInterval:()=>1,clearInterval(){},URL,URLSearchParams,Option:function(){},console});
 vm.runInContext(source,context);await new Promise(r=>setImmediate(r));
 assert.equal(get('channel').disabled,false);assert.equal(get('login').hidden,true);
 get('channel').value='https://www.twitch.tv/sasavot';await get('add-form').onsubmit({preventDefault(){},currentTarget:get('add-form')});
 assert.equal(players.length,0);assert.equal(get('favorite-count').textContent,1);assert.equal(get('live-count').textContent,'0');assert.equal(get('viewers').textContent,'0');assert.deepEqual(JSON.parse(storage.get('tm-guest-favorites')),['sasavot']);
 apiLive=true;await vm.runInContext('pollGuest()',context);
 assert.equal(players.length,1);assert.equal(players[0].options.channel,'sasavot');assert.equal(players[0].options.autoplay,true);assert.equal(players[0].options.muted,false);assert.equal(get('live-count').textContent,'1');assert.equal(get('viewers').textContent,'12');
 players[0].events.ready();assert.equal(players[0].currentQuality,undefined);players[0].events.playing();assert.equal(players[0].currentQuality,'160p30');get('mute-all').onclick();assert.equal(players[0].muted,true);get('play-all').onclick();assert.equal(players[0].muted,false);assert.equal(players[0].playCalls,1);
 players[0].pause();players[0].events.paused();vm.runInContext("state.cards.get('guest-sasavot').checkPlayback(Date.now()+20000)",context);assert.equal(players[0].playCalls,2);
 const originalCard=vm.runInContext("state.cards.get('guest-sasavot').card",context);
 players[0].pause();players[0].events.paused();vm.runInContext("state.cards.get('guest-sasavot').checkPlayback(Date.now()+51000)",context);assert.equal(players.length,2);
 assert.equal(vm.runInContext("state.cards.get('guest-sasavot').card",context),originalCard);
 players[0].events.offline();assert.equal(vm.runInContext('state.cards.size',context),1); // stale events ignored
 players[1].events.ready();players[1].events.playing();get('play-all').onclick();assert.equal(players[1].playCalls,1);players[1].pause();players[1].events.blocked();vm.runInContext("state.cards.get('guest-sasavot').checkPlayback(Date.now()+600000)",context);assert.equal(players.length,2);assert.equal(players[1].playCalls,1);
 get('collapse-all').onclick();assert.equal(players.length,2);assert.equal(vm.runInContext("state.cards.get('guest-sasavot').collapsed",context),true);assert.equal(get('collapse-all').textContent,'Развернуть все');get('collapse-all').onclick();assert.equal(players.length,2);assert.equal(vm.runInContext("state.cards.get('guest-sasavot').collapsed",context),false);players[1].events.offline();assert.equal(get('live-count').textContent,'0');assert.equal(vm.runInContext('state.cards.size',context),0);assert.equal(players[1].paused,true);
 await vm.runInContext('pollGuest()',context);assert.equal(players.length,2);assert.equal(vm.runInContext('state.cards.size',context),0);
 apiLive=false;await vm.runInContext('pollGuest()',context);apiLive=true;await vm.runInContext('pollGuest()',context);assert.equal(players.length,3);assert.equal(vm.runInContext('state.cards.size',context),1);
 vm.runInContext('remove(state.favorites[0])',context);assert.equal(get('favorite-count').textContent,0);assert.deepEqual(JSON.parse(storage.get('tm-guest-favorites')),[]);
});
test('minimum video quality ignores audio and auto, ranks by resolution then fps',()=>{
 const context=vm.createContext({});
 const fn=source.slice(source.indexOf('function lowestQuality('),source.indexOf('function guestLogin('));
 vm.runInContext(fn,context);
 const select=values=>context.lowestQuality(values)?.id;
 assert.equal(select(['source','auto','audio_only','720p60','160p30','360p30']),'160p30');
 assert.equal(select([{group:'480p60',name:'480p60'},{group:'480p30',name:'480p30'}, {group:'chunked',name:'1080p60 (source)'}]),'480p30');
 assert.equal(select(['chunked']),'chunked');
 assert.equal(select(['auto','audio_only']),undefined);
});

test('manual column count may exceed viewport fit but not number of cards',()=>{
 const context=vm.createContext({});vm.runInContext(source.slice(source.indexOf('function columnCount('),source.indexOf('function layout(')),context);
 assert.equal(context.columnCount('7',10,2),7);assert.equal(context.columnCount('100',3,2),3);assert.equal(context.columnCount('',10,2),2);assert.equal(context.columnCount('0',10,2),2);
});
