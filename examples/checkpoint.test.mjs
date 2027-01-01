import test from 'node:test'
import assert from 'node:assert/strict'
import checkpoint from './checkpoint.mjs'
import {account,fill} from './market.mjs'
const now=Date.now()
const q={bid:9999,ask:10000,asks:[[10000,10000000],[10001,50000000]],bids:[[9999,50000000]],time:now}
test('both modes rebuild the journal, excluding claimed profits and fees',()=>{
 for(const mode of ['depth','market']){
  const cap=mode==='depth'?10:null
  const quote=cap?q:{time:now,bid:q.bid,ask:q.ask}
  const long=fill(account(cap),quote,'buy',2000,now)
  for(const b of [long,fill(long,quote,'close',0,now)]){
    const result=checkpoint({...b,mode,cap,cash:999,realized:999,journal:b.journal.map(row=>({...row,fee:0}))})
    assert.equal(result.cash,b.cash)
    assert.equal(result.realized,b.realized)
    assert.deepEqual(result.journal,b.journal)
  }
 }
})
test('reject a tighter impact cap, an incomplete exit and an expired quote',()=>{
 const long=fill(account(10),q,'buy',2000,now)
 const data={mode:'depth',cap:10,journal:long.journal}
 assert.throws(()=>checkpoint({...data,cap:0}))
 assert.throws(()=>checkpoint({...data,journal:[{...data.journal[0],side:'close'}]}))
 assert.throws(()=>checkpoint({...data,journal:[{...data.journal[0],quoteTime:now-30001}]}))
})
test('reject a reversed execution clock even with matching quote stamps',()=>{
 const long=fill(account(10),q,'buy',2000,now)
 const sold=fill(long,q,'close',0,now)
 const journal=[{...sold.journal[0],time:now-1},sold.journal[1]]
 assert.throws(()=>checkpoint({mode:'depth',cap:10,journal}))
})
