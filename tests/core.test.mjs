import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,utimesSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,join} from 'node:path'
import test from 'node:test'
import {appendEntry,readEntries,verifyCorpus} from '../src/sealed.mjs'
import {packRecall} from '../src/recall.mjs'
import {processMailbox,writeDirective} from '../src/steering.mjs'

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'bliss-kit-'))
 return {dir,cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

test('sealed entries are hash chained and tamper evident',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const corpus=join(dir,'corpus')
 const first=appendEntry(corpus,{body:'operator fact',provenance:'human',sourceRefs:['test'],at:'2026-01-01T00:00:00Z'})
 const second=appendEntry(corpus,{body:'machine revision',provenance:'machine',parents:[first.id],sourceRefs:['test']})
 assert.equal(second.prev,first.hash)
 assert.deepEqual(verifyCorpus(corpus),{ok:true,count:2,head:second.hash})
 assert.deepEqual(readEntries(corpus).map(entry=>entry.body),['operator fact','machine revision'])
})

test('budgeted recall returns citations within budget',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const corpus=join(dir,'corpus')
 appendEntry(corpus,{body:'Budgeted recall uses diverse compact citations.',provenance:'machine',sourceRefs:['test:recall']})
 appendEntry(corpus,{body:'The steering mailbox seals operator directives.',provenance:'human',sourceRefs:['test:steering']})
 const result=packRecall(readEntries(corpus),'compact citations recall',90)
 assert.equal(result.citations.length,1)
 assert.ok(result.tokens<=90)
 assert.match(result.context,/compact citations/)
})

test('mailbox steering is archived and sealed into the corpus',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const mailbox=join(dir,'mailbox'),corpus=join(dir,'corpus')
 const file=writeDirective('Prioritize recall quality',{root:mailbox,at:new Date('2026-01-01T00:00:00Z')})
 assert.match(file,/inbox/)
 const processed=processMailbox({root:mailbox,corpusDir:corpus,handledAt:'2026-01-01T00:01:00Z'})
 assert.equal(processed.length,1)
 const entries=readEntries(corpus)
 assert.equal(entries.length,1)
 assert.match(entries[0].body,/Prioritize recall quality/)
 assert.equal(entries[0].provenance,'human')
 const archived=readdirSync(join(mailbox,'archive')).filter(name=>name.endsWith('.md'))
 assert.equal(archived.length,1)
 assert.match(readFileSync(join(mailbox,'archive',archived[0]),'utf8'),/handled: 2026-01-01T00:01:00Z — sealed into the corpus/)
 assert.equal(readdirSync(join(mailbox,'inbox')).filter(name=>name.endsWith('.md')).length,0)
})

test('append validation requires strict ISO date-times',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const corpus=join(dir,'corpus')
 assert.throws(()=>appendEntry(corpus,{body:'bad date',at:'January 1 2026'}),/ISO date-time/)
 assert.throws(()=>appendEntry(corpus,{body:'bad date',at:'2026-01-01'}),/ISO date-time/)
 const entry=appendEntry(corpus,{body:'good date',at:'2026-01-01T00:00:00.000Z'})
 assert.equal(entry.at,'2026-01-01T00:00:00.000Z')
})

test('mailbox recovery archives interrupted sealed claims without duplicating entries',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const mailbox=join(dir,'mailbox'),corpus=join(dir,'corpus')
 const file=writeDirective('Recover me after interruption',{root:mailbox,at:new Date('2026-01-01T00:00:00Z')})
 const name=basename(file)
 appendEntry(corpus,{body:'Operator steering directive: Recover me after interruption',provenance:'human',sourceRefs:[`mailbox:${name}`]})
 const claim=join(mailbox,'inbox',`.${name}.123.abcd.claim`)
 renameSync(file,claim)
 const old=new Date(Date.now()-120000)
 utimesSync(claim,old,old)
 const processed=processMailbox({root:mailbox,corpusDir:corpus,handledAt:'2026-01-01T00:02:00Z'})
 assert.equal(processed.length,0)
 assert.equal(readEntries(corpus).length,1)
 assert.equal(readdirSync(join(mailbox,'inbox')).filter(item=>item.endsWith('.claim')).length,0)
 const archived=readdirSync(join(mailbox,'archive')).filter(item=>item.endsWith('.md'))
 assert.equal(archived.length,1)
 assert.match(readFileSync(join(mailbox,'archive',archived[0]),'utf8'),/recovered after interrupted processing/)
})

test('mailbox recovery restores interrupted unsealed claims for retry',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const mailbox=join(dir,'mailbox'),corpus=join(dir,'corpus')
 const file=writeDirective('Retry me after interruption',{root:mailbox,at:new Date('2026-01-01T00:00:00Z')})
 const name=basename(file)
 const claim=join(mailbox,'inbox',`.${name}.123.abcd.claim`)
 renameSync(file,claim)
 const old=new Date(Date.now()-120000)
 utimesSync(claim,old,old)
 const processed=processMailbox({root:mailbox,corpusDir:corpus,handledAt:'2026-01-01T00:02:00Z'})
 assert.equal(processed.length,1)
 assert.equal(readEntries(corpus).length,1)
 assert.match(readEntries(corpus)[0].body,/Retry me after interruption/)
})
