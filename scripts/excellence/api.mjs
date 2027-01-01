import fs from 'fs';
const tok=fs.readFileSync(new URL('../../.env.local',import.meta.url),'utf8').match(/^ROBOTEVENTS_TOKEN=(.*)$/m)[1].trim().replace(/^["']|["']$/g,'');
export const st={calls:0,throttled:0};
let q=Promise.resolve(),last=0,hold=0;const turn=()=>{const p=q.then(async()=>{const w=Math.max(last+850,hold)-Date.now();if(w>0)await new Promise(r=>setTimeout(r,w));last=Date.now()});q=p;return p};
export async function get(path,p={}){const u=new URL('https://events.vex.com/api/v2'+path);for(const[k,v]of Object.entries(p))for(const x of [].concat(v))u.searchParams.append(k,x);
 for(let i=0;i<9;i++){await turn();st.calls++;let r;const t0=Date.now();try{r=await fetch(u,{headers:{Authorization:'Bearer '+tok,Accept:'application/json','User-Agent':'vex-scout/1.0'},signal:AbortSignal.timeout(20000)});}catch(e){st.err=(st.err||0)+1;await new Promise(z=>setTimeout(z,2000*(i+1)));continue}
  st.ms=(st.ms||0)+Date.now()-t0;if(r.ok){st.left=r.headers.get('x-ratelimit-remaining');return r.json()} if(r.status===404)return{data:[],meta:{last_page:1}};
  st.throttled++;hold=Date.now()+5000; await new Promise(z=>setTimeout(z,(+r.headers.get('retry-after')||0)*1000||3000*2**i));}
 throw new Error('fail '+path)}
export async function all(path,p={}){const a=await get(path,{...p,per_page:250});let d=a.data;for(let i=2;i<=(a.meta?.last_page||1);i++)d=d.concat((await get(path,{...p,per_page:250,page:i})).data);return d}
