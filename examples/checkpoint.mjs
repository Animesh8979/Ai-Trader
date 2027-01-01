// Paper fills are user simulations. Rebuild all balances, fees and impact
// from the submitted quantities and prices. Never trust a submitted P&L.
export default function checkpoint(data){
 const {mode,cap,journal}=data??{}
 const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
 const depth=mode==='depth'
 const bad=()=>{throw Error('Invalid paper fill history. Check mode, prices, times and sizes.')}
 if(!['depth','market'].includes(mode)||(depth?!integer(cap,0,500):cap!==null)||
    !Array.isArray(journal)||!journal.length||journal.length>500)bad()
 let cash=1000000,basis=0,realized=0,units=0,latest=0,executed=1
 const rebuilt=[]
 for(const e of [...journal].reverse()){
   const {time,quoteTime,side}=e??{},buy=side==='buy'
   if(!integer(time,executed,Date.now()+60000)||!integer(quoteTime,Math.max(latest,time-30000),time+3000)||
      !['buy','close'].includes(side)||buy&&(realized<=-300000||rebuilt.length>=499))bad()
   latest=quoteTime;executed=time
   const levels=depth?e.legs:[{price:e.price,units:e.quantity}]
   if(!Array.isArray(levels)||!levels.length||levels.length>100)bad()
   let quantity=0,last=0,notional=0n
   const legs=levels.map(row=>{
     const {price,units:qty}=row??{}
     if(!integer(price,depth?1:100,1e9)||!integer(qty,1,1e12)||last&&(buy?price<=last:price>=last))bad()
     quantity+=qty;last=price;notional+=BigInt(price)*BigInt(qty)
     return {price,units:qty}
   })
   const gross=Number((notional+(buy?99999999n:0n))/100000000n)
   const price=Number((notional+BigInt(Math.floor(quantity/2)))/BigInt(quantity))
   if(!Number.isSafeInteger(quantity*price)||!Number.isSafeInteger(gross)||
      (buy?(gross>500000||gross<991):quantity!==units))bad()
   const fee=Math.ceil(gross/1000)
   const delta=buy?-gross-fee:gross-fee
   const realizedChange=buy?0:delta-basis
   cash+=delta;realized+=realizedChange
   if(!Number.isSafeInteger(cash)||cash<0||!Number.isSafeInteger(realized))bad()
   units=buy?units+quantity:0;basis=buy?basis-delta:0
   const fill={side,time,quoteTime,quantity,price,gross,fee,realizedChange,cashAfter:cash,
    execution:depth?'displayed depth':'single quote',impactLimitBps:buy?cap:null}
   if(depth){
     const best=e.best
     if(!integer(best,100,1e9)||(buy?best>legs[0].price:best<legs[0].price))bad()
     const ref=BigInt(best)*BigInt(quantity),diff=buy?notional-ref:ref-notional
     if(buy&&diff*10000n>BigInt(cap)*ref)bad()
     Object.assign(fill,{best,last,legs,impactBps:Number(diff*1000000n/ref)/100})
   }
   rebuilt.push(fill)
 }
 return {mode,cap,journal:rebuilt.reverse(),cash,realized,units,basis}
}
