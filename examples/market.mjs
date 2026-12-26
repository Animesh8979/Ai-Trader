// Node.js 20+. Standalone public data example. No credentials required.
import {pathToFileURL} from 'node:url'
// Read-only public quotes. All simulated balances are in cents and satoshis.
export function validQuote(q, now = Date.now()) {
  if (!q || !Number.isSafeInteger(q.time) || now - q.time > 30000 || q.time > now + 3000)
    throw Error('No recent trade. Orders paused until a fresh quote arrives.')
  if (![q.bid,q.ask].every(n => Number.isSafeInteger(n) && n >= 100 && n <= 1e9)
      || q.ask < q.bid || q.ask > q.bid * 1.01) throw Error('Invalid or wide spread.')
  return q
}
export async function market(get) {
  const row = await get('https://api.exchange.coinbase.com/products/BTC-USD/ticker')
  return validQuote({time:Date.parse(row.time), bid:Math.round(Number(row.bid)*100),
    ask:Math.round(Number(row.ask)*100), source:'Coinbase Exchange'})
}
export function account() {
  return {cash:1000000, units:0, basis:0, realized:0, journal:[]}
}
export function proceeds(units, bid) {
  const gross = Math.floor(units * bid / 1e8)
  return gross - Math.ceil(gross / 1000)
}
export function fill(book, quote, side, cents, now = Date.now()) {
  validQuote(quote,now)
  const {cash, units, basis, realized, journal} = book
  if (!['buy','close'].includes(side) || journal.length >= 500) throw Error('Start a new session.')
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
  const event = {time:now, quoteTime:quote.time, side, quantity, price, fee, cashAfter:cash+delta}
  return {cash:cash+delta, units:buy ? units+quantity : 0, basis:buy ? basis-delta : 0,
    realized:buy ? realized : realized+delta-basis, journal:[event,...journal]}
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
  const book = fill(account(),q,'buy',size*100)
  console.log(JSON.stringify({paper:true, units:'USD cents and BTC satoshis',quote:q,book,
    liquidationPnl:book.cash+proceeds(book.units,q.bid)-1000000},null,2))
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error=>{console.error(error.message);process.exitCode=1})
}
