import{cases}from'./cases.mjs';const pc=(a,b)=>b?`${Math.round(100*a/b)}% (${a}/${b})`:'-';
for(const P of['VIQRC','V5RC']){const C=cases.filter(c=>c.e.program===P&&c.anyC);console.log('\n'+P);
 const k=t=>[t.q,t.s,t.p].filter(x=>x&&x<=3).length;const pass=C.flatMap(c=>c.T.filter(t=>t.ok).map(t=>({...t,n:c.n})));
 const W=C.flatMap(c=>c.T.filter(t=>t.win));
 console.log('winners by # of top-3s',[0,1,2,3].map(i=>i+': '+pc(W.filter(t=>k(t)===i).length,W.length)).join(' | '));
 for(const[l,f]of[['all',()=>1],['n>=24',t=>t.n>=24],['n>=36',t=>t.n>=36]])console.log('chance given pass,',l,[0,1,2,3].map(i=>{const x=pass.filter(f).filter(t=>k(t)===i);return i+': '+pc(x.filter(t=>t.win).length,x.length)}).join(' | '));
 const all1=pass.filter(t=>t.q===1&&t.s===1);console.log('q1&s1',pc(all1.filter(t=>t.win).length,all1.length));
 console.log('winner not #1 in any',pc(W.filter(t=>t.q!==1&&t.s!==1&&t.p!==1).length,W.length));
 const f=C.flatMap(c=>c.T.filter(t=>t.win&&!t.ok).map(t=>`${c.e.country} n${c.n} q${t.q} s${t.s} p${t.p} ${c.gr}`));console.log('failed gate',f.join(' ; '));
 const A=C.filter(c=>/Thai|China|Hong|Taiwan|Korea|Japan|Singap|Viet|Macau|Malay|Phil|Indo/.test(c.e.country));const AW=A.flatMap(c=>c.T.filter(t=>t.win));
 console.log('Asia',A.length,'pass',pc(AW.filter(t=>t.ok).length,AW.length),'s<=3',pc(AW.filter(t=>t.s&&t.s<=3).length,AW.length),'q<=3',pc(AW.filter(t=>t.q<=3).length,AW.length),'champ',pc(AW.filter(t=>t.aw.some(a=>/champion/i.test(a)&&!/skills/i.test(a))).length,AW.length));
 const nx=[0,0];for(const c of C){const p=c.T.filter(t=>t.ok);if(p.length===1){nx[1]++;nx[0]+=p[0].win}}console.log('only one passes → wins',pc(...nx));}
