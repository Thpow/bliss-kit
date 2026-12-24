import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {appendEntry,readEntries} from '../src/sealed.mjs'
import {dailyMerkle,exportProof,exportProofForEntry,merkleProof,merkleRoot,verifyExportedProof,verifyMerkleProof} from '../src/proof.mjs'
import {markdownFiles,parseAttrs,renderGenerated,updateLivingNoteFile,updateLivingNoteText,verifyLivingNote} from '../src/living.mjs'

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'bliss-kit-pl-'))
 return {dir,cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

test('merkle proofs verify across single, even, and odd leaf counts and reject tampering',()=>{
 assert.equal(merkleRoot([]),null)
 for(const count of [1,2,3,5,6]){
  const leaves=Array.from({length:count},(_,i)=>String(i).padStart(64,'0'))
  const root=merkleRoot(leaves)
  for(let i=0;i<count;i++){
   const proof=merkleProof(leaves,i)
   assert.equal(proof.root,root)
   assert.equal(verifyMerkleProof(leaves[i],proof.path,root),true)
   assert.equal(verifyMerkleProof('f'.repeat(64),proof.path,root),false)
  }
 }
})

test('exported proofs verify end-to-end and detect entry, merkle, or chain tampering',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const corpus=join(dir,'corpus')
 const e1=appendEntry(corpus,{body:'first day one',provenance:'human',sourceRefs:['a'],at:'2026-01-01T01:00:00Z'})
 const e2=appendEntry(corpus,{body:'second day one',provenance:'machine',sourceRefs:['b'],at:'2026-01-01T02:00:00Z'})
 const e3=appendEntry(corpus,{body:'third day two',provenance:'mixed',sourceRefs:['c'],at:'2026-01-02T03:00:00Z'})
 const entries=readEntries(corpus)
 const days=dailyMerkle(entries)
 assert.equal(days.length,2)
 assert.equal(days[0].count,2)
 assert.equal(days[1].count,1)

 const exported=exportProofForEntry(corpus,e1.id.slice(0,12))
 assert.deepEqual(verifyExportedProof(exported),{ok:true,entryId:e1.id,merkleRoot:days[0].root,head:e3.hash})

 const tamperedBody=structuredClone(exported)
 tamperedBody.entry.body='tampered'
 assert.equal(verifyExportedProof(tamperedBody).ok,false)

 const tamperedRoot=structuredClone(exported)
 tamperedRoot.day.merkleRoot='0'.repeat(64)
 assert.equal(verifyExportedProof(tamperedRoot).ok,false)

 const tamperedSuffix=structuredClone(exported)
 tamperedSuffix.chain.suffix[0].body='mutated suffix'
 assert.equal(verifyExportedProof(tamperedSuffix).ok,false)

 const tamperedHead=structuredClone(exported)
 tamperedHead.chain.head=e2.hash
 assert.equal(verifyExportedProof(tamperedHead).ok,false)

 assert.throws(()=>exportProof(entries,'nonexistent'),/entry not found/)
})

test('living note rendering, file update, and citation verification work end-to-end',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const corpus=join(dir,'corpus')
 const e1=appendEntry(corpus,{body:'Human directive about recall quality.',provenance:'human',sourceRefs:['doc:a'],at:'2026-01-01T00:00:00Z'})
 const e2=appendEntry(corpus,{body:'Machine observation on latency.',provenance:'machine',sourceRefs:['doc:b'],at:'2026-01-02T00:00:00Z'})
 const entries=readEntries(corpus)

 assert.deepEqual(parseAttrs(' provenance="human" limit="5" '),{provenance:'human',limit:'5'})
 const rendered=renderGenerated(entries,{provenance:'human',query:'recall',limit:'5'})
 assert.match(rendered,new RegExp(`\\[entry:${e1.id}\\]`))
 assert.doesNotMatch(rendered,new RegExp(e2.id))

 const notePath=join(dir,'note.md')
 writeFileSync(notePath,'# Notes\n<!-- bliss:generated provenance="human" -->\nstale\n<!-- /bliss:generated -->\n')
 const firstUpdate=updateLivingNoteFile(notePath,entries)
 assert.equal(firstUpdate.changed,true)
 assert.equal(verifyLivingNote(readFileSync(notePath,'utf8'),entries).ok,true)

 const secondUpdate=updateLivingNoteFile(notePath,entries)
 assert.equal(secondUpdate.changed,false)

 const badCitation=updateLivingNoteText('# Bad\n<!-- bliss:generated -->\n<!-- /bliss:generated -->',entries)
  .replace(e1.id,'0'.repeat(64))
 const badResult=verifyLivingNote(badCitation,entries)
 assert.equal(badResult.ok,false)
 assert.ok(badResult.errors.some(err=>err.includes('unresolved citation')))

 assert.deepEqual(markdownFiles(dir),[notePath])
})
