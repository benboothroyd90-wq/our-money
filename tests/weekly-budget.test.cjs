const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('test-insights/index.html', 'utf8');
const start = html.indexOf('function weeklyData(');
const end = html.indexOf('\nfunction total(', start);
assert.ok(start >= 0 && end > start, 'weeklyData function must exist in test app');
const weeklySource = html.slice(start, end);

function makeEngine({budget=300, actual=[], oneoffs=[], types=[]}={}) {
  const start = new Date('2026-12-18T00:00:00');
  const end = new Date('2027-01-07T00:00:00');
  const weeks = [
    {start:new Date('2026-12-18T00:00:00'),end:new Date('2026-12-24T00:00:00')},
    {start:new Date('2026-12-25T00:00:00'),end:new Date('2026-12-31T00:00:00')},
    {start:new Date('2027-01-01T00:00:00'),end:new Date('2027-01-07T00:00:00')}
  ];
  const state = {
    transactions: actual.map((amount,i)=>({date:['2026-12-20','2026-12-27','2027-01-03'][i],amount,type:types[i]||'Purchase'})),
    oneoffs,
    incomes:[], bills:[], debts:[],
    settings:{personalAllowances:{Ben:0,Poppy:0}}
  };
  const weeksFor=()=>weeks;
  const txFor=()=>state.transactions;
  const flexibleTx=t=>!['Transfer','Card repayment','Loan repayment','Income'].includes(t.type);
  const periodBudget=()=>({flexible:budget});
  const dueItems=(items,p)=>items.map(x=>({...x,dueDate:new Date(x.date+'T12:00:00')}));
  const parse=s=>new Date(s+'T12:00:00');
  const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
  const fn = new Function('state','weeksFor','txFor','flexibleTx','periodBudget','dueItems','parse','addDays',weeklySource+'; return weeklyData;');
  return fn(state,weeksFor,txFor,flexibleTx,periodBudget,dueItems,parse,addDays);
}
const period={start:new Date('2026-12-18T00:00:00'),end:new Date('2027-01-07T00:00:00')};

test('completed week overspend is carried forward and total remaining reconciles',()=>{
 const rows=makeEngine({budget:300,actual:[120,0,0]})(period,new Date('2026-12-29T12:00:00'));
 assert.deepEqual(rows.map(x=>Math.round(x.rawAvailable*100)),[10000,9000,9000]);
 assert.equal(Math.round(rows.reduce((s,x)=>s+x.remaining,0)*100),18000);
});
test('completed week underspend is carried forward',()=>{
 const rows=makeEngine({budget:300,actual:[80,0,0]})(period,new Date('2026-12-29T12:00:00'));
 assert.deepEqual(rows.map(x=>Math.round(x.rawAvailable*100)),[10000,11000,11000]);
 assert.equal(Math.round(rows.reduce((s,x)=>s+x.remaining,0)*100),22000);
});
test('current week retains its actual spend without applying it twice',()=>{
 const rows=makeEngine({budget:300,actual:[80,40,0]})(period,new Date('2026-12-28T12:00:00'));
 assert.equal(rows[1].isCurrent,true);
 assert.equal(Math.round(rows[1].actual*100),4000);
 assert.equal(Math.round(rows.reduce((s,x)=>s+x.remaining,0)*100),18000);
});
test('future period does not mark its first week as current',()=>{
 const rows=makeEngine({budget:300})(period,new Date('2026-12-01T12:00:00'));
 assert.equal(rows.some(x=>x.isCurrent),false);
});
test('planned one-off increases its week and redistributes across other weeks',()=>{
 const rows=makeEngine({budget:300,oneoffs:[{date:'2026-12-20',amount:30,paid:false}]})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(Math.round(rows[0].original*100),13000);
 assert.equal(Math.round(rows.reduce((s,x)=>s+x.original,0)*100),30000);
});

test('paid one-off remains allocated to its planned week',()=>{
 const rows=makeEngine({budget:300,oneoffs:[{date:'2026-12-20',amount:30,paid:true}]})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(Math.round(rows[0].original*100),13000);
 assert.equal(Math.round(rows.reduce((s,x)=>s+x.original,0)*100),30000);
});
test('finished period preserves negative balance while totals reconcile',()=>{
 const rows=makeEngine({budget:300,actual:[120,90,80]})(period,new Date('2027-01-08T12:00:00'));
 assert.equal(rows.every(x=>x.completed),true);
 assert.equal(Math.round(rows.reduce((s,x)=>s+x.remaining,0)*100),1000);
});

