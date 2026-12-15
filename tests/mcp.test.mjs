import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import test from 'node:test'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

const root=fileURLToPath(new URL('..',import.meta.url))
function resultJson(result){
 assert.ok(result.content?.[0]?.text,JSON.stringify(result))
 return JSON.parse(result.content[0].text)
}

test('MCP remember/search/read/cite/list_recent round trip',async t=>{
 const corpus=mkdtempSync(join(tmpdir(),'bliss-kit-mcp-'))
 t.after(()=>rmSync(corpus,{recursive:true,force:true}))
 const transport=new StdioClientTransport({command:process.execPath,args:['src/mcp-server.mjs',`--corpus=${corpus}`,'--writable'],cwd:root,stderr:'pipe'})
 const client=new Client({name:'test-client',version:'1.0.0'})
 await client.connect(transport)
 t.after(()=>client.close())
 const tools=await client.listTools()
 assert.deepEqual(tools.tools.map(tool=>tool.name).sort(),['cite','list_recent','read','remember','search'])
 const written=resultJson(await client.callTool({name:'remember',arguments:{body:'MCP memory round trip works.',provenance:'machine',sourceRefs:['test:mcp']}}))
 const found=resultJson(await client.callTool({name:'search',arguments:{query:'round trip works',budgetTokens:200}}))
 assert.ok(found.citations.includes(written.id))
 const read=resultJson(await client.callTool({name:'read',arguments:{id:written.id}}))
 assert.equal(read.body,'MCP memory round trip works.')
 const cited=resultJson(await client.callTool({name:'cite',arguments:{ids:[written.id]}}))
 assert.equal(cited.citations[0].resolved,true)
 const recent=resultJson(await client.callTool({name:'list_recent',arguments:{limit:1}}))
 assert.equal(recent.entries[0].id,written.id)
 await client.close()
})
