#!/usr/bin/env node
import {verifyCorpus} from './sealed.mjs'

const arg=process.argv.find(item=>item.startsWith('--corpus='))
const corpusDir=arg?arg.slice('--corpus='.length):'sample/corpus'
const result=verifyCorpus(corpusDir)
console.log(JSON.stringify(result))
if(!result.ok)process.exitCode=1
