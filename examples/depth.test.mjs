import test from 'node:test'
import assert from 'node:assert/strict'
import {parseBook,sweep,fill,account,previewBuy} from './market.mjs'
const now=Date.UTC(2026,11,31,12)
const raw={time:new Date(now).toISOString(),asks:[['100.00','0.10',3],['101','1',6]],bids:[['99.99','0.02',2],['99.95','5',10]]}
const q=parseBook(raw,now)
test('volume is aggregated once, quote reuse consumes the first level, and cents reconcile',()=>{
 const a=fill(account(),q,'buy',1000,now)
 assert.equal(a.units,10000000)
 const b=fill(a,q,'buy',1010,now)
 assert.equal(b.units,20000000)
 assert.equal(b.journal[0].price,10100)
 const sold=fill(b,q,'close',0,now)
 assert.equal(sold.journal[0].legs.length,2)
 assert.equal(sold.cash-1000000,sold.realized)
 const once=fill(account(),q,'buy',2010,now)
 assert.equal(once.journal[0].price,10050)
 assert.equal(once.journal[0].impactBps,50)
 assert.equal(once.journal[0].fee,3)
 assert.equal(once.journal[0].gross,2010)
 assert.equal(previewBuy(account(),q,2010,now).instantCost,1000000-fill(once,q,'close',0,now).cash)
 assert.equal(q.asks[0][1],10000000)
})
test('thin, stale, malformed or crossed books never fill',()=>{
 assert.throws(()=>sweep(q.asks,true,20000),/Insufficient/)
 assert.throws(()=>sweep(q.bids,false,505000000),/Insufficient/)
 for(const patch of [{asks:[]},{asks:[['98','1']]},{bids:q.asks},{asks:[...raw.asks].reverse()},{auction_mode:true}]){
  assert.throws(()=>parseBook({...raw,...patch},now))
 }
 assert.throws(()=>parseBook(raw,now+30001))
})
test('a paper position never changes source, rolls time backward or resets the impact baseline',()=>{
 const long=fill(account(10),q,'buy',1000,now)
 const {bid,ask,time}=q
 assert.throws(()=>fill(long,{bid,ask,time},'close',0,now),/source/)
 assert.throws(()=>fill(long,{...q,time:time-1},'buy',1010,now),/Older/)
 assert.throws(()=>fill(long,q,'buy',1010,now),/impact limit/)
 assert.equal(fill(long,q,'close',0,now).units,0)
 assert.equal(fill(account(50),q,'buy',2010,now).journal[0].impactLimitBps,50)
 assert.throws(()=>fill(account(49),q,'buy',2010,now),/impact limit/)
 assert.throws(()=>sweep([[10000,9999999],[10001,50000]],true,1001,0,10000,0),/impact limit/)
 assert.equal(long.journal.length,1)
})
