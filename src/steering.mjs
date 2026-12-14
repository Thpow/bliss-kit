import {existsSync,mkdirSync,readdirSync,readFileSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {appendEntry,readEntries} from './sealed.mjs'

export function mailboxPaths(root='runtime/mailbox'){
 return {root,inbox:join(root,'inbox'),archive:join(root,'archive')}
}

export function ensureMailbox(root='runtime/mailbox'){
 const paths=mailboxPaths(root)
 mkdirSync(paths.inbox,{recursive:true})
 mkdirSync(paths.archive,{recursive:true})
 return paths
}

export function writeDirective(body,{root='runtime/mailbox',at=new Date()}={}){
 if(typeof body!=='string'||!body.trim())throw Error('directive body must be non-empty')
 const paths=ensureMailbox(root)
 const stamp=at.toISOString().replace(/[:.]/g,'-')
 const file=join(paths.inbox,`${stamp}-${Math.random().toString(16).slice(2,8)}.md`)
 writeFileSync(file,body.trim()+'\n',{flag:'wx'})
 return file
}

function archiveBody(paths,name,body,handledAt,note='sealed into the corpus'){
 let target=join(paths.archive,name)
 if(existsSync(target))target=join(paths.archive,`${name.slice(0,-3)}-${process.pid}-${Date.now()}.md`)
 const temporary=join(paths.archive,`.${name}.${process.pid}.${Math.random().toString(16).slice(2,8)}.tmp`)
 writeFileSync(temporary,`${body}\n\n---\nhandled: ${handledAt} — ${note}\n`,{flag:'wx'})
 renameSync(temporary,target)
}

function recoverOrphanedClaims(paths,corpusDir,handledAt){
 for(const file of readdirSync(paths.inbox).filter(name=>name.endsWith('.claim')).sort()){
  const match=file.match(/^\.(.+\.md)\.\d+\.[0-9a-f]+\.claim$/)
  if(!match)continue
  const claim=join(paths.inbox,file)
  if(Date.now()-statSync(claim).mtimeMs<60000)continue
  const [name]=match.slice(1)
  const source=join(paths.inbox,name)
  const body=readFileSync(claim,'utf8').trim()
  const alreadySealed=readEntries(corpusDir).some(entry=>entry.sourceRefs?.includes(`mailbox:${name}`))
  if(alreadySealed){
   archiveBody(paths,name,body,handledAt,'recovered after interrupted processing')
   rmSync(claim,{force:true})
  }else if(!existsSync(source)){
   renameSync(claim,source)
  }
 }
}

export function processMailbox({root='runtime/mailbox',corpusDir='runtime/corpus',handledAt=new Date().toISOString()}={}){
 const paths=ensureMailbox(root)
 const processed=[]
 recoverOrphanedClaims(paths,corpusDir,handledAt)
 for(const name of readdirSync(paths.inbox).filter(name=>name.endsWith('.md')).sort()){
  const source=join(paths.inbox,name)
  const claim=join(paths.inbox,`.${name}.${process.pid}.${Math.random().toString(16).slice(2,8)}.claim`)
  try{
   renameSync(source,claim)
  }catch(error){
   if(error.code==='ENOENT')continue
   throw error
  }
  let sealed=false
  try{
   const body=readFileSync(claim,'utf8').trim()
   if(body){
    const entry=appendEntry(corpusDir,{body:`Operator steering directive: ${body}`,provenance:'human',sourceRefs:[`mailbox:${name}`]})
    sealed=true
    processed.push({name,entryId:entry.id})
   }
   archiveBody(paths,name,body,handledAt)
   rmSync(claim,{force:true})
  }catch(error){
   if(!sealed&&existsSync(claim)&&!existsSync(source)){
    try{renameSync(claim,source)}catch{}
   }
   throw error
  }
 }
 return processed
}