test('large overspend keeps a deficit when future weekly allocation falls below zero',()=>{
 const rows=makeEngine({budget:300,actual:[500,0,0]})(period,new Date('2026-12-29T12:00:00'));
 assert.ok(rows[1].rawAvailable<0);
 assert.ok(rows[2].rawAvailable<0);
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.remaining,0)*100),-20000);
});

test('completed weeks do not contribute their already-spent balance twice',()=>{
 const rows=makeEngine({budget:300,actual:[120,0,0]})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(rows[0].completed,true);
 assert.equal(rows[0].remaining,0);
 assert.equal(Math.round((rows[1].remaining+rows[2].remaining)*100),18000);
});
test('current and future weekly balances reconcile to period budget less all spend',()=>{
 const rows=makeEngine({budget:300,actual:[80,40,0]})(period,new Date('2026-12-28T12:00:00'));
 const outstanding=rows.filter(x=>!x.completed).reduce((sum,x)=>sum+x.remaining,0);
 assert.equal(Math.round(outstanding*100),18000);
});

test('transfers, card repayments, loan repayments and income are excluded from flexible spending',()=>{
 const rows=makeEngine({budget:300,actual:[50,60,70],types:['Purchase','Card repayment','Income']})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.actual,0)*100),5000);
});
test('weekly base allocations preserve every penny of the pay-period budget',()=>{
 const rows=makeEngine({budget:301.17})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.original,0)*100),30117);
});

test('multiple planned one-offs preserve the total budget across their target weeks',()=>{
 const rows=makeEngine({budget:300,oneoffs:[
  {date:'2026-12-20',amount:30,paid:false},
  {date:'2026-12-27',amount:30,paid:false}
 ]})(period,new Date('2026-12-29T12:00:00'));
 assert.deepEqual(rows.map(x=>Math.round(x.original*100)),[11500,11500,7000]);
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.original,0)*100),30000);
});
test('a planned one-off in the final week is funded by earlier weeks',()=>{
 const rows=makeEngine({budget:300,oneoffs:[{date:'2027-01-03',amount:30,paid:false}]})(period,new Date('2026-12-29T12:00:00'));
 assert.deepEqual(rows.map(x=>Math.round(x.original*100)),[8500,8500,13000]);
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.original,0)*100),30000);
});

test('period start date marks the first Friday-to-Thursday week as current',()=>{
 const rows=makeEngine({budget:300})(period,new Date('2026-12-18T12:00:00'));
 assert.equal(rows[0].isCurrent,true);
 assert.equal(rows[0].completed,false);
 assert.equal(rows[0].days,7);
});
test('zero flexible budget stays at zero without producing NaN or Infinity',()=>{
 const rows=makeEngine({budget:0})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(rows.reduce((sum,x)=>sum+x.original,0),0);
 assert.ok(rows.every(x=>Number.isFinite(x.pct)));
});

test('real app week builder creates consecutive Friday-to-Thursday weeks for the December payday period',()=>{
 const app=fs.readFileSync('test-insights/index.html','utf8');
 const a=app.indexOf('function weeksFor('),b=app.indexOf('\nfunction frequencyDates',a);
 assert.ok(a>=0&&b>a,'weeksFor function must exist');
 const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
 const weeks=new Function('addDays',app.slice(a,b)+';return weeksFor;')(addDays)({
  start:new Date('2026-12-18T00:00:00'),
  end:new Date('2027-01-19T00:00:00')
 });
 assert.deepEqual(weeks.map(w=>[w.start.toISOString().slice(0,10),w.end.toISOString().slice(0,10)]),[
  ['2026-12-18','2026-12-24'],
  ['2026-12-25','2026-12-31'],
  ['2027-01-01','2027-01-07'],
  ['2027-01-08','2027-01-14'],
  ['2027-01-15','2027-01-19']
 ]);
});

