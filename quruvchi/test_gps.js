// Shovqinli GPS sinovi: haqiqiy marshrut bo'ylab yurib, aniqlangan ko'cha to'g'riligini o'lchaydi
const fs=require('fs'),{Roads,atRoute}=require('./web/nav.js');const b=fs.readFileSync('web/data/roads.bin'),I=JSON.parse(fs.readFileSync('web/data/info.json'));
const R=new Roads(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),I.names,I.refs),P=I.places;let sd=1;const rnd=()=>(sd=sd*16807%2147483647)/2147483647,G=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.2832*rnd());
for(const sig of [3,6,12]){let n=0,ok=0,nm=0;for(let k=0;k<40;k++){const a=P[rnd()*P.length|0],z=P[rnd()*P.length|0],r=R.route([a[2],a[3]],[z[2],z[3]]);if(!r)continue;let prev;
 for(let d=5;d<Math.min(r.length,25000);d+=14){const q=atRoute(r,d),p=[q.q[0]+G()*sig/87700,q.q[1]+G()*sig/111000],s=R.snap(p,{head:(q.br+G()*6+360)%360,speed:14,prev,max:60});prev=s?.e;const e=r.parts.find(x=>x.d1>=d).e;n++;if(s){ok+=s.e===e;nm+=s.e===e||(R.name[s.e]===R.name[e]&&R.cls[s.e]===R.cls[e])}}}
console.log('GPS xatosi',sig,'m: aynan shu yoʻl',(ok/n*100).toFixed(1)+'%','| koʻcha nomi/turi toʻgʻri',(nm/n*100).toFixed(1)+'%',n,'nuqta')}
