import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import http from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import test from 'node:test'

const root=fileURLToPath(new URL('..',import.meta.url))
function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
async function serverPort(child){
 let output=''
 child.stdout.on('data',chunk=>{output+=chunk})
 for(let index=0;index<40;index++){
  const match=output.match(/127\.0\.0\.1:(\d+)/)
  if(match)return Number(match[1])
  await wait(100)
 }
 return 0
}

test('cockpit serves sample-safe corpus APIs and seals steering directives',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-kit-server-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const corpus=join(dir,'corpus'),mailbox=join(dir,'mailbox')
 const child=spawn(process.execPath,['src/server.mjs',`--corpus=${corpus}`,`--mailbox=${mailbox}`,'--port=0'],{cwd:root,stdio:['ignore','pipe','pipe']})
 t.after(()=>child.kill('SIGTERM'))
 const port=await serverPort(child)
 assert.ok(port,'server did not become ready')
 const base=`http://127.0.0.1:${port}`
 const home=await fetch(`${base}/`)
 assert.match(await home.text(),/Memory constellation/)

 assert.equal((await fetch(`${base}/api/steer`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({body:'missing header'})})).status,403)
 assert.equal(await new Promise(resolve=>{const req=http.get(`${base}/api/entries`,{headers:{host:'evil.example'}},res=>resolve(res.statusCode));req.on('error',()=>resolve(0))}),421)
 const steer=await fetch(`${base}/api/steer`,{method:'POST',headers:{'content-type':'application/json','x-bliss-kit-ui':'same-origin'},body:JSON.stringify({body:'Test steering directive'})})
 assert.equal(steer.status,202)
 const entries=await (await fetch(`${base}/api/entries`)).json()
 assert.equal(entries.verify.count,1)
 assert.match(entries.entries[0].body,/Test steering directive/)
 const recall=await (await fetch(`${base}/api/recall?q=${encodeURIComponent('steering directive')}&budgetTokens=200`)).json()
 assert.equal(recall.citations.length,1)
 child.kill('SIGTERM')
})

test('token-protected cockpit supports browser login and CSRF-checked cookie mutations',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-kit-token-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const corpus=join(dir,'corpus'),mailbox=join(dir,'mailbox')
 const child=spawn(process.execPath,['src/server.mjs',`--corpus=${corpus}`,`--mailbox=${mailbox}`,'--port=0'],{cwd:root,env:{...process.env,BLISS_KIT_TOKEN:'test-token'},stdio:['ignore','pipe','pipe']})
 t.after(()=>child.kill('SIGTERM'))
 const port=await serverPort(child)
 assert.ok(port,'token server did not become ready')
 const base=`http://127.0.0.1:${port}`
 assert.equal((await fetch(`${base}/`)).status,401)
 assert.equal((await fetch(`${base}/`,{headers:{authorization:'Bearer wrong'}})).status,401)
 assert.equal((await fetch(`${base}/`,{headers:{authorization:'Bearer test-token'}})).status,200)

 for(let index=0;index<5;index++)assert.equal((await fetch(`${base}/login`,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','x-forwarded-for':'203.0.113.10'},body:'token=wrong',redirect:'manual'})).status,401)
 assert.equal((await fetch(`${base}/login`,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','x-forwarded-for':'203.0.113.10'},body:'token=test-token',redirect:'manual'})).status,429)
 const login=await fetch(`${base}/login`,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'token=test-token',redirect:'manual'})
 assert.equal(login.status,303)
 const cookie=login.headers.get('set-cookie').split(';')[0]
 assert.equal((await fetch(`${base}/`,{headers:{cookie}})).status,200)
 assert.equal((await fetch(`${base}/api/steer`,{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({body:'csrf check'})})).status,403)
 assert.equal((await fetch(`${base}/api/steer`,{method:'POST',headers:{cookie,'content-type':'application/json','x-bliss-kit-ui':'same-origin'},body:JSON.stringify({body:'csrf check'})})).status,202)
 child.kill('SIGTERM')
})
