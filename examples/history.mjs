import {history24} from './market.mjs'
import {drawdownPath} from './drawdown.mjs'
const data=await history24(async url=>{
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
 if(!r.ok) throw Error('Coinbase returned HTTP '+r.status)
 return r.json()
})
console.table(data.rows.map(r=>({UTC:new Date(r.time).toISOString(),...Object.fromEntries(['open','high','low','close'].map(k=>[k,(r[k]/100).toFixed(2)]))})))
const path=drawdownPath(data.rows)
console.table(path.map(p=>({through:new Date(p.asOf).toISOString(),returnBps:p.returnBps,
  drawdownBps:p.drawdownBps,worstBps:p.worstBps,hoursBelow:p.hoursBelow})))
const last=path.at(-1)
console.log('Deepest drawdown in the observed window',JSON.stringify(last))
