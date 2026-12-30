const ID='https://id.twitch.tv/oauth2', HELIX='https://api.twitch.tv/helix';
const HOUR=3600000, DAY=24*HOUR, SCOPE='user:read:follows';
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const cookie=(req,name)=>req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const secure=(url)=>url.protocol==='https:'?'; Secure':'';
const setCookie=(name,value,url,age)=>name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+secure(url);
const token=()=>crypto.randomUUID()+crypto.randomUUID();
const redirect=(path,cookies=[])=>{const h=new Headers({'Location':path,'Cache-Control':'no-store'});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:302,headers:h});};
export function cleanLogin(value){const s=String(value??'').trim();let v=s;if(/^https?:\/\//i.test(s)){try{const u=new URL(s);if(!['twitch.tv','www.twitch.tv','m.twitch.tv'].includes(u.hostname))return null;v=u.pathname.split('/').filter(Boolean)[0]??'';}catch{return null;}}return /^[a-z0-9_]{1,25}$/i.test(v)?v.toLowerCase():null;}
function configured(env){return !!(env.TWITCH_CLIENT_ID&&env.TWITCH_CLIENT_SECRET&&env.APP_ORIGIN&&env.DB);}
function assertConfig(env,url){if(!configured(env))throw new HttpError(503,'Сначала настройте Twitch OAuth и D1 (см. README).');if(url.origin!==env.APP_ORIGIN.replace(/\/$/,''))throw new HttpError(400,'Домен сайта не совпадает с APP_ORIGIN.');}
async function twitchToken(env,params){const res=await fetch(ID+'/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.TWITCH_CLIENT_ID,client_secret:env.TWITCH_CLIENT_SECRET,...params})});if(!res.ok)throw new HttpError(res.status===400||res.status===401?401:502,'Twitch не выдал токен. Войдите повторно.');return res.json();}
async function validate(access){const r=await fetch(ID+'/validate',{headers:{Authorization:'OAuth '+access}});if(r.status===401)return null;if(!r.ok)throw new HttpError(502,'Сервис авторизации Twitch временно недоступен.');return r.json();}
async function helix(env,access,path,params){const r=await fetch(HELIX+path+'?'+new URLSearchParams(params),{headers:{'Client-Id':env.TWITCH_CLIENT_ID,Authorization:'Bearer '+access}});if(!r.ok)throw new HttpError(r.status===401?401:r.status===429?429:502,r.status===429?'Лимит запросов Twitch. Попробуйте позже.':'Не удалось получить данные Twitch.');return r.json();}
function validIdentity(val,env,id){return val&&val.client_id===env.TWITCH_CLIENT_ID&&val.user_id===id&&val.scopes?.includes(SCOPE);}
async function session(req,env){const id=cookie(req,'tm_session');if(!id||!env.DB)return null;let s=await env.DB.prepare('SELECT * FROM sessions WHERE id=? AND session_exp>?').bind(id,Date.now()).first();if(!s)return null;
 try{
  if(s.expires_at<=Date.now()+60000){const t=await twitchToken(env,{grant_type:'refresh_token',refresh_token:s.refresh_token});const v=await validate(t.access_token);if(!validIdentity(v,env,s.user_id))throw new HttpError(401,'Сессия истекла.');s={...s,access_token:t.access_token,refresh_token:t.refresh_token||s.refresh_token,expires_at:Date.now()+t.expires_in*1000,validated_at:Date.now()};await env.DB.prepare('UPDATE sessions SET access_token=?,refresh_token=?,expires_at=?,validated_at=? WHERE id=?').bind(s.access_token,s.refresh_token,s.expires_at,s.validated_at,id).run();
  }else if(Date.now()-s.validated_at>=HOUR){const v=await validate(s.access_token);if(!validIdentity(v,env,s.user_id))throw new HttpError(401,'Доступ Twitch отозван.');await env.DB.prepare('UPDATE sessions SET validated_at=? WHERE id=?').bind(Date.now(),id).run();}
 }catch(e){if(e.status!==401)throw e;await env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(id).run();return null;}return s;}
function requireUser(s){if(!s)throw new HttpError(401,'Войдите через Twitch.');return s;}
async function favorites(env,id){return (await env.DB.prepare('SELECT broadcaster_id AS id,login,display_name,avatar FROM favorites WHERE user_id=? ORDER BY display_name COLLATE NOCASE').bind(id).all()).results;}
async function addFavorites(env,id,users){for(let i=0;i<users.length;i+=50){await env.DB.batch(users.slice(i,i+50).map(u=>env.DB.prepare('INSERT INTO favorites(user_id,broadcaster_id,login,display_name,avatar) VALUES(?,?,?,?,?) ON CONFLICT(user_id,broadcaster_id) DO UPDATE SET login=excluded.login,display_name=excluded.display_name,avatar=excluded.avatar').bind(id,u.id,u.login,u.display_name,u.avatar||'')));}}
export function chunks(items,n=100){return Array.from({length:Math.ceil(items.length/n)},(_,i)=>items.slice(i*n,(i+1)*n));}
// Public, unauthenticated DecAPI status; no Twitch account data is transmitted.
export function parseGuestStatus(value){
 const t=String(value).trim();if(/^\d+$/.test(t)&&Number.isSafeInteger(Number(t)))return {live:true,viewers:Number(t)};
 if(/^[a-z0-9_]+ is offline[.!]?$/i.test(t))return {live:false,viewers:null};
 if(/rate limit|too many requests/i.test(t))return {live:null,viewers:null,reason:'rate_limit'};
 if(/(?:user|channel|account).*(?:not found|does not exist|doesn.t exist|unknown)/i.test(t))return {live:null,viewers:null,reason:'not_found'};
 return {live:null,viewers:null,reason:'unrecognized'};
}
async function guestStatus(login,origin){
 const key=new Request(origin+'/api/guest-status-cache/'+login);
 const cache=globalThis.caches?.default;
 try{const cached=await cache?.match(key);if(cached)return await cached.json();}catch{}
 let result={live:null,viewers:null,reason:'network'};
 try{
  const r=await fetch('https://decapi.me/twitch/viewercount/'+encodeURIComponent(login),{headers:{Accept:'text/plain'},signal:AbortSignal.timeout(7000)});
  if(r.ok)result=parseGuestStatus(await r.text());
  else result={live:null,viewers:null,reason:r.status===429?'rate_limit':r.status===404?'not_found':r.status===403?'restricted':'upstream'};
 }catch(e){if(e.name==='TimeoutError'||e.name==='AbortError')result.reason='timeout';}
 if(cache){try{await cache.put(key,new Response(JSON.stringify(result),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+(result.live!==null||result.reason==='rate_limit'?60:15)}}));}catch{}}
 return result;
}
async function guestStreams(url){
 const raw=url.searchParams.getAll('channel');
 if(raw.length>20||raw.some(x=>!(/^[a-z0-9_]{1,25}$/i.test(x))))throw new HttpError(400,'Не более 20 корректных ников на запрос.');
 const names=[...new Set(raw.map(x=>x.toLowerCase()))];const channels=Object.create(null);
 // Keep upstream concurrency bounded and share short-lived public status cache.
 for(const batch of chunks(names,5))await Promise.all(batch.map(async login=>{channels[login]=await guestStatus(login,url.origin);}));
 return json({channels,checkedAt:Date.now(),source:'DecAPI',cacheMaxSeconds:300});
}
async function route(req,env){const url=new URL(req.url),path=url.pathname,method=req.method;
 if(!path.startsWith('/api/')&&!path.startsWith('/auth/'))return env.ASSETS.fetch(req);
 if(path==='/api/guest-streams'&&method==='GET')return guestStreams(url);
 if(path==='/api/config'&&method==='GET')return json({configured:configured(env)});
 assertConfig(env,url);
 if(method!=='GET'&&req.headers.get('Origin')!==url.origin)throw new HttpError(403,'Недопустимый источник запроса.');
 if(path==='/auth/login'&&method==='GET'){const state=token(),p=new URLSearchParams({client_id:env.TWITCH_CLIENT_ID,redirect_uri:env.APP_ORIGIN.replace(/\/$/,'')+'/auth/callback',response_type:'code',scope:SCOPE,state});return redirect(ID+'/authorize?'+p,[setCookie('tm_state',state,url,600)]);}
 if(path==='/auth/callback'&&method==='GET'){const state=url.searchParams.get('state');if(!state||state!==cookie(req,'tm_state'))throw new HttpError(400,'Неверный или устаревший OAuth state. Начните вход заново.');const clear=setCookie('tm_state','',url,0);if(url.searchParams.has('error'))return redirect('/?auth=denied',[clear]);const code=url.searchParams.get('code');if(!code)throw new HttpError(400,'Код авторизации отсутствует.');const t=await twitchToken(env,{grant_type:'authorization_code',code,redirect_uri:env.APP_ORIGIN.replace(/\/$/,'')+'/auth/callback'});const v=await validate(t.access_token);if(!validIdentity(v,env,v?.user_id))throw new HttpError(401,'Проверка токена Twitch не пройдена.');const u=(await helix(env,t.access_token,'/users',{})).data[0];if(!u||u.id!==v.user_id)throw new HttpError(401,'Не удалось подтвердить профиль.');const id=token(),now=Date.now();await env.DB.prepare('DELETE FROM sessions WHERE session_exp<=? OR id=?').bind(now,cookie(req,'tm_session')||'').run();await env.DB.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?)').bind(id,u.id,JSON.stringify({id:u.id,login:u.login,display_name:u.display_name,avatar:u.profile_image_url}),t.access_token,t.refresh_token,now+t.expires_in*1000,now,now+30*DAY).run();return redirect('/',[clear,setCookie('tm_session',id,url,30*86400)]);}
 if(path==='/auth/logout'&&method==='POST'){const id=cookie(req,'tm_session');if(id)await env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(id).run();return json({ok:true},200,{'Set-Cookie':setCookie('tm_session','',url,0)});}
 const s=await session(req,env);
 if(path==='/api/me'&&method==='GET')return json({user:s?JSON.parse(s.user_json):null});
 requireUser(s);const user=s.user_id,access=s.access_token;
 if(path==='/api/favorites'&&method==='GET')return json({favorites:await favorites(env,user)});
 if(path==='/api/favorites'&&method==='POST'){let b;try{b=await req.json();}catch{throw new HttpError(400,'Некорректный запрос.');}const login=cleanLogin(b.login);if(!login)throw new HttpError(400,'Введите ник или ссылку Twitch.');const u=(await helix(env,access,'/users',{login})).data[0];if(!u)throw new HttpError(404,'Канал не найден.');await addFavorites(env,user,[{...u,avatar:u.profile_image_url}]);return json({favorites:await favorites(env,user)});}
 if(path.startsWith('/api/favorites/')&&method==='DELETE'){const id=path.split('/').pop();if(!/^\d+$/.test(id))throw new HttpError(400,'Неверный ID канала.');await env.DB.prepare('DELETE FROM favorites WHERE user_id=? AND broadcaster_id=?').bind(user,id).run();return json({favorites:await favorites(env,user)});}
 if(path==='/api/import'&&method==='POST'){let after='',all=[];do{const p={user_id:user,first:'100'};if(after)p.after=after;const r=await helix(env,access,'/channels/followed',p);all.push(...r.data.map(x=>({id:x.broadcaster_id,login:x.broadcaster_login,display_name:x.broadcaster_name})));after=r.pagination?.cursor;}while(after);await addFavorites(env,user,all);return json({favorites:await favorites(env,user),imported:all.length});}
 if(path==='/api/streams'&&method==='GET'){const fav=await favorites(env,user);let streams=[];for(const batch of chunks(fav)){const p=new URLSearchParams({first:'100'});for(const f of batch)p.append('user_id',f.id);const r=await helix(env,access,'/streams',p);streams.push(...r.data);}return json({streams,checkedAt:Date.now()});}
 throw new HttpError(404,'Запрос не найден.');
}
export default {async fetch(req,env){try{return await route(req,env);}catch(e){return json({error:e.status?e.message:'Внутренняя ошибка сервера.'},e.status||500);}}};
