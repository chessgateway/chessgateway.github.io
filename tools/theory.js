// Baut docs/theory.json: Theorie-Stellungen (Lichess-Liste, CC0) und Erklärungen (Wikibooks "Chess Opening Theory", CC BY-SA 4.0).
// Texte werden nur gekürzt (ganze Sätze) und, wo in data/wikibooks-de.json vorhanden, übersetzt. Es wird nichts ergänzt.
const fs=require('fs'),path=require('path'),D=path.join(__dirname,'..')+path.sep,J=f=>JSON.parse(fs.readFileSync(D+'tools/data/'+f,'utf8'));
const src=fs.readFileSync(D+'docs/app.js','utf8'),hash=eval('('+src.match(/export (function hash\(s\)[^\n]*)/)[1]+')'),E=f=>f.split(' ').slice(0,4).join(' ');
function clean(t){
  // Wikitext -> Klartext des ersten Abschnitts
  t=t.replace(/\r/g,'').replace(/<!--[\s\S]*?-->/g,'').replace(/<ref[^>]*\/>/g,'').replace(/<ref[\s\S]*?<\/ref>/g,'').replace(/<(blockquote|table|gallery|math)[\s\S]*?<\/\1>/gi,'').replace(/\{\|[\s\S]*?\n\|\}/g,'');
  for(let k=0;k<8;k++)t=t.replace(/\{\{[^{}]*\}\}/g,'');
  t=t.replace(/\[\[(File|Image|Category):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]/gi,'').replace(/\[\[\/([^\]|]*?)\/?\]\]/g,'$1').replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g,'$1').replace(/\[\[([^\]]*)\]\]/g,(_,x)=>x.replace(/.*\//,'')).replace(/\[https?:\S+ ([^\]]*)\]/g,'$1').replace(/\[https?:\S+\]/g,'').replace(/'{2,}/g,'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&[mn]dash;/g,'–').replace(/&amp;/g,'&');
  const sec=t.split(/^=+[^=\n].*?=+\s*$/m).map(x=>x.trim());const hd=[...t.matchAll(/^=+\s*(.*?)\s*=+\s*$/mg)].map(m=>m[1]);
  let P=[];for(let q=0;q<sec.length&&!P.length;q++){if(q&&/theory table|references|see also|statistics|external|footnote/i.test(hd[q-1]))continue;P=sec[q].split(/\n+/).map(x=>x.replace(/\s+/g,' ').trim()).filter(x=>x.length>40&&!/^[*:#;|!{}=]/.test(x)&&!/[{}|]|displaystyle|\bstub\b|^(1\. )?[a-hNBRQKO][^ ]* [^a-z]*$|this (page|section|article|wiki|book)|contribut|template/i.test(x)&&/[.!?]["”)]*$/.test(x))}
  let out=[],n=0;for(const p of P){if(n>=300)break;let s='';for(const z of p.match(/.*?[.!?]["”)]*(?=\s+["“(]?[A-Z](?![a-h]?[1-8])|$)/g)||[]){if(n+s.length+z.length>460&&(s||out.length))break;s+=z}s=s.trim();if(s.length>30&&/[.!?]["”)]*$/.test(s)&&s.length<700){out.push(s);n+=s.length}else break}
  return out.join('\n');
}
(async()=>{const{Chess}=await import('file:///'+(D+'docs/lib/chess.js').replace(/\\/g,'/').replace(/ /g,'%20'));
const memo={'':new Chess().fen()};const walk=mv=>{let k='',f=memo[''];const r=[];for(const m of mv){k+=' '+m;if(!memo[k]){const c=new Chess(f);c.move(m);memo[k]=c.fen()}f=memo[k];r.push(f)}return r};
const book=new Set();for(const[,p]of J('lines.json'))for(const f of walk(p.split(' ')))book.add(hash(E(f)));const named=book.size;
const wb=J('wikibooks.json'),de=J('wikibooks-de.json'),T={};let skip=0;
for(const[k,[x,rev]]of Object.entries(wb)){const p=k.replace('Chess Opening Theory/',''),mv=p.split('/').map(m=>m.replace(/^\d+\.+\s*/,'').trim());let f;try{f=walk(mv.map(m=>m.replace(/[?!]+$/,'')))}catch{continue}
  const last=f.at(-1),h=hash(E(last)),t=clean(x);if(!t)continue;if(/\bmeme\b|\btroll|\bjoke\b|disrespect|\blol\b/i.test(x)||/\?$/.test(mv.at(-1))){skip++;continue}
  if(!T[h]||T[h][2].length<t.length)T[h]=[p,rev,t];for(const q of f)if(q===last)book.add(h)}
let n=0;for(const v of Object.values(T))if(de[v[0]]){v.push(de[v[0]]);n++}
if(new Set(book).size!==book.size||[...book].some(h=>h.length!==9))throw Error('hash');
fs.writeFileSync(D+'docs/theory.json',JSON.stringify({h:[...book].join(''),t:T}));console.log('Theorie-Stellungen',book.size,'(Lichess',named+')','Erklärungen',Object.keys(T).length,'deutsch',n,'ausgelassen',skip,'KB',Math.round(fs.statSync(D+'docs/theory.json').size/1024));
if(process.argv[2]){const cat=J('cat.json'),s={};for(const o of cat)for(const f of walk(o.line)){const v=T[hash(E(f))];if(v)s[v[0]]=v[2]}fs.writeFileSync(process.argv[2],JSON.stringify(s,null,0));console.log('Katalog-Texte',Object.keys(s).length,'Zeichen',Object.values(s).join('').length)}
})();
