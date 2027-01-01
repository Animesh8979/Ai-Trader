// Node.js 20+. Standalone public data example. No credentials required.
import {pathToFileURL} from 'node:url'
// Read-only public quotes. All simulated balances are in cents and satoshis.
export function validQuote(q, now = Date.now()) {
  if (!Number.isSafeInteger(now) || !q || !Number.isSafeInteger(q.time) || now - q.time > 30000 || q.time > now + 3000)
    throw Error('No recent trade. Orders paused until a fresh quote arrives.')
  if (![q.bid,q.ask].every(n => Number.isSafeInteger(n) && n >= 100 && n <= 1e9)
      || q.ask < q.bid || q.ask > q.bid * 1.01) throw Error('Invalid or wide spread.')
  return q
}
export async function market(get) {
  const row = await get('https://api.exchange.coinbase.com/products/BTC-USD/ticker')
  if(typeof row?.time!=='string'||![row.bid,row.ask].every(s=>typeof s==='string' && /^\d+(?:\.\d+)?$/.test(s)))throw Error('Malformed quote.')
  return validQuote({time:Date.parse(row.time), bid:Math.round(Number(row.bid)*100),
    ask:Math.round(Number(row.ask)*100), source:'Coinbase Exchange'})
}
// Coinbase Level 2 sizes are aggregated BTC quantities per price level.
// Use cents and satoshis. Only round once for the gross amount, then the fee.
export function parseBook(raw,now=Date.now()){
 const parse=(s,digits)=>{
   if(typeof s!=='string'||!/^\d+(?:\.\d+)?$/.test(s))throw Error('Invalid level.')
   const [a,b='']=s.split('.')
   if(/[1-9]/.test(b.slice(digits)))throw Error('Unsupported precision.')
   const value=Number(a+b.slice(0,digits).padEnd(digits,'0'))
   if(!Number.isSafeInteger(value)||value<=0)throw Error('Invalid level.')
   return value
 }
 const levels=(rows,direction)=>{
   if(!Array.isArray(rows)||!rows.length)throw Error('Empty book.')
   let prior=0
   return rows.slice(0,100).map(row=>{
     const price=parse(row[0],2),size=parse(row[1],8)
     if(price>1e9||prior&&(price-prior)*direction<=0)throw Error('Book out of order.')
     prior=price;return [price,size]
   })
 }
 if(raw.auction_mode||typeof raw.time!=='string')throw Error('No continuous market.')
 const bids=levels(raw.bids,-1),asks=levels(raw.asks,1)
 if(bids[0][0]>=asks[0][0])throw Error('Locked or crossed book.')
 return validQuote({time:Date.parse(raw.time),bid:bids[0][0],ask:asks[0][0],asks,bids,
   source:'Coinbase Exchange · Level 2'},now)
}
export async function depth(get){
 return parseBook(await get('https://api.exchange.coinbase.com/products/BTC-USD/book?level=2'))
}
export function sweep(levels,buy,amount,change=0,reference=null,capBps=null){
 if(!Number.isSafeInteger(amount)||amount<=0||!Number.isInteger(change)||Math.abs(change)>25)throw Error('Invalid sweep.')
 const scale=100000000n, cap=BigInt(amount)*scale
 let notional=0n, quantity=0, best=0, last=0, complete=false
 const legs=[]
 for(const [px,available] of levels){
   const price=Math.floor(px*(100+change)/100)
   if(!best)best=price
   const wanted=buy?Number((cap-notional)/BigInt(price)):amount-quantity
   if(!wanted){complete=true;break}
   const units=Math.min(available,wanted)
   quantity+=units;notional+=BigInt(units)*BigInt(price);last=price
   legs.push({price,units})
   if(!buy&&quantity===amount)break
 }
 if(!quantity||(buy ? !complete&&cap-notional>=BigInt(last) : quantity<amount))
   throw Error('Insufficient displayed depth. No partial execution.')
 const gross=Number((notional+(buy?scale-1n:0n))/scale)
 const price=Number((notional+BigInt(Math.floor(quantity/2)))/BigInt(quantity))
 if(reference!==null)best=reference
 const diff=(notional-BigInt(quantity)*BigInt(best))*BigInt(buy?1:-1)
 // Compare the entire fill before rounding the displayed basis points.
 if(buy&&capBps!==null){
  if(!Number.isInteger(capBps)||capBps<0||capBps>500)throw Error('Choose an impact limit from 0 to 500 bps.')
  if(diff*10000n>BigInt(capBps)*BigInt(quantity)*BigInt(best))throw Error('Average price exceeds the impact limit. Reduce the buy size or wait for a new book.')
 }
 const impactBps=Number(diff*1000000n/(BigInt(quantity)*BigInt(best)))/100
 return {price,quantity,gross,legs,impactBps,best,last}
}
export function remaining(book,quote,side){
  const levels=side==='buy'?quote.asks:quote.bids
  const used=new Map()
  for(const trade of book.journal){
    if(trade.quoteTime!==quote.time||side!==trade.side)continue
    for(const leg of trade.legs||[])used.set(leg.price,(used.get(leg.price)||0)+leg.units)
  }
  return levels.map(([p,v])=>[p,v-(used.get(p)||0)]).filter(level=>level[1]>0)
}
export function exitCash(units,q,change=0,book=null){
 if(!units)return 0
 if(book?.journal[0]?.execution==='displayed depth'&&!q.bids)throw Error('Depth required to value this position.')
 if(!q.bids)return proceeds(units,Math.floor(q.bid*(100+change)/100))
 const {gross}=sweep(book?remaining(book,q,'close'):q.bids,false,units,change)
 return gross-Math.ceil(gross/1000)
}

