import {rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {appendEntry,verifyCorpus} from '../src/sealed.mjs'

const dir=fileURLToPath(new URL('./corpus',import.meta.url))
rmSync(dir,{recursive:true,force:true})
const at=minutes=>new Date(Date.UTC(2026,0,1,12,minutes)).toISOString()
const entries=[
 ['Bliss Kit is a local-first memory substrate: facts are appended, never rewritten.', 'human', ['sample:manifesto']],
 ['The cockpit renders provenance clusters so operators can see which memories came from people, machines, or mixed revision.', 'machine', ['sample:cockpit']],
 ['Recall is budget-aware: a query returns ranked excerpts with citations instead of an unbounded transcript.', 'machine', ['sample:recall']],
 ['A steering directive is first written to the mailbox, then sealed into the corpus with its mailbox source reference.', 'human', ['sample:steering']],
 ['Revisions are new entries that cite their parents; the original bytes remain verifiable.', 'mixed', ['sample:versioning']],
 ['The MCP server exposes remember, search, read, cite, and list_recent tools for compatible assistants.', 'machine', ['sample:mcp']],
 ['The corpus is not a chat log. It is a compact evidence memory designed for durable citations.', 'human', ['sample:manifesto']],
 ['Budgeted recall prefers diverse sources and clips excerpts rather than silently exceeding the token budget.', 'machine', ['sample:recall']],
 ['A local cockpit should work offline after installation; external model providers are optional integrations, not a requirement.', 'human', ['sample:install']],
 ['Hash-chain verification detects alteration, deletion, reordering, duplicate identifiers, and unknown parents.', 'machine', ['sample:verification']],
 ['Small operating loops beat large unverified automation: append, verify, recall, inspect, then steer.', 'mixed', ['sample:operating-loop']],
 ['This sample corpus contains only synthetic public-safe text and can be deleted or regenerated.', 'machine', ['sample:safety']]
]
let parent=null
for(const [index,[body,provenance,sourceRefs]] of entries.entries()){
 parent=appendEntry(dir,{body,provenance,sourceRefs,at:at(index*3),parents:index===4&&parent?[parent.id]:[]})
}
console.log(JSON.stringify(verifyCorpus(dir)))
