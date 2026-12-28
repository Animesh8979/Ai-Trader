import {history24} from './market.mjs'
const data=await history24(async url=>{
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!r.ok) throw Error('Coinbase returned HTTP '+r.status)
 return r.json()
})
console.table(data.rows.map(r=>({UTC:new Date(r.time).toISOString(),...Object.fromEntries(['open','high','low','close'].map(k=>[k,(r[k]/100).toFixed(2)]))})))
