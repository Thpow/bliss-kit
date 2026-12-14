import {existsSync,mkdirSync,readdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {appendEntry} from './sealed.mjs'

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

export function processMailbox({root='runtime/mailbox',corpusDir='runtime/corpus',handledAt=new Date().toISOString()}={}){
 const paths=ensureMailbox(root)
 const processed=[]
 for(const name of readdirSync(paths.inbox).filter(name=>name.endsWith('.md')).sort()){
  const source=join(paths.inbox,name)
  const body=readFileSync(source,'utf8').trim()
  if(body){
   const entry=appendEntry(corpusDir,{body:`Operator steering directive: ${body}`,provenance:'human',sourceRefs:[`mailbox:${name}`]})
   processed.push({name,entryId:entry.id})
  }
  const target=join(paths.archive,name)
  writeFileSync(target,`${body}\n\n---\nhandled: ${handledAt} — sealed into the corpus\n`)
  renameSync(target,target)
  renameSync(source,target)
 }
 return processed
}
