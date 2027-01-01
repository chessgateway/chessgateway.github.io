// Baut docs/data.json und die HTML-Seiten: node tools/build.js
const fs=require('fs'),path=require('path'),D=path.join(__dirname,'..')+path.sep,T=D+'tools/data/';
const MAIL='tripperidu@gmail.com';
const REPO='https://github.com/chessgateway/chessgateway.github.io',URL='https://chessgateway.github.io/';
const J=f=>JSON.parse(fs.readFileSync(T+f,'utf8')),names=J('names.json'),pop=J('pop.json'),cat=J('cat.json');
(async()=>{const{Chess}=await import('file:///'+(D+'docs/lib/chess.js').replace(/\\/g,'/').replace(/ /g,'%20'));
let N=0;const P=Object.entries(pop).map(([k,[n,s]])=>{N+=n;const i=k.lastIndexOf('|');return[k.slice(0,i),+k.slice(i+1),n,s]});
for(const o of cat){const R=new RegExp(o.re),c=new Chess();o.key=0;o.lname='';o.line.forEach((m,i)=>{c.move(m);const n=names[c.fen().split(' ').slice(0,4).join(' ')];if(n&&R.test(n)&&!o.key){o.key=i+1;o.lname=n}});if(!o.key){o.key=o.line.length;o.lname=o.en}
if(o.side[0]==='b')o.key=Math.max(o.key,2);
o.raw=[0,1,2,3,4].map(b=>P.filter(p=>p[1]===b&&R.test(p[0])).reduce((t,p)=>[t[0]+p[2],t[1]+(o.side[0]==='w'?p[3]:p[2]-p[3])],[0,0]))}
for(const o of cat){const S=cat.filter(q=>q.side===o.side&&(o.side!=='wx'||q.grp===o.grp));o.pop=o.raw.map(([n,s],b)=>{let a=0,z=0;for(const q of S){a+=q.raw[b][0];z+=q.raw[b][1]}const m=z/a;return{n,s:+(n?s/n:0).toFixed(3),e:+((s-m*n)/(n+300)).toFixed(4)}})}
console.log('Partien',N);if(process.argv[2])for(const o of cat)console.log(o.id.padEnd(11),o.key,o.lname.padEnd(45),o.pop.map(p=>p.n+'/'+Math.round(p.s*1000)/10).join('  '));
for(const o of cat){delete o.raw;delete o.fen;delete o.best;delete o.ideaDe;delete o.ideaEn}
// Offizielle Namen: kürzeste Zugfolge je Variante aus lichess-org/chess-openings
const G=n=>n.replace(/^Vienna Gambit/,'Vienna Game: Vienna Gambit').split(',')[0].trim(),lines={};for(const[n,p]of J('lines.json')){const g=G(n);if(!lines[g]||p.split(' ').length<lines[g].split(' ').length)lines[g]=p}
const rules=JSON.parse(fs.readFileSync(D+'tools/rules.json'));for(const o of cat)o.must=rules[o.id];
fs.writeFileSync(D+'docs/data.json',JSON.stringify({names,cat,lines}));
const out=(tpl,l,f,r)=>fs.writeFileSync(D+'docs/'+f,fs.readFileSync(D+'tools/'+tpl,'utf8').replace(/\[\[([\s\S]*?)\|\|([\s\S]*?)\]\]/g,(_,a,b)=>l?b:a).replaceAll('{{URL}}',URL).replaceAll('{{REPO}}',REPO).replaceAll('{{MAIL}}',MAIL?`<a href="mailto:${MAIL}">${MAIL}</a>`:'<a href="'+REPO+'/issues">GitHub Issues</a> '+(l?'(publicly visible)':'(öffentlich sichtbar)')).replaceAll('{{R}}',r).replaceAll('{{N}}',(Math.floor(N/1e5)/10).toLocaleString(l?'en':'de')+(l?' million':' Mio.')));
out('index.tpl.html',0,'index.html','');out('index.tpl.html',1,'en/index.html','../');out('legal.tpl.html',0,'datenschutz.html','');out('legal.tpl.html',1,'en/privacy.html','../');
fs.writeFileSync(D+'docs/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['','en/'].map(p=>`<url><loc>${URL}${p}</loc><lastmod>${new Date().toISOString().slice(0,10)}</lastmod></url>`).join('')+'</urlset>\n');fs.writeFileSync(D+'docs/robots.txt',`User-agent: *\nAllow: /\n\nSitemap: ${URL}sitemap.xml\n`);fs.writeFileSync(D+'docs/.nojekyll','')})();
