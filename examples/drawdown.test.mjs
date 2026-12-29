import {test} from 'node:test'
import assert from 'node:assert/strict'
import {drawdownPath} from './drawdown.mjs'
const H=3600000
const tape = prices=>prices.map((close,i)=>({time:i*H,open:10000,close}))

test('a later recovery never changes an earlier risk snapshot',()=>{
 const full=tape([12000,9000,9000,11999,12000,11000])
 const path=drawdownPath(full)
 for (let i=1;i<=full.length;i++) assert.deepEqual(drawdownPath(full.slice(0,i)),path.slice(0,i))
 assert.equal(path[1].worstBps,2500)
 assert.equal(path[2].troughAt,H*2)
 assert.equal(path[3].recoveredAt,null)
 assert.equal(path[4].recoveredAt,H*5)
 assert.equal(path[4].hoursBelow,0)
 assert.equal(path[5].drawdownBps,833)
 assert.equal(path[5].longestHours,3)
})
test('rank percentage declines, not the largest dollar move',()=>{
 const p=drawdownPath(tape([7500,20000,16500])).at(-1)
 assert.equal(p.worstBps,2500)
 assert.equal(p.drawdownBps,1750)
 assert.equal(p.returnBps,6500)
 assert.equal(p.recoveredAt,H*2)
})
test('flat and rising paths have no drawdown and intrahour highs are ignored',()=>{
 const p=drawdownPath(tape([10000,10500,11000]).map(r=>({...r,high:999999,low:1}))).at(-1)
 assert.equal(p.worstBps,0)
 assert.equal(p.hoursBelow,0)
 assert.equal(p.largestDropBps,0)
})
test('fail on gaps, duplicate hours, unsafe and empty prices',()=>{
 const [a,b,c]=tape([10000,9800,9500])
 for (const input of [[],[a,c],[a,b,b],[{...a,open:0}],[{...a,close:NaN}],[{...a,time:5}],tape(Array(25).fill(100))])
  assert.throws(()=>drawdownPath(input))
})
