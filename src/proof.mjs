import {createHash} from 'node:crypto'
import {hashEntry,readEntries} from './sealed.mjs'

export function sha256Hex(text){
 return createHash('sha256').update(text).digest('hex')
}

export function dayKey(at){
 return new Date(at).toISOString().slice(0,10)
}

function parentHash(left,right){
 return sha256Hex(`${left}${right}`)
}

export function merkleRoot(ids){
 if(!ids.length)return null
 let level=[...ids]
 while(level.length>1){
  const next=[]
  for(let index=0;index<level.length;index+=2){
   const left=level[index]
   const right=level[index+1]||left
   next.push(parentHash(left,right))
  }
  level=next
 }
 return level[0]
}

export function merkleProof(ids,leafIndex){
 if(leafIndex<0||leafIndex>=ids.length)throw Error('leaf index outside tree')
 const path=[]
 let index=leafIndex
 let level=[...ids]
 while(level.length>1){
  const siblingIndex=index%2?index-1:index+1
  if(siblingIndex<level.length)path.push({hash:level[siblingIndex],side:index%2?'left':'right'})
  else path.push({hash:level[index],side:'right'})
  const next=[]
  for(let cursor=0;cursor<level.length;cursor+=2)next.push(parentHash(level[cursor],level[cursor+1]||level[cursor]))
  index=Math.floor(index/2)
  level=next
 }
 return {root:level[0],path}
}

export function dailyMerkle(entries){
 const days=new Map()
 entries.forEach((entry,index)=>{
  const day=dayKey(entry.at)
  if(!days.has(day))days.set(day,[])
  days.get(day).push({id:entry.id,index})
 })
 return [...days.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([day,items])=>({
  day,
  count:items.length,
  root:merkleRoot(items.map(item=>item.id)),
  first:items[0].id,
  last:items.at(-1).id,
  indices:items.map(item=>item.index)
 }))
}

export function exportProof(entries,entryId){
 const matches=entries.map((entry,index)=>({entry,index})).filter(({entry})=>entry.id===entryId||entry.id.startsWith(entryId))
 if(!matches.length)throw Error(`entry not found: ${entryId}`)
 if(matches.length>1)throw Error(`ambiguous entry prefix: ${entryId}`)
 const {entry,index}=matches[0]
 const day=dayKey(entry.at)
 const dayEntries=entries.map((item,entryIndex)=>({item,entryIndex})).filter(({item})=>dayKey(item.at)===day)
 const ids=dayEntries.map(({item})=>item.id)
 const leafIndex=dayEntries.findIndex(({entryIndex})=>entryIndex===index)
 const merkle=merkleProof(ids,leafIndex)
 return {
  format:'bliss-corpus-proof/v1',
  generatedAt:new Date().toISOString(),
  entry,
  entryIndex:index,
  day:{
   date:day,
   leafIndex,
   count:ids.length,
   merkleRoot:merkle.root,
   path:merkle.path
  },
  chain:{
   suffix:entries.slice(index+1),
   head:entries.at(-1)?.hash||null
  }
 }
}

export function exportProofForEntry(corpusDir,entryId){
 return exportProof(readEntries(corpusDir),entryId)
}

export function verifyMerkleProof(leafHash,path,expectedRoot){
 if(typeof leafHash!=='string'||typeof expectedRoot!=='string'||!Array.isArray(path))return false
 let current=leafHash
 for(const step of path){
  if(!step||typeof step.hash!=='string')return false
  if(step.side==='left')current=parentHash(step.hash,current)
  else if(step.side==='right')current=parentHash(current,step.hash)
  else return false
 }
 return current===expectedRoot
}

export function verifyExportedProof(proof){
 if(!proof||typeof proof!=='object')return {ok:false,error:'proof must be an object'}
 if(proof.format!=='bliss-corpus-proof/v1')return {ok:false,error:`unsupported proof format: ${proof.format}`}
 const entry=proof.entry
 if(!entry||typeof entry!=='object')return {ok:false,error:'missing proof entry'}
 const {id,hash,...signed}=entry
 const computed=hashEntry(signed)
 if(computed!==hash||id!==hash)return {ok:false,error:'entry hash mismatch'}
 if(!proof.day||!verifyMerkleProof(id,proof.day.path,proof.day.merkleRoot)){
  return {ok:false,error:'merkle proof mismatch'}
 }
 if(!proof.chain||!Array.isArray(proof.chain.suffix))return {ok:false,error:'missing chain suffix'}
 let prev=hash
 for(const [index,next] of proof.chain.suffix.entries()){
  if(!next||typeof next!=='object')return {ok:false,error:`chain suffix[${index}] must be an object`}
  if(next.prev!==prev)return {ok:false,error:`chain suffix[${index}] link mismatch`}
  const {id:nextId,hash:nextHash,...nextSigned}=next
  const nextComputed=hashEntry(nextSigned)
  if(nextComputed!==nextHash||nextId!==nextHash)return {ok:false,error:`chain suffix[${index}] hash mismatch`}
  prev=nextHash
 }
 if(proof.chain.head!==prev)return {ok:false,error:'chain head mismatch'}
 return {ok:true,entryId:id,merkleRoot:proof.day.merkleRoot,head:prev}
}
