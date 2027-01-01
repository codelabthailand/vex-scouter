import{cases,skip,E,allT}from'./cases.mjs';
console.log('events',E.length,'cases',cases.length,skip);
const pc=(a,b)=>b?`${Math.round(100*a/b)}% (${a}/${b})`:'-';const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
for(const P of ['VIQRC','V5RC']){const C=cases.filter(c=>c.e.program===P&&c.anyC);console.log('\n==',P,'cases',C.length,'(no coding scores at all:',cases.filter(c=>c.e.program===P&&!c.anyC).length+')');if(!C.length)continue;
 const W=C.flatMap(c=>c.T.filter(t=>t.win).map(t=>({...t,c})));
 console.log('pass gate',pc(W.filter(t=>t.ok).length,W.length),'n med',med(C.map(c=>c.n)),'pass set med',med(C.map(c=>c.T.filter(t=>t.ok).length)));
 for(const[k,l]of[['q','qual'],['s','skills'],['p','coding'],['dd','driver']])console.log(l,'#1',pc(W.filter(t=>t[k]===1).length,W.length),'top3',pc(W.filter(t=>t[k]&&t[k]<=3).length,W.length),'top5',pc(W.filter(t=>t[k]&&t[k]<=5).length,W.length),'med',med(W.map(t=>t[k]??99)));
 const O=C.flatMap(c=>c.T.filter(t=>t.ok&&!t.win));const rate=(f,l)=>console.log(l,'winner',pc(W.filter(f).length,W.length),'| other pass',pc(O.filter(f).length,O.length));
 rate(t=>t.hEx>0,'won Exc before');rate(t=>t.hJ>0,'won judged before');rate(t=>t.hEv>0,'played before');rate(t=>t.aw.some(a=>/(teamwork|tournament) champion/i.test(a)),'champion here');rate(t=>t.aw.some(a=>/(teamwork|tournament).*(second|finalist)/i.test(a)),'finalist here');rate(t=>t.aw.some(a=>/skills champion/i.test(a)),'skills champ here');rate(t=>t.aw.some(a=>/design/i.test(a)),'design here');rate(t=>t.aw.length>0,'any other award');
 // simple rankings among pass set
 const top=(f,l)=>{let a=0,b=0,n=0;for(const c of C){const p=c.T.filter(t=>t.ok);if(!p.length)continue;const z=[...p].sort((x,y)=>f(x)-f(y));const w=z.findIndex(t=>t.win);n++;if(w===0)a++;if(w>=0&&w<3)b++}console.log('pick by',l,'top1',pc(a,n),'top3',pc(b,n))};
 top(t=>Math.random(),'random');top(t=>t.qf,'qual');top(t=>t.sf,'skills');top(t=>t.pf,'coding');top(t=>t.qf+t.sf+t.pf,'sum');top(t=>t.qf+2*t.sf,'q+2s');top(t=>t.qf+t.sf+t.pf-.15*(t.hEx>0),'sum+hist');}
if(process.argv[2])console.log(Object.entries(allT).sort((a,b)=>b[1]-a[1]).slice(0,40));
