import fs from 'fs';const D=import.meta.dirname+'/../../data/excellence/ev/';
const E=fs.readdirSync(D).map(f=>JSON.parse(fs.readFileSync(D+f))).filter(e=>!/\btest\b/i.test(e.name)).sort((a,b)=>a.start<b.start?-1:1);
const cut=n=>Math.max(1,Math.ceil(n*.4));
const seen=new Map();const cases=[];const hist=new Map();// team -> past awards
const skip={noEx:0,noData:0,noSkills:0,small:0};const allT={};
for(const e of E){const ex=e.awards.filter(a=>/^excellence/i.test(a.t)&&a.teams.length);
 const past=id=>hist.get(id)||[];
 if(!ex.length)skip.noEx++;else{
 const rk=e.rank.flatMap((l,d)=>l.filter(r=>r.w+r.l>0||r.avg>0||r.wp>0).map(r=>({...r,d})));
 if(!rk.length)skip.noData++;else{
 const g=new Map(e.teams.map(t=>[t.t,t.g]));const sk={};for(const s of e.skills){const o=sk[s.t]??={};o[s.k]=Math.max(o[s.k]||0,s.s);o['n'+s.k]=Math.max(o['n'+s.k]||0,s.n||0)}
 const divs=new Set(rk.map(r=>r.d)).size>1;
 const anyC=Object.values(sk).some(s=>s.programming>0);
 for(const a of ex){const gr=ex.length>1?(a.t.split(/\s+-\s+/)[1]||'').replace(/\s*\(.*\)\s*$/,'').trim():'';
  const inG=id=>!gr||!/(school|elementary|middle|high)/i.test(gr)||g.get(id)===gr;
  const rr=rk.filter(r=>inG(r.t));if(rr.length<4||!a.teams.every(t=>rr.some(r=>r.t===t))){skip.small++;continue}
  const n=rr.length,tot=id=>(sk[id]?.driver||0)+(sk[id]?.programming||0),cod=id=>sk[id]?.programming||0,dri=id=>sk[id]?.driver||0;
  const pos=(f,id)=>f(id)>0?rr.filter(x=>f(x.t)>f(id)).length+1:null;
  const aw=id=>e.awards.filter(x=>x.teams.includes(id)&&!/^excellence/i.test(x.t)).map(x=>x.t);
  const T=rr.map(r=>{const l=rr.filter(x=>x.d===r.d);const q=l.filter(x=>x.r<r.r).length+1;const c=cut(n),qc=divs?cut(l.length):c;
   const s=pos(tot,r.t),p=pos(cod,r.t),dd=pos(dri,r.t);const h=past(r.t);
   return{t:r.t,q,qf:q/l.length,s,p,dd,sf:(s??n)/n,pf:(p??n)/n,df:(dd??n)/n,ok:q<=qc&&s!=null&&s<=c&&p!=null&&p<=c,aw:aw(r.t),win:a.teams.includes(r.t),
    hEx:h.filter(x=>x==='ex').length,hJ:h.filter(x=>x==='j').length,hAny:h.length,hEv:(seen.get(r.t)||0)}});
  cases.push({e,gr,n,T,anyC,div:divs});}
 }}
 for(const a of e.awards){allT[a.t]=(allT[a.t]||0)+1;const k=/^excellence/i.test(a.t)?'ex':/(design|innovate|think|amaze|build|create|judges|inspire|energy)/i.test(a.t)?'j':'p';for(const t of a.teams){(hist.get(t)||hist.set(t,[]).get(t)).push(k)}}
 for(const t of (e.teams||[]))seen.set(t.t,(seen.get(t.t)||0)+1);
}
export{cases,skip,E,allT};
