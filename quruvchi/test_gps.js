// GPS shovqini sinovi: tasodifiy yo'llarda haydab, ko'cha to'g'ri topilganini o'lchash
const fs=require('fs'),z=require('zlib'),{Roads,dist}=require('./app/nav.js');const g=f=>{const b=z.gunzipSync(fs.readFileSync('uz/out/d/'+f));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const I=JSON.parse(Buffer.from(g('baza.info.bin')));let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647,gs=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(2*Math.PI*rnd());
for(const [k,n] of [['UZ-TK','Toshkent'],['UZ-SA','Samarqand'],['UZ-FA','Fargʻona'],['UZ-SU','Surxondaryo']]){
 const R=new Roads([{key:'baza',buf:g('baza.yol.bin')},{key:k,buf:g(k+'.yol.bin')}],I.names,I.refs,I.ban,I.nn);const h=R.parts?.length;const pl=I.places.filter(p=>I.counties[p[4]]?.r===k);const o=[];
 for(const s of [3,6,12]){let ok=0,ex=0,N=0;for(let t=0;t<60;t++){const a=pl[rnd()*pl.length|0],b=pl[rnd()*pl.length|0];const r=R.route([a[2],a[3]],[b[2],b[3]]);if(!r||r.length<800)continue;let prev,d=0;
  for(const p of r.parts){const q=R.geom?R.geom(p.e*2+(p.h||0)):null;if(!q)continue;const L=R.len[p.e];if(L<40)continue;const m=q.length>>1,A=q[Math.max(0,m-1)],B=q[Math.min(q.length-1,m)];if(A===B)continue;let br=Math.atan2((B[0]-A[0])*Math.cos(A[1]*Math.PI/180),B[1]-A[1])*180/Math.PI;
   const c=[(A[0]+B[0])/2+gs()*s/84000,(A[1]+B[1])/2+gs()*s/111000];let S1=R.snap(c,{head:br,speed:12,prev,max:40}),S2=R.snap(c,{head:br+180,speed:12,prev,max:40});const S=[S1,S2].find(x=>x&&x.e===p.e)||S1;if(!S)continue;N++;prev=S.e;if(S.e===p.e)ex++;const u=R.nameOf(S.e),v=R.nameOf(p.e);if(u.name===v.name&&u.cls===v.cls)ok++;if(N>6000)break}
  if(N>6000)break}o.push(`${s}m: nom/tur ${(ok/N*100).toFixed(1)}% aniq bo'lak ${(ex/N*100).toFixed(1)}% (${N})`)}console.log(n,o.join(' | '))}
