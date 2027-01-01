import test from 'node:test'
import assert from 'node:assert/strict'
import {account,fill,previewBuy,shockTest} from './market.mjs'
const quote={ask:10000000,bid:9999999,time:100000}
const original=fill(account(),quote,'buy',12345,quote.time)
test('hold and buy use the same exit, include both fees, and never post a trade',()=>{
 const ref=structuredClone(original)
 const rows=shockTest(original,quote,20000,5,quote.time)
 assert.equal(rows[1].increment,-previewBuy(original,quote,20000,quote.time).instantCost)
 for(const r of rows){
   const sell={...quote,bid:r.bid,ask:r.bid}
   const liquidate=b=>fill(b,sell,'close',0,quote.time).cash
   assert.equal(r.hold,liquidate(original))
   assert.equal(r.buy,liquidate(fill(original,quote,'buy',20000,quote.time)))
   assert.equal(r.increment,r.buyChange-r.holdChange)
 }
 assert.ok(rows[0].increment < rows[1].increment && rows[2].increment > 0)
 assert.deepEqual(original,ref)
})
test('reject expired quotes, invalid moves and entries over the position limit',()=>{
 for(const [size,move,time] of [[10000,5,130001],[10000,0,100000],[500001,2,100000]])
  assert.throws(()=>shockTest(original,quote,size,move,time))
})
