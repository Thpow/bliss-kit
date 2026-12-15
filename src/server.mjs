#!/usr/bin/env node
import {createServer as createHttpServer} from 'node:http'
import {createServer as createHttpsServer} from 'node:https'
import {timingSafeEqual} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import {appendEntry,readEntries,verifyCorpus} from './sealed.mjs'
import {packRecall} from './recall.mjs'
import {processMailbox,writeDirective} from './steering.mjs'

const arg=name=>{const prefix=`--${name}=`;const hit=process.argv.find(item=>item.startsWith(prefix));return hit?hit.slice(prefix.length):null}
const corpusDir=arg('corpus')||process.env.BLISS_CORPUS_DIR||'sample/corpus'
const mailboxRoot=arg('mailbox')||process.env.BLISS_MAILBOX_DIR||'runtime/mailbox'
const port=Number(arg('port')||process.env.PORT||4319)
const host=arg('host')||process.env.BIND_HOST||'127.0.0.1'
const token=process.env.BLISS_KIT_TOKEN||''
const loopback=['127.0.0.1','::1','localhost'].includes(host)
const tlsKey=process.env.BLISS_KIT_TLS_KEY||''
const tlsCert=process.env.BLISS_KIT_TLS_CERT||''
const tls=Boolean(tlsKey&&tlsCert)
const tlsTerminated=process.env.BLISS_KIT_TLS_TERMINATED==='true'
const allowCleartext=process.env.BLISS_KIT_ALLOW_CLEARTEXT==='true'
if(!loopback&&!token)throw Error('BLISS_KIT_TOKEN is required when binding beyond loopback')
if(!loopback&&!tls&&!tlsTerminated&&!allowCleartext)throw Error('non-loopback serving requires TLS, TLS termination, or explicit BLISS_KIT_ALLOW_CLEARTEXT=true')
mkdirSync(corpusDir,{recursive:true})