test('December household-shaped five-week fixture reconciles budget, spending and remaining',()=>{
 const app=fs.readFileSync('test-insights/index.html','utf8');
 const a=app.indexOf('function weeksFor('),b=app.indexOf('function frequencyDates',a);
 const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
 const weeks=new Function('addDays',app.slice(a,b)+';return weeksFor;')(addDays)({
  start:new Date('2026-12-18T00:00:00'),end:new Date('2027-01-19T00:00:00')
 });
 const state={
  transactions:[
   {date:'2026-12-24',amount:1351.40,type:'Purchase'},
   {date:'2026-12-28',amount:162.66,type:'Purchase'}
  ],
  oneoffs:[{date:'2026-12-20',amount:25,paid:false}],
  incomes:[],bills:[],debts:[],settings:{personalAllowances:{Ben:200,Poppy:200}}
 };
 const run=new Function('state','weeksFor','txFor','flexibleTx','periodBudget','dueItems','parse','addDays',
  weeklySource+';return weeklyData;')(
   state,()=>weeks,()=>state.transactions.filter(t=>t.date>='2026-12-18'&&t.date<='2027-01-19'),t=>t.type==='Purchase',
   ()=>({flexible:1919.70}),
   items=>items.map(x=>({...x,dueDate:new Date(x.date+'T12:00:00')})),
   d=>new Date(d+'T12:00:00'),addDays
  );
 const rows=run({start:new Date('2026-12-18T00:00:00'),end:new Date('2027-01-19T00:00:00')},new Date('2026-12-30T12:00:00'));
 assert.equal(rows.length,5);
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.original,0)*100),191970);
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.actual,0)*100),151406);
 assert.equal(Math.round(rows.reduce((sum,x)=>sum+x.remaining,0)*100),40564);
});


test('December fixture weekly figures match the agreed carry-over example',()=>{
 const app=fs.readFileSync('test-insights/index.html','utf8');
 const a=app.indexOf('function weeksFor('),b=app.indexOf('function frequencyDates',a);
 const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
 const weeks=new Function('addDays',app.slice(a,b)+';return weeksFor;')(addDays)({
  start:new Date('2026-12-18T00:00:00'),end:new Date('2027-01-19T00:00:00')
 });
 const state={transactions:[
  {date:'2026-12-24',amount:1351.40,type:'Purchase'},
  {date:'2026-12-28',amount:162.66,type:'Purchase'}
 ],oneoffs:[{date:'2026-12-20',amount:25,paid:false}],incomes:[],bills:[],debts:[],settings:{personalAllowances:{Ben:200,Poppy:200}}};
 const run=new Function('state','weeksFor','txFor','flexibleTx','periodBudget','dueItems','parse','addDays',weeklySource+';return weeklyData;')(
  state,()=>weeks,()=>state.transactions,t=>t.type==='Purchase',()=>({flexible:1919.70}),
  items=>items.map(x=>({...x,dueDate:new Date(x.date+'T12:00:00')})),d=>new Date(d+'T12:00:00'),addDays);
 const rows=run({start:new Date('2026-12-18T00:00:00'),end:new Date('2027-01-19T00:00:00')},new Date('2026-12-30T12:00:00'));
 assert.deepEqual(rows.map(x=>Math.round(x.rawAvailable*100)),[43221,15301,15301,15301,10927]);
 assert.deepEqual(rows.map(x=>Math.round(x.remaining*100)),[0,-965,15301,15301,10927]);
});

test('planned one-off due on Thursday is assigned to that Friday-to-Thursday week',()=>{
 const rows=makeEngine({budget:300,oneoffs:[{date:'2026-12-24',amount:30,paid:false}]})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(Math.round(rows[0].original*100),13000);
 assert.equal(Math.round(rows[1].original*100),8500);
 assert.equal(Math.round(rows[2].original*100),8500);
});

test('planned one-off due on the final Thursday is assigned to the final week',()=>{
 const rows=makeEngine({budget:300,oneoffs:[{date:'2027-01-07',amount:30,paid:false}]})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(Math.round(rows[0].original*100),8500);
 assert.equal(Math.round(rows[1].original*100),8500);
 assert.equal(Math.round(rows[2].original*100),13000);
});

test('Thursday transaction is included in the correct weekly actual spend',()=>{
 const rows=makeEngine({budget:300,actual:[50,60,70]})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(Math.round(rows[0].actual*100),5000);
 assert.equal(Math.round(rows[1].actual*100),6000);
 assert.equal(Math.round(rows[2].actual*100),7000);
});

test('current week exposes full week length separately from remaining days',()=>{
 const rows=makeEngine({budget:300})(period,new Date('2026-12-29T12:00:00'));
 assert.equal(rows[1].weekDays,7);
 assert.equal(rows[1].days,3);
});