export function account(maxImpactBps=null) {
  return {...(maxImpactBps===null?{}:{maxImpactBps}),cash:1000000, units:0, basis:0, realized:0, journal:[]}
}
export function proceeds(units, bid) {
  if (![units,bid,units*bid].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('Invalid valuation.')
  const gross = Math.floor(units * bid / 1e8)
  return gross - Math.ceil(gross / 1000)
}
export function fill(book, quote, side, cents, now = Date.now()) {
  validQuote(quote,now)
  const {cash, units, basis, realized, journal} = book
  if (!['buy','close'].includes(side)) throw Error('Unknown paper action.')
  if (side==='buy' && journal.length>=499) throw Error('Journal full. Close any open position and export before resetting.')
  const buy = side === 'buy'
  if (buy && (!Number.isSafeInteger(cents) || cents < 1000 || cents > 500000))
    throw Error('Enter $10 to $5,000 per buy.')
  if (buy && realized <= -300000) throw Error('Session loss stop. Only exits are allowed.')
  if (!buy && !units) throw Error('No position to close.')
  if(Boolean(quote.asks)!==Boolean(quote.bids))throw Error('Incomplete book.')
  const mode=quote.asks?'displayed depth':'single quote'
  if(journal.length&&journal[0].execution!==mode)throw Error('Use the original quote source for this session.')
  if(journal.length&&now<journal[0].time)throw Error('Check the device clock before recording a fill.')
  if(journal.length&&quote.time<journal[0].quoteTime)throw Error('Older snapshot. Request fresh prices.')
  if(quote.asks&&(quote.asks[0]?.[0]!==quote.ask||quote.bids[0]?.[0]!==quote.bid))throw Error('Snapshot does not match the best prices.')
  if(book.maxImpactBps!=null&&!quote.asks)throw Error('Depth required for impact checks.')
  const matched=quote.asks?sweep(remaining(book,quote,side),buy,buy?cents:units,0,buy?quote.ask:quote.bid,book.maxImpactBps):null
  const price = matched?.price ?? (buy ? quote.ask : quote.bid)
  const quantity = matched?.quantity ?? (buy ? Math.floor(cents * 1e8 / price) : units)
  const gross = matched?.gross ?? (buy ? Math.ceil(quantity * price / 1e8) : Math.floor(quantity * price / 1e8))
  const fee = Math.ceil(gross / 1000)
  const delta = (buy ? -gross : gross) - fee
  if (!quantity || !Number.isSafeInteger(quantity * price) || cash + delta < 0)
    throw Error('Insufficient paper cash or unsupported size.')
  const event = {execution:mode,impactLimitBps:buy?book.maxImpactBps??null:null,...matched,time:now, quoteTime:quote.time, side, quantity, price, fee, gross, cashAfter:cash+delta, realizedChange:buy?0:delta-basis}
  return {...book,cash:cash+delta, units:buy ? units+quantity : 0, basis:buy ? basis-delta : 0,
    realized:buy ? realized : realized+delta-basis, journal:[event,...journal]}
}

// Simulate both legs without mutating the live session, including cent rounding.
// Compare a hypothetical buy with holding the current book at the same exit bid.
// Values are net of the simulated closing fee. No mutation or forecast.
export function shockTest(book,quote,cents,move,now=Date.now()){
  if(!Number.isInteger(move)||move<1||move>25)throw Error('Use a move of 1 to 25 percent.')
  const next=fill(book,quote,'buy',cents,now)
  const equity=(b,delta)=>b.cash+exitCash(b.units,quote,delta,b)
  const start=equity(book,0)
  return [-move,0,move].map(change=>{
    const bid=Math.floor(quote.bid*(100+change)/100)
    const hold=equity(book,change), buy=equity(next,change)
    return {change,bid,hold,buy,holdChange:hold-start,buyChange:buy-start,increment:buy-hold}
  })
}

export function previewBuy(book,quote,cents,now=Date.now()){
  const next=fill(book,quote,'buy',cents,now)
  const first=next.journal[0]
  const before=book.cash+exitCash(book.units,quote,0,book)
  const after=next.cash+exitCash(next.units,quote,0,next)
  return {levels:first.legs?.length,impactBps:first.impactBps,price:first.price,units:first.quantity,fee:first.fee,debit:book.cash-next.cash,cash:next.cash,
    spread:quote.ask-quote.bid,instantCost:before-after}
}

// Only consecutive, completed UTC hours are usable. Never fabricate a missing close.
export async function history24(get,now=Date.now()){
  const hour=Math.floor(now/3600000)*3600
  const raw=await get('https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=3600')
  if(!Array.isArray(raw)||raw.length>500) throw Error('Invalid history.')
  const points=new Map()
  for(const row of raw){
    if(!Array.isArray(row)||row.length<5||!Number.isSafeInteger(row[0]))throw Error('Malformed hour.')
    const [time,low,high,open,close]=row
    if(time>=hour||time<hour-24*3600)continue
    if(time%3600!==0||points.has(time)||![low,high,open,close].every(x=>Number.isFinite(x)&&x>=1&&x<=1e7)
       || Math.min(open,close)<low||Math.max(open,close)>high)throw Error('Inconsistent price range.')
    points.set(time,{time:time*1000,low:Math.round(low*100),high:Math.round(high*100),
      open:Math.round(open*100),close:Math.round(close*100)})
  }
  if(points.size!==24)throw Error('History is incomplete.')
  return {source:'Coinbase Exchange',rows:[...points.values()].sort((a,b)=>a.time-b.time),end:hour*1000}
}

async function read(url) {
  const response=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error',
    headers:{Accept:'application/json','Cache-Control':'no-cache'}})
  if(!response.ok)throw Error('Public feed returned HTTP '+response.status)
  return response.json()
}
async function main() {
  const q = process.argv.includes('--depth')?await depth(read):await market(read)
  const size = Number(process.argv[2] ?? 100)
  if(!Number.isInteger(size)) throw Error('Supply whole USD.')
  const preview = previewBuy(account(),q,size*100)
  const book = fill(account(),q,'buy',size*100)
  console.log(JSON.stringify({paper:true, units:'USD cents and BTC satoshis',quote:{time:q.time,bid:q.bid,ask:q.ask,source:q.source},preview,book,
    fivePercentScenarios:shockTest(account(),q,size*100,5),
    liquidationPnl:book.cash+exitCash(book.units,q)-1000000},null,2))
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{console.error(error.message);process.exitCode=1})
}
