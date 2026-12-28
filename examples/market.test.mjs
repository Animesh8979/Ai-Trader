import assert from 'node:assert/strict'
import {account, validQuote, market, fill, previewBuy, proceeds, history24} from './market.mjs'
const now=Date.UTC(2026,11,28,16,15), hour=Math.floor(now/3600000)*3600
const candles=Array.from({length:26},(_,i)=>[hour-(25-i)*3600,99990,100030,100005,100010,1.05])
const data=await history24(async()=>[...candles].reverse(),now)
assert.equal(data.rows.length,24)
assert.equal(data.rows[0].time,(hour-24*3600)*1000)
assert.equal(data.rows.at(-1).time,(hour-3600)*1000)
assert.equal(data.rows.at(-1).close,10001000)
for(const bad of [[],{},[...candles,candles[1]],candles.slice(2),candles.map((p,i)=>i===10?[p[0],100021,100030,100000,100021]:p)]){
 await assert.rejects(()=>history24(async()=>bad,now))
}
const q={bid:9999000,ask:10000000,time:now}
const book=account()
for(const invalid of [null,{...q,ask:0},{...q,bid:q.ask+1},{...q,time:now-30001},{...q,time:now+3001},{...q,bid:101}])
 assert.throws(()=>validQuote(invalid,now))
await assert.rejects(()=>market(async()=>({time:new Date().toISOString(),bid:[1000],ask:'1000'})))
for(const size of [0,999,500001,1001.1,1e20,NaN])assert.throws(()=>previewBuy(book,q,size,now))
assert.throws(()=>fill(book,q,'close',0,now))
assert.throws(()=>fill({...book,realized:-300000},q,'buy',1000,now))
let active=book
for(const cents of [1000,13057,99999,500000]){
 const proposal=previewBuy(active,q,cents,now)
 const next=fill(active,q,'buy',cents,now)
 assert.equal(proposal.debit,active.cash-next.cash)
 assert.equal(proposal.fee,next.journal[0].fee)
 assert.equal(proposal.units,next.units-active.units)
 const flat=fill(next,q,'close',0,now)
 assert.equal(flat.cash,active.cash+proceeds(active.units,q.bid)-proposal.instantCost)
 assert.equal(flat.realized,flat.cash-1000000)
 assert.equal(flat.basis,0)
 active=next
}
assert.equal(book.journal.length,0)
assert.throws(()=>fill(active,q,'buy',500000,now))
const full={...active,journal:Array(499).fill(active.journal[0])}
assert.throws(()=>fill(full,q,'buy',1000,now))
assert.equal(fill(full,q,'close',0,now).journal.length,500)
assert.equal(fill({...full,realized:-400000},q,'close',0,now).units,0)
assert.throws(()=>proceeds(1e11,1e9))
console.log('PASS · history gaps and ordering, quote validation, fees and preview, loss stop and final exit')