function page(){
return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bliss Kit mind corpus</title><style>
:root{color-scheme:dark;background:#071117;color:#d8edf3;font-family:Inter,system-ui,sans-serif}body{margin:0;background:radial-gradient(circle at 50% 20%,#102631,#071117 62%)}
header{display:flex;justify-content:space-between;align-items:center;padding:18px 28px;border-bottom:1px solid #1e3540}h1{font-size:22px;margin:0;font-weight:650}header small{color:#7fa4ae}
main{display:grid;grid-template-columns:minmax(420px,1.2fr) minmax(340px,.8fr);gap:16px;padding:18px 28px}section{background:#0c1820cc;border:1px solid #203842;border-radius:14px;padding:14px;box-shadow:0 20px 60px #0006}canvas{width:100%;height:590px;display:block;border-radius:10px;background:#081117}h2{font-size:13px;text-transform:uppercase;letter-spacing:.12em;color:#8fb7c2}form{display:flex;gap:8px;margin:8px 0 12px}input,textarea{flex:1;background:#081117;border:1px solid #29424d;color:#d8edf3;border-radius:8px;padding:9px}button{background:#65e6ad;color:#062018;border:0;border-radius:8px;padding:9px 13px;font-weight:700;cursor:pointer}textarea{min-height:70px;font-family:inherit}.entry{border-top:1px solid #203842;padding:10px 0;font-size:13px}.entry small{color:#82a5af;display:block;margin-bottom:4px}.citation{color:#f7ba7c;font-family:monospace}.key{display:flex;gap:12px;color:#8fb7c2;font-size:11px;margin-top:8px}.key i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}.error{color:#ff7189}@media(max-width:900px){main{grid-template-columns:1fr}canvas{height:430px}}
</style><header><h1>Bliss Kit <small>sealed mind corpus</small></h1><small id=status>loading</small></header><main><section><h2>Memory constellation</h2><canvas id=graph></canvas><div class=key><span><i style="background:#bba1ff"></i>human</span><span><i style="background:#70eeb6"></i>machine</span><span><i style="background:#f7ba7c"></i>mixed</span><span>drag pan · wheel zoom · click inspect</span></div></section><section><h2>Recall</h2><form id=ask><input name=q placeholder="Ask the sealed corpus" required><button>Search</button></form><div id=answer></div><h2>Steer</h2><form id=steer><textarea name=body placeholder="Directive for the corpus steering mailbox" required></textarea><button>Seal</button></form><div id=inspect><h2>Inspect</h2><div class=entry><small>Click a constellation node to inspect the exact sealed entry. Search results include stable [entry:sha256] citations.</small></div></div></section></main><script>
let entries=[],cam={k:1,x:0,y:0},nodes=[],selected=null,hover=null
const canvas=document.querySelector('#graph'),ctx=canvas.getContext('2d'),colors={human:'#bba1ff',machine:'#70eeb6',mixed:'#f7ba7c'}
function esc(s){return String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
async function api(path,options={}){const r=await fetch(path,{headers:{'content-type':'application/json','x-bliss-kit-ui':'same-origin'},...options});const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||r.status);return data}
function layout(){const w=canvas.width,h=canvas.height,groups={human:[w*.28,h*.34],machine:[w*.68,h*.36],mixed:[w*.5,h*.72]};nodes=[];for(const kind of Object.keys(groups)){const group=entries.filter(e=>e.provenance===kind);group.forEach((entry,i)=>{const n=Math.max(1,group.length),a=i*2.399963,r=(34+Math.min(w,h)*.22)*Math.sqrt((i+.5)/n),[cx,cy]=groups[kind];nodes.push({entry,x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r*.78})})}fit()}
function fit(){if(!nodes.length){cam={k:1,x:0,y:0};return}const xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y),minx=Math.min(...xs),maxx=Math.max(...xs),miny=Math.min(...ys),maxy=Math.max(...ys);cam.k=Math.min(8,canvas.width*.86/(maxx-minx||1),canvas.height*.82/(maxy-miny||1));cam.x=canvas.width/2-cam.k*(minx+maxx)/2;cam.y=canvas.height/2-cam.k*(miny+maxy)/2}
function paint(){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.translate(cam.x,cam.y);ctx.scale(cam.k,cam.k);const byid=new Map(nodes.map(n=>[n.entry.id,n]));ctx.lineWidth=.8;for(const n of nodes){const previous=n.entry.prev&&byid.get(n.entry.prev);if(previous){const mx=(n.x+previous.x)/2,my=(n.y+previous.y)/2-18;ctx.strokeStyle='#5b728044';ctx.beginPath();ctx.moveTo(previous.x,previous.y);ctx.quadraticCurveTo(mx,my,n.x,n.y);ctx.stroke()}for(const parent of n.entry.parents){const target=byid.get(parent);if(target){ctx.strokeStyle='#f7ba7c88';ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(target.x,target.y);ctx.lineTo(n.x,n.y);ctx.stroke();ctx.setLineDash([])}}}for(const n of nodes){const hot=n===selected||n===hover,color=colors[n.entry.provenance]||'#81bdf7';ctx.strokeStyle=color+'18';ctx.lineWidth=1;ctx.beginPath();ctx.arc(n.x,n.y,16,0,Math.PI*2);ctx.stroke();ctx.fillStyle=color+(hot?'ff':'cc');ctx.shadowColor=color;ctx.shadowBlur=hot?18:7;ctx.beginPath();ctx.arc(n.x,n.y,hot?5.5:3.6,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle=hot?'#eaf6f4':color+'d8';ctx.font='10px monospace';const label=n.entry.body.split(/\s+/).slice(0,5).join(' ');ctx.fillText(label.slice(0,34),n.x+8,n.y+4)}ctx.restore();ctx.fillStyle='#65e6ad';ctx.font='11px monospace';ctx.textAlign='center';ctx.fillText(entries.length+' SEALED · HEAD '+(entries.at(-1)?.id||'empty').slice(0,12),canvas.width/2,canvas.height-18);ctx.textAlign='left'}
function resize(){canvas.width=canvas.clientWidth*devicePixelRatio;canvas.height=canvas.clientHeight*devicePixelRatio;layout();paint()}
function inspect(n){selected=n;paint();document.querySelector('#inspect').innerHTML=n?'<h2>Entry</h2><div class=entry><small><span class=citation>[entry:'+n.entry.id+']</span> · '+esc(n.entry.at)+' · '+esc(n.entry.provenance)+'</small><p>'+esc(n.entry.body)+'</p><small>sources '+esc((n.entry.sourceRefs||[]).join(', ')||'none')+' · parents '+(n.entry.parents||[]).length+'</small></div>':''}
function hit(e){const x=(e.offsetX*devicePixelRatio-cam.x)/cam.k,y=(e.offsetY*devicePixelRatio-cam.y)/cam.k;let best=null,d=Math.max(12/cam.k,6);for(const n of nodes){const distance=Math.hypot(n.x-x,n.y-y);if(distance<d){best=n;d=distance}}return best}
let drag=null;canvas.onpointerdown=e=>{const x=e.offsetX*devicePixelRatio,y=e.offsetY*devicePixelRatio;drag={x,y,sx:x,sy:y}};canvas.onpointermove=e=>{const x=e.offsetX*devicePixelRatio,y=e.offsetY*devicePixelRatio;if(drag){cam.x+=x-drag.x;cam.y+=y-drag.y;drag={x,y,sx:drag.sx,sy:drag.sy};paint();return}const next=hit(e);if(next!==hover){hover=next;paint()}};canvas.onpointerup=e=>{const moved=drag&&Math.hypot(e.offsetX*devicePixelRatio-drag.sx,e.offsetY*devicePixelRatio-drag.sy)>5;drag=null;if(!moved)inspect(hit(e))};canvas.onwheel=e=>{e.preventDefault();const factor=e.deltaY<0?1.14:.88,ox=e.offsetX*devicePixelRatio,oy=e.offsetY*devicePixelRatio,wx=(ox-cam.x)/cam.k,wy=(oy-cam.y)/cam.k;cam.k=Math.max(.2,Math.min(8,cam.k*factor));cam.x=ox-wx*cam.k;cam.y=oy-wy*cam.k;paint()}
async function refresh(){const data=await api('/api/entries');entries=data.entries;document.querySelector('#status').textContent=data.verify.count+' sealed entries · head '+(data.verify.head||'empty').slice(0,12);resize()}
document.querySelector('#ask').onsubmit=async e=>{e.preventDefault();const q=new FormData(e.target).get('q');const data=await api('/api/recall?q='+encodeURIComponent(q)+'&budgetTokens=800');document.querySelector('#answer').innerHTML=data.excerpts.map(x=>'<div class=entry><small><span class=citation>[entry:'+x.id+']</span> score '+x.score+'</small>'+esc(x.text)+'</div>').join('')||'<p>No matching memory.</p>'}
document.querySelector('#steer').onsubmit=async e=>{e.preventDefault();const body=new FormData(e.target).get('body');await api('/api/steer',{method:'POST',body:JSON.stringify({body})});e.target.reset();setTimeout(refresh,300)}
window.onresize=resize;refresh().catch(error=>document.querySelector('#status').innerHTML='<span class=error>'+esc(error.message)+'</span>')
</script>`
}

function loginPage(){
 return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bliss Kit sign in</title><style>body{font-family:system-ui;background:#071117;color:#d8edf3;display:grid;place-items:center;min-height:100vh}form{background:#0c1820;border:1px solid #203842;border-radius:12px;padding:24px;display:grid;gap:12px;min-width:300px}input,button{padding:10px;border-radius:8px;border:1px solid #29424d}input{background:#081117;color:#d8edf3}button{background:#65e6ad;color:#062018;font-weight:700}</style><form method="post" action="/login"><h1>Bliss Kit</h1><input type="password" name="token" autocomplete="current-password" placeholder="Access token" required autofocus><button>Sign in</button></form>`
}

function send(res,status,body,type='application/json'){
 res.writeHead(status,{'content-type':type,'cache-control':'no-store'})
 res.end(typeof body==='string'?body:JSON.stringify(body))
}
function readBody(req){
 return new Promise((resolve,reject)=>{
  let text=''
  req.on('data',part=>{
   if(text.length+part.length>65536){
    reject(Error('body too large'))
    req.destroy()
    return
   }
   text+=part
  })
  req.on('end',()=>{
   try{
    if(!text)return resolve({})
    if((req.headers['content-type']||'').includes('application/x-www-form-urlencoded'))return resolve(Object.fromEntries(new URLSearchParams(text)))
    resolve(JSON.parse(text))
   }catch{reject(Error('invalid json'))}
  })
  req.on('error',reject)
 })
}
function secretEqual(left,right){
 if(typeof left!=='string'||typeof right!=='string')return false
 const a=Buffer.from(left),b=Buffer.from(right)
 return a.length===b.length&&timingSafeEqual(a,b)
}
function cookieToken(req){
 const cookies=req.headers.cookie||''
 for(const part of cookies.split(';')){
  const [name,...value]=part.trim().split('=')
  if(name==='bliss_kit_token')return decodeURIComponent(value.join('='))
 }
 return ''
}
function authMethod(req){
 if(!token)return 'open'
 if(secretEqual(req.headers.authorization?.slice(7),token)&&req.headers.authorization?.startsWith('Bearer '))return 'bearer'
 if(secretEqual(cookieToken(req),token))return 'cookie'
 return ''
}
function requestHostname(req){
 return (req.headers.host||'').split(':')[0].replace(/^[\[]|[\]]$/g,'').toLowerCase()
}
function hostAllowed(req){
 const hostname=requestHostname(req)
 const configured=(process.env.BLISS_KIT_ALLOWED_HOSTS||'').split(',').map(item=>item.trim().toLowerCase()).filter(Boolean)
 if(configured.length)return configured.includes(hostname)
 if(loopback)return ['127.0.0.1','localhost','::1'].includes(hostname)
 return true
}
function mutationAuthorized(req,method){
 if(['GET','HEAD','OPTIONS'].includes(req.method))return true
 return req.headers['x-bliss-kit-ui']==='same-origin'
}
function publicEntry(entry){
 return {id:entry.id,at:entry.at,provenance:entry.provenance,sourceRefs:entry.sourceRefs,parents:entry.parents,body:entry.body,hash:entry.hash,prev:entry.prev}
}

const loginAttempts=new Map()
function loginKey(req){
 return String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'unknown').split(',')[0].trim()
}
function loginThrottle(key,now=Date.now()){
 const record=loginAttempts.get(key)
 if(!record)return 0
 if(record.resetAt<=now){loginAttempts.delete(key);return 0}
 return record.failures>=5?record.resetAt-now:0
}
function recordLoginFailure(key,now=Date.now()){
 const record=loginAttempts.get(key)||{failures:0,resetAt:now+60000}
 record.failures+=1
 record.resetAt=now+60000
 loginAttempts.set(key,record)
}

setInterval(()=>{try{processMailbox({root:mailboxRoot,corpusDir})}catch(error){console.error('mailbox processing failed',error.message)}},5000).unref()

const requestHandler=async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost')
  if(!hostAllowed(req))return send(res,421,{error:'host is not allowed'})
  if(req.method==='GET'&&url.pathname==='/login')return send(res,200,loginPage(),'text/html; charset=utf-8')
  if(req.method==='POST'&&url.pathname==='/login'){
   const key=loginKey(req),waitMs=loginThrottle(key)
   if(waitMs)return send(res,429,{error:`too many login failures; retry in ${Math.ceil(waitMs/1000)} seconds`})
   const body=await readBody(req)
   if(!token||!secretEqual(body.token,token)){
    recordLoginFailure(key)
    return send(res,401,{error:'unauthorized'})
   }
   loginAttempts.delete(key)
   const secure=(tls||tlsTerminated)&&!allowCleartext?'; Secure':''
   res.writeHead(303,{location:'/','set-cookie':`bliss_kit_token=${encodeURIComponent(body.token)}; HttpOnly; SameSite=Strict; Path=/${secure}`,'cache-control':'no-store'})
   return res.end()
  }
  const method=authMethod(req)
  if(!method)return send(res,401,{error:'unauthorized'})
  if(!mutationAuthorized(req,method))return send(res,403,{error:'missing same-origin confirmation'})
  if(req.method==='GET'&&url.pathname==='/')return send(res,200,page(),'text/html; charset=utf-8')
  if(req.method==='GET'&&url.pathname==='/api/entries')return send(res,200,{entries:readEntries(corpusDir).map(publicEntry),verify:verifyCorpus(corpusDir)})
  if(req.method==='GET'&&url.pathname==='/api/recall')return send(res,200,packRecall(readEntries(corpusDir),url.searchParams.get('q')||'',Number(url.searchParams.get('budgetTokens'))||800))
  if(req.method==='POST'&&url.pathname==='/api/entries'){
   const body=await readBody(req)
   const entry=appendEntry(corpusDir,{body:body.body,provenance:body.provenance||'human',sourceRefs:body.sourceRefs||['api'],parents:body.parents||[],at:body.at})
   return send(res,201,{entry:publicEntry(entry)})
  }
  if(req.method==='POST'&&url.pathname==='/api/steer'){
   const body=await readBody(req)
   const file=writeDirective(body.body,{root:mailboxRoot})
   processMailbox({root:mailboxRoot,corpusDir})
   return send(res,202,{file})
  }
  send(res,404,{error:'not found'})
 }catch(error){
  send(res,400,{error:error.message})
 }
}
const server=tls?createHttpsServer({key:readFileSync(tlsKey),cert:readFileSync(tlsCert)},requestHandler):createHttpServer(requestHandler)
server.listen(port,host,()=>console.log(`bliss-kit cockpit listening on ${tls?'https':'http'}://${host}:${server.address().port}`))
