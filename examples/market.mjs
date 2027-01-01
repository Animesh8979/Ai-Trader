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
export function account() {
  return {cash:1000000, units:0, basis:0, realized:0, journal:[]}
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
  const price = buy ? quote.ask : quote.bid
  const quantity = buy ? Math.floor(cents * 1e8 / price) : units
  const gross = buy ? Math.ceil(quantity * price / 1e8) : Math.floor(quantity * price / 1e8)
  const fee = Math.ceil(gross / 1000)
  const delta = (buy ? -gross : gross) - fee
  if (!quantity || !Number.isSafeInteger(quantity * price) || cash + delta < 0)
    throw Error('Insufficient paper cash or unsupported size.')
  const event = {time:now, quoteTime:quote.time, side, quantity, price, fee, gross, cashAfter:cash+delta, realizedChange:buy?0:delta-basis}
  return {cash:cash+delta, units:buy ? units+quantity : 0, basis:buy ? basis-delta : 0,
    realized:buy ? realized : realized+delta-basis, journal:[event,...journal]}
}

// Simulate both legs without mutating the live session, including cent rounding.
// Compare a hypothetical buy with holding the current book at the same exit bid.
// Values are net of the simulated closing fee. No mutation or forecast.
export function shockTest(book,quote,cents,move,now=Date.now()){
  if(!Number.isInteger(move)||move<1||move>25)throw Error('Use a move of 1 to 25 percent.')
  const next=fill(book,quote,'buy',cents,now)
  const equity=(b,bid)=>b.cash+proceeds(b.units,bid)
  const start=equity(book,quote.bid)
  return [-move,0,move].map(change=>{
    const bid=Math.floor(quote.bid*(100+change)/100)
    const hold=equity(book,bid), buy=equity(next,bid)
    return {change,bid,hold,buy,holdChange:hold-start,buyChange:buy-start,increment:buy-hold}
  })
}

export function previewBuy(book,quote,cents,now=Date.now()){
  const next=fill(book,quote,'buy',cents,now)
  const first=next.journal[0]
  const before=book.cash+proceeds(book.units,quote.bid)
  const after=next.cash+proceeds(next.units,quote.bid)
  return {units:first.quantity,fee:first.fee,debit:book.cash-next.cash,cash:next.cash,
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
  const q = await market(read)
  const size = Number(process.argv[2] ?? 100)
  if(!Number.isInteger(size)) throw Error('Supply whole USD.')
  const preview = previewBuy(account(),q,size*100)
  const book = fill(account(),q,'buy',size*100)
  console.log(JSON.stringify({paper:true, units:'USD cents and BTC satoshis',quote:q,preview,book,
    fivePercentScenarios:shockTest(account(),q,size*100,5),
    liquidationPnl:book.cash+proceeds(book.units,q.bid)-1000000},null,2))
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{console.error(error.message);process.exitCode=1})
}
