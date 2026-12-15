#!/usr/bin/env node
import {cpSync,existsSync,mkdirSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join,relative,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('..',import.meta.url))
const npm='npm'

function npmStep(args){
 if(process.platform!=='win32')return [npm,args]
 // Windows npm is a .cmd batch shim. Invoke it through cmd.exe rather than
 // Node's shell:true argument concatenation; these harness arguments are fixed
 // and contain no spaces, so the joined command is deterministic.
 return [process.env.ComSpec||'cmd.exe',['/d','/s','/c',`npm ${args.join(' ')}`]]
}
const excluded=new Set(['.git','node_modules','runtime','.DS_Store'])
const forbiddenAssetPattern=/(^|[\\/])(wwv|mindcorpus|private-vault)([\\/]|$)/i
const secretPattern=/(BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY|xoxb-[A-Za-z0-9-]{20,}|xapp-[A-Za-z0-9-]{20,})/

function copyFreshTree(destination){
 cpSync(root,destination,{recursive:true,filter(source){
  const parts=relative(root,source).split(/[\\/]/)
  return !parts.some(part=>excluded.has(part))
 }})
}

function run(command,args,cwd){
 const started=performance.now()
 const result=spawnSync(command,args,{cwd,encoding:'utf8',shell:false,timeout:10*60*1000,env:{...process.env,BLISS_KIT_FRESH_INSTALL_NESTED:'1'}})
 const output=`${result.stdout||''}${result.stderr||''}${result.error?String(result.error):''}`
 return {command:[command,...args].join(' '),status:result.status,elapsedMs:Math.round(performance.now()-started),output:output.slice(-1200)}
}

function walk(dir,files=[]){
 for(const name of readdirSync(dir)){
  if(excluded.has(name))continue
  const path=join(dir,name)
  const stat=statSync(path)
  if(stat.isDirectory())walk(path,files)
  else files.push(path)
 }
 return files
}

function boundaryScan(dir){
 const files=walk(dir)
 const textFiles=files.filter(file=>statSync(file).size<512*1024)
 const forbiddenAssets=files.filter(file=>forbiddenAssetPattern.test(relative(dir,file))).map(file=>relative(dir,file))
 const secretHits=[]
 for(const file of textFiles){
  const text=readFileSync(file,'utf8')
  if(secretPattern.test(text))secretHits.push(relative(dir,file))
 }
 return {files:files.length,forbiddenAssets,secretHits}
}

export function verifyFreshInstall({out=join(root,'runtime','m5-2-fresh-install-evidence.json'),keep=false}={}){
 const started=performance.now()
 const work=join(tmpdir(),`bliss-kit-fresh-${process.pid}-${Date.now()}`)
 rmSync(work,{recursive:true,force:true})
 mkdirSync(work,{recursive:true})
 const steps=[]
 try{
  copyFreshTree(work)
  for(const [command,args] of [
   npmStep(['ci','--ignore-scripts']),
   npmStep(['test']),
   [process.execPath,['src/verify-cli.mjs','--corpus=sample/corpus']]
  ])steps.push(run(command,args,work))
  const boundary=boundaryScan(work)
  const elapsedMs=Math.round(performance.now()-started)
  const checks={
   copiedCleanWorkspace:existsSync(join(work,'package.json'))&&!existsSync(join(work,'.git')),
   installPassed:steps[0]?.status===0,
   testsPassed:steps[1]?.status===0,
   corpusVerificationPassed:steps[2]?.status===0,
   underFifteenMinutes:elapsedMs<15*60*1000,
   noForbiddenWwvOrMindcorpusAssets:boundary.forbiddenAssets.length===0,
   noSecretMaterialPatterns:boundary.secretHits.length===0,
  }
  const evidence={
   schema:'bliss-kit.m5-2-fresh-install/v1',
   generatedAt:new Date().toISOString(),
   pass:Object.values(checks).every(Boolean),
   elapsedMs,
   budgetMs:15*60*1000,
   checks,
   boundary,
   steps:steps.map(({output,...step})=>step),
   limitations:['This is a clean-workspace machine-local proof, not a different physical fresh machine; final acceptance still requires following the README on a separate fresh machine.']
  }
  mkdirSync(dirname(resolve(out)),{recursive:true})
  writeFileSync(resolve(out),`${JSON.stringify(evidence,null,2)}\n`)
  return evidence
 }finally{
  if(!keep)rmSync(work,{recursive:true,force:true})
 }
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const outIndex=process.argv.indexOf('--out')
 const evidence=verifyFreshInstall({out:outIndex>=0?process.argv[outIndex+1]:undefined})
 console.log(`${evidence.pass?'PASS':'FAIL'}: fresh-install evidence in ${Math.round(evidence.elapsedMs/1000)}s`)
 process.exitCode=evidence.pass?0:1
}
