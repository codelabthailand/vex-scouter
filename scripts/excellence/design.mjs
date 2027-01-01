import{cases}from'./cases.mjs';const pc=(a,b)=>b?`${Math.round(100*a/b)}% (${a}/${b})`:'-';
const k=t=>[t.q,t.s,t.p].filter(x=>x&&x<=3).length,sum=t=>t.qf+t.sf+t.pf;
for(const P of['VIQRC','V5RC']){const C=cases.filter(c=>c.e.program===P&&c.anyC);console.log('\n'+P);
 for(const[l,re]of[['Design',/^design/i],['any notebook/interview award',/^(design|innovate|think|amaze|build|create)/i]]){
 let n=0,better=0,worse=0,kx=[0,0,0,0],kd=[0,0,0,0],nd=0,gate=[0,0];
 for(const c of C){const w=c.T.find(t=>t.win&&t.ok);if(!w)continue;for(const d of c.T.filter(t=>!t.win&&t.aw.some(a=>re.test(a)))){gate[1]++;gate[0]+=d.ok;if(!d.ok)continue;n++;nd++;kx[k(w)]++;kd[k(d)]++;if(sum(w)<sum(d))better++;else if(sum(w)>sum(d))worse++}}
 console.log(l,'| passed gate',pc(...gate),'| both passed pairs',n,'Exc better overall',pc(better,n),'worse',pc(worse,n),'| top3 count Exc',kx.map(x=>pc(x,n)).join(' '),'| other',kd.map(x=>pc(x,nd)).join(' '))}
 }
