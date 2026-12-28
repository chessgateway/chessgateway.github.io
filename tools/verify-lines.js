const fs=require('fs'),{spawn}=require('child_process'),{Chess}=require('chess.js');
// Prüft alle Varianten: npm i chess.js stockfish; TSVs nach tools/tsv/
process.chdir(__dirname);const D=require('path').join(__dirname,'..')+'/';
const names={};for(const f of 'abcde')for(const l of fs.readFileSync(`tsv/${f}.tsv`,'utf8').trim().split('\n').slice(1)){const[e,n,p]=l.split('\t');const c=new Chess();c.loadPgn(p);names[c.fen().split(' ').slice(0,4).join(' ')]=n.trim()}
fs.writeFileSync('data/names.json',JSON.stringify(names));
const cat=fs.readFileSync(D+'tools/catalog.txt','utf8').trim().split('\n').map(l=>{const p=[];let r=l;for(let i=0;i<5;i++){const k=r.indexOf('|');p.push(r.slice(0,k));r=r.slice(k+1)}const m=r.match(/^(.*)\|([\d.]+,[\d.]+,[\d.]+)\|([^|]*)\|([^|]*)\|([^|]*)$/);if(!m)throw l;const[sh,op,th]=m[2].split(',').map(Number);return{id:p[0],side:p[1],grp:p[2],de:p[3],en:p[4],re:m[1],sh,op,th,line:m[3].split(' '),ideaDe:m[4],ideaEn:m[5].trim()}});
const jobs=[];const all=Object.values(names);
for(const o of cat){const c=new Chess();let nm='',i=0;try{for(const m of o.line){c.move(m);i++;const k=names[c.fen().split(' ').slice(0,4).join(' ')];if(k)nm=k}}catch(e){console.log('ILLEGAL',o.id,o.line[i],i);continue}
const R=new RegExp(o.re);if(!R.test(nm))console.log('NAME?',o.id,'->',nm);if(!all.some(n=>R.test(n)))console.log('NO NAMES',o.id);o.fen=c.fen();const k=new Chess();let kf='';for(let q=0;q<o.line.length;q++){k.move(o.line[q]);const n=names[k.fen().split(' ').slice(0,4).join(' ')];if(n&&R.test(n)&&(o.side[0]==='w'||q>0)){kf=k.fen();break}}jobs.push({o,k:'ev',fen:o.fen});jobs.push({o,k:'evk',fen:kf||o.fen})}
const W=6;let done=0;const t=Date.now();
for(let w=0;w<W;w++){const p=spawn('node',['stockfish-19-lite-single.js'],{cwd:'../node_modules/stockfish/bin'});let cur,buf='',sc;
const nx=()=>{cur=jobs.pop();if(!cur){p.stdin.write('quit\n');p.kill();if(++done==W){fs.writeFileSync('data/cat.json',JSON.stringify(cat));console.log(cat.length,'ok',Date.now()-t,'ms');console.log(cat.map(o=>o.id+':'+(o.evk/100).toFixed(1)+'/'+(o.ev/100).toFixed(1)).join(' '))}return}p.stdin.write(`position fen ${cur.fen}\ngo movetime 2500\n`)};
p.stdout.on('data',d=>{buf+=d;let k;while((k=buf.indexOf('\n'))>=0){const l=buf.slice(0,k);buf=buf.slice(k+1);const m=l.match(/score (cp|mate) (-?\d+)/);if(m)sc=m[1]=='cp'?+m[2]:Math.sign(m[2])*9999;if(l.startsWith('bestmove')){cur.o[cur.k]=cur.fen.includes(' w ')?sc:-sc;nx()}}});p.stderr.on('data',d=>console.log('E',String(d).slice(0,200)));nx()}
