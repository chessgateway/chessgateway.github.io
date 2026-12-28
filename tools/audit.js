// Aufruf: node tools/audit.js (TSVs aus lichess-org/chess-openings in tools/tsv/)
// Prüft: Jede benannte Stellung, die ein Eintrag beansprucht, enthält dessen Pflichtzüge. Und: welche häufigen Namen gehören zu keinem Eintrag?
const fs=require('fs'),T=process.argv[2]||__dirname+'/tsv',must=JSON.parse(fs.readFileSync(__dirname+'/rules.json')),pop=JSON.parse(fs.readFileSync(__dirname+'/data/pop.json'));
const cat=fs.readFileSync(__dirname+'/catalog.txt','utf8').trim().split('\n').map(l=>{const p=l.split('|');const id=p[0],side=p[1];const m=l.match(/^(?:[^|]*\|){5}(.*)\|[\d.]+,[\d.]+,[\d.]+\|([^|]*)\|/);return{id,side,rx:new RegExp(m[1]),line:m[2]}});
const N=s=>s.replace(/[+#]/g,'').replace(/^([NBRQK])[a-h1-8]?x?([a-h][1-8])$/,'$1$2').replace(/^[a-h]x/,'');
const lines=[];for(const f of 'abcde')for(const l of fs.readFileSync(`${T}/${f}.tsv`,'utf8').trim().split('\n').slice(1)){const[,n,p]=l.split('\t');lines.push([n.trim(),p.trim().split(/\s+/).filter(x=>!/^\d+\./.test(x)).map(N)])}
let bad=0,tested=0;for(const o of cat){if(!must[o.id]){console.log('KEINE REGEL',o.id);bad++;continue}const[w,b]=must[o.id].map(x=>x.split(' ').filter(Boolean));const chk=mv=>w.every(m=>mv.some((x,i)=>i%2===0&&x===m))&&b.every(m=>mv.some((x,i)=>i%2===1&&x===m));
if(!chk(o.line.split(' ').map(N))){console.log('VARIANTE',o.id);bad++}
const hit=lines.filter(l=>o.rx.test(l[0])),v=hit.filter(l=>!chk(l[1]));tested+=hit.length;if(!hit.length){console.log('LEER',o.id);bad++}if(v.length){bad+=v.length;console.log(o.id,v.length+'/'+hit.length,v.slice(0,4).map(x=>x[0]+' ['+x[1].join(' ')+']').join(' || '))}}
console.log('Zuordnungen geprüft',tested,'Verstöße',bad);
const c={};for(const[k,v]of Object.entries(pop)){const n=k.slice(0,k.lastIndexOf('|'));if(cat.some(o=>o.rx.test(n)))continue;const f=n.split(/[:,]/)[0];c[f]=(c[f]||0)+v[0]}
console.log('Ohne Eintrag:',Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,14).map(x=>x.join(' ')).join(', '));
