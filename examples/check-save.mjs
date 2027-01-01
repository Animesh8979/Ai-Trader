// Offline consistency check. No network access and no personal data printed.
import {readFileSync,statSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import checkpoint from './checkpoint.mjs'
const count=(n,label)=>n.toLocaleString('en-US')+' '+label+(n===1?'':'s')
try{
 const file=process.argv[2]
 if(!file||!statSync(file).isFile()||statSync(file).size>263168)throw Error()
 const record=JSON.parse(readFileSync(file,'utf8'))
 if(record.format!=='ProjectSave/1'||record.project!=='risk'||!Number.isSafeInteger(record.updated))throw Error()
 const data=checkpoint(record.data)
 if(!isDeepStrictEqual(record.data,data))throw Error()
 console.log('Consistent Ai-Trader save · '+(count(data.journal.length,'simulated fill')+', '+count(data.units,'satoshi')+' held, USD '+(data.cash/100).toFixed(2)+' cash'))
}catch{
 console.error('Expected a consistent risk export. Use node examples/check-save.mjs risk-save.json')
 process.exitCode=1
}
