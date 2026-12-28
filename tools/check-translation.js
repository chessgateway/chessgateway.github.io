// Übernimmt Übersetzungen nur, wenn alle Züge, Felder und Absätze mit dem Original übereinstimmen.
// node tools/check-translation.js <Ordner mit en1-4.txt, de1-4.txt, ids.json>
const fs=require('fs'),D=process.argv[2]+'/',ids=JSON.parse(fs.readFileSync(D+'ids.json')),out={};let ok=0,bad=[];
const parse=f=>{const r={};for(const b of fs.readFileSync(D+f,'utf8').replace(/\r/g,'').split(/^#(?=\d+\s*$)/m).slice(1)){const l=b.split('\n').map(x=>x.trim()).filter(Boolean);r[l[0]]=l.slice(1)}return r};
const M={N:'S',B:'L',R:'T',Q:'D',K:'K'},EN=/(?<![A-Za-z])(?:([NBRQK])([a-h]?[1-8]?x?[a-h][1-8])|O-O-O|O-O|[a-h]x[a-h][1-8]|[a-h][1-8])(?![A-Za-z0-9])/g,DE=/(?<![A-Za-zÄÖÜäöüß])(?:([SLTDK])([a-h]?[1-8]?x?[a-h][1-8])|O-O-O|O-O|[a-h]x[a-h][1-8]|[a-h][1-8])(?![A-Za-z0-9])/g;
const en=t=>[...t.matchAll(EN)].map(m=>m[1]?M[m[1]]+m[2]:m[0]).sort().join(' '),de=t=>[...t.matchAll(DE)].map(m=>m[0]).sort().join(' ');
for(const i of [1,2,3,4]){if(!fs.existsSync(D+`de${i}.txt`)){console.log('fehlt',i);continue}const a=parse(`en${i}.txt`),b=parse(`de${i}.txt`);for(const k in a){const x=a[k].join('\n'),y=(b[k]||[]).join('\n');const w=!b[k]?'fehlt':a[k].length!==b[k].length?'Absätze':en(x)!==de(y)?'Züge: '+en(x)+' | '+de(y):y.length<.75*x.length||y.length>1.8*x.length?'Länge':/\b(knight|bishop|pawn|the|Ritter|Bischof)\b/.test(y)?'Wort':null;if(w)bad.push(k+' '+w.slice(0,160));else{out[ids[k]]=y;ok++}}}
fs.writeFileSync(__dirname+'/data/wikibooks-de.json',JSON.stringify(out));console.log('übernommen',ok,'abgelehnt',bad.length);bad.slice(0,25).forEach(x=>console.log(' ',x));
