const fs=require('fs'),{Roads,dist}=require('./web/nav.js');
const b=fs.readFileSync('web/data/roads.bin'),I=JSON.parse(fs.readFileSync('web/data/info.json'));
let t=Date.now();const R=new Roads(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),I.names,I.refs);console.log('yuklash',Date.now()-t,'ms');
const P=Object.fromEntries(I.places.filter(p=>['city','town'].includes(p[1])).map(p=>[p[0],[p[2],p[3]]]));
for(const [a,z] of [['Termiz','Denov'],['Termiz','Boysun'],['Denov','Sariosiyo'],['Sherobod','Uzun'],['Termiz','Jarqoʻrgʻon']]){t=Date.now();const r=R.route(P[a],P[z]);console.log(a,z,r&&[(r.length/1000).toFixed(1)+'km',(r.time/60|0)+'min',r.steps.length+' qadam',Date.now()-t+'ms','havo '+(dist(P[a],P[z])/1000|0)]);if(a=='Termiz'&&z[0]=='D')console.log(r.steps.map(s=>(s.at/1000).toFixed(2)+' '+s.type+(s.exit||'')+' '+s.name).join('\n'))}
let ok=0,bad=[];const T=P.Termiz,L=I.places;for(const p of L){const r=R.route(T,[p[2],p[3]]);r?ok++:bad.push(p[0]);if(r&&Math.abs(r.cum.at(-1)-r.length)>1)console.log('len!');if(r&&r.length<dist(r.pts[0],r.end)*.99)console.log('qisqa',p[0])}
console.log('Termizdan yetib boriladi',ok,'/',L.length,bad.slice(0,20));
