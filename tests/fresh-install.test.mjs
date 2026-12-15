import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {verifyFreshInstall} from '../tools/verify-fresh-install.mjs'

test('clean-workspace install evidence passes inside the fifteen-minute budget',{skip:process.env.BLISS_KIT_FRESH_INSTALL_NESTED==='1'},t=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-kit-fresh-evidence-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const out=join(dir,'evidence.json')
 const evidence=verifyFreshInstall({out})
 assert.equal(evidence.pass,true)
 assert.equal(evidence.checks.installPassed,true)
 assert.equal(evidence.checks.testsPassed,true)
 assert.equal(evidence.checks.corpusVerificationPassed,true)
 assert.equal(evidence.checks.underFifteenMinutes,true)
 assert.equal(evidence.checks.noForbiddenWwvOrMindcorpusAssets,true)
 assert.equal(evidence.checks.noSecretMaterialPatterns,true)
 assert.equal(JSON.parse(readFileSync(out,'utf8')).schema,'bliss-kit.m5-2-fresh-install/v1')
})
