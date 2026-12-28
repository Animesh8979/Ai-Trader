export default function run(q){
 const records=[[5,0,0,"reject"],[10,0,10,"approve"],[2500,0,2500,"approve"],[5000,0,5000,"approve"],[5001,0,5000,"clamp"],[10000,0,5000,"clamp"],[15000,0,5000,"clamp"],[5,2999,0,"reject"],[10,2999,10,"approve"],[2500,2999,2500,"approve"],[5000,2999,5000,"approve"],[5001,2999,5000,"clamp"],[10000,2999,5000,"clamp"],[15000,2999,5000,"clamp"],[5,3000,0,"reject"],[10,3000,0,"reject"],[2500,3000,0,"reject"],[5000,3000,0,"reject"],[5001,3000,0,"reject"],[10000,3000,0,"reject"],[15000,3000,0,"reject"],[5,4000,0,"reject"],[10,4000,0,"reject"],[2500,4000,0,"reject"],[5000,4000,0,"reject"],[5001,4000,0,"reject"],[10000,4000,0,"reject"],[15000,4000,0,"reject"]]
 const raw=q.get('orders')||''
 if(!/^\d{1,5}(,\d{1,5}){0,49}$/.test(raw))throw Error('Enter one to fifty sample sizes.')
 if(!/^(0|2999|3000|4000)$/.test(q.get('loss')||'') || q.getAll('loss').length!==1 || q.getAll('orders').length!==1)throw Error('Choose exactly one supported loss and order list.')
 const loss=Number(q.get('loss'))
 const results=raw.split(',').map(n=>{
  const row=records.find(([amount,d])=>amount===+n&&d===loss)
  if(!row)throw Error('Use only the supported order sizes and losses.')
  return {amount:row[0],allowed:row[2],decision:row[3]}
 })
 return {results,total:results.reduce((n,r)=>n+r.amount,0),allowed:results.reduce((n,r)=>n+r.allowed,0)}
}
