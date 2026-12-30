import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('unconfigured site boots into guest, saves channels, shows only confirmed live counts, removes channels',async()=>{
 const nodes=new Map(),storage=new Map(),players=[];
 function node(){return {hidden:false,value:'',style:{},clientWidth:1200,lastChild:{},children:[],classList:{toggle(){}},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},querySelector(){return this.submit??=node()},setAttribute(){},remove(){}}}
 function get(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}
 class Player {static READY='ready';static ONLINE='online';static OFFLINE='offline';static PLAYING='playing';constructor(id,options){this.id=id;this.options=options;this.events={};players.push(this);}addEventListener(e,fn){this.events[e]=fn;}pause(){}}
 const w={Twitch:{Player},addEventListener(){}};
 const context=vm.createContext({document:{getElementById:get,createElement:node,querySelectorAll:()=>[]},window:w,Twitch:w.Twitch,location:{hostname:'example.com',search:''},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fetch:async()=>({ok:true,json:async()=>({configured:false})}),setInterval:()=>1,clearInterval(){},URL,URLSearchParams,Option:function(){},console});
 vm.runInContext(source,context);await new Promise(r=>setImmediate(r));
 assert.equal(get('channel').disabled,false);assert.equal(get('login').hidden,true);
 get('channel').value='https://www.twitch.tv/sasavot';await get('add-form').onsubmit({preventDefault(){},currentTarget:get('add-form')});
 assert.equal(players[0].options.channel,'sasavot');assert.equal(get('favorite-count').textContent,1);assert.equal(get('live-count').textContent,'—');assert.equal(get('viewers').textContent,'—');assert.deepEqual(JSON.parse(storage.get('tm-guest-favorites')),['sasavot']);
 players[0].events.online();assert.equal(get('live-count').textContent,'1');players[0].events.offline();assert.equal(get('live-count').textContent,'0');
 vm.runInContext('remove(state.favorites[0])',context);assert.equal(get('favorite-count').textContent,0);assert.deepEqual(JSON.parse(storage.get('tm-guest-favorites')),[]);
});
