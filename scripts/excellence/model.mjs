import{cases}from'./cases.mjs';
const F={qual:['qf','q1'],scores:['qf','q1','sf','s1','s2','pf','p1','df'],hist:['qf','q1','sf','s1','s2','pf','p1','df','hEx','hJ','played']};
const feat=(t,k)=>({qf:t.qf,q1:+(t.q===1),sf:t.sf,s1:+(t.s===1),s2:+(t.s===2),pf:t.pf,p1:+(t.p===1),df:t.df,hEx:Math.min(2,t.hEx),hJ:Math.min(2,t.hJ),played:+(t.hEv>0)})[k];
const pc=(a,b)=>`${Math.round(100*a/b)}% (${a}/${b})`;
export function fit(C,ks,l2=1){const w=ks.map(()=>0);const X=C.map(c=>({x:c.P.map(t=>ks.map(k=>feat(t,k))),y:c.P.map(t=>+t.win)}));
 for(let it=0;it<500;it++){const g=w.map(v=>-l2*v);for(const{x,y}of X){const z=x.map(r=>Math.exp(r.reduce((a,v,i)=>a+v*w[i],0)));const S=z.reduce((a,b)=>a+b,0),Y=y.reduce((a,b)=>a+b,0);x.forEach((r,j)=>r.forEach((v,i)=>g[i]+=(y[j]-Y*z[j]/S)*v))}for(let i=0;i<w.length;i++)w[i]+=1.5*g[i]/X.length*1}
 return w}
export const prob=(P,ks,w)=>{const z=P.map(t=>Math.exp(ks.reduce((a,k,i)=>a+w[i]*feat(t,k),0)));const S=z.reduce((a,b)=>a+b,0);return z.map(v=>v/S)};
for(const pr of['VIQRC','V5RC']){const C=cases.filter(c=>c.e.program===pr&&c.anyC).map(c=>({...c,P:c.T.filter(t=>t.ok)})).filter(c=>c.P.length>1&&c.P.some(t=>t.win));
 const all=cases.filter(c=>c.e.program===pr&&c.anyC).length;if(C.length<10)continue;
 console.log('\n==',pr,C.length,'of',all,'random top1',(C.reduce((a,c)=>a+1/c.P.length,0)/C.length).toFixed(2),'top3',(C.reduce((a,c)=>a+Math.min(1,3/c.P.length),0)/C.length).toFixed(2));
 for(const[n,ks]of Object.entries(F)){let a=0,b=0,ll=0;const B={};const big=[0,0,0];for(let f=0;f<5;f++){const w=fit(C.filter((_,i)=>i%5!==f),ks);C.forEach((c,i)=>{if(i%5!==f)return;const p=prob(c.P,ks,w);const o=p.map((v,j)=>[v,c.P[j].win]).sort((x,y)=>y[0]-x[0]);const k=o.findIndex(x=>x[1]);a+=k===0;b+=k<3;if(c.P.length>=8){big[2]++;big[0]+=k===0;big[1]+=k<3}ll-=Math.log(o[k][0]);for(const[v,y]of o){const q=Math.min(5,Math.floor(v*10));(B[q]??=[0,0,0]);B[q][0]++;B[q][1]+=y;B[q][2]+=v}})}
  console.log(n,'top1',pc(a,C.length),'top3',pc(b,C.length),'| 8+ in pass: top1',pc(big[0],big[2]),'top3',pc(big[1],big[2]),'ll',(ll/C.length).toFixed(2));
  if(n!=='qual')console.log('   calib',Object.entries(B).map(([k,v])=>`${k}0%: said ${Math.round(100*v[2]/v[0])} was ${Math.round(100*v[1]/v[0])} n${v[0]}`).join(' | '));}
 console.log('w',F.hist.map((k,i)=>k+' '+fit(C,F.hist)[i].toFixed(2)).join(', '));}
