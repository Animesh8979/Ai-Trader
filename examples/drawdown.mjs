// Price-path analysis only. The first open and each completed close are the only
// points whose order is known. Never assume the high occurred before the low.
export function drawdownPath(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 24)
    throw Error('Expected one to 24 consecutive completed hours.')
  const initial = rows[0]?.open
  if (!Number.isSafeInteger(initial) || initial <= 0) throw Error('Invalid initial price.')
  let peak = initial, peakTime = rows[0].time, last = initial
  let worst = {loss:0, high:initial, from:peakTime, to:peakTime, recoveredAt:peakTime}
  let largestDrop = 0, longestHours = 0
  const bps = (delta,base) => Math.sign(delta)*Math.round(Math.abs(delta)*10000/base) || 0
  return rows.map(({time, close},i)=>{
    if (!Number.isSafeInteger(time) || time < 0 || time % 3600000 !== 0 ||
        time !== rows[0].time + i*3600000 || !Number.isSafeInteger(close) || close <= 0 ||
        close > 1e9 || initial > 1e9) throw Error('Invalid price or discontinuous candle sequence.')
    const end = time + 3600000
    if (worst.recoveredAt === null && close >= worst.high) worst = {...worst,recoveredAt:end}
    if (close >= peak) { peak = close; peakTime = end }
    const loss = peak - close
    if (BigInt(loss)*BigInt(worst.high) > BigInt(worst.loss)*BigInt(peak))
      worst = {loss,high:peak,from:peakTime,to:end,recoveredAt:null}
    const hoursBelow = (end - peakTime) / 3600000
    longestHours = Math.max(longestHours,hoursBelow)
    largestDrop = Math.max(largestDrop,bps(last-close,last))
    last = close
    return {asOf:end, returnBps:bps(close-initial,initial), drawdownBps:bps(loss,peak),
      peakCents:peak, hoursBelow, longestHours, largestDropBps:largestDrop,
      worstBps:bps(worst.loss,worst.high), peakAt:worst.from, troughAt:worst.to, recoveredAt:worst.recoveredAt}
  })
}
