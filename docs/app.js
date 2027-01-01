import { Chess } from './lib/chess.js';
const DE = document.documentElement.lang === 'de', L = (d, e) => DE ? d : e;
const $ = s => document.querySelector(s), ROOT = new URL('.', import.meta.url).href;
const el = (t, c, x, ...k) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; n.append(...k); return n; };
const nf = (x, d = 0) => x.toLocaleString(DE ? 'de-DE' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (x, d = 0) => { const r = +x.toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '±') + nf(Math.abs(r), d); };
const pct = x => nf(100 * x) + ' %';
const san = s => DE ? s.replace(/[NBRQ]/g, c => ({ N: 'S', B: 'L', R: 'T', Q: 'D' })[c]) : s;
const epd = f => f.split(' ').slice(0, 4).join(' ');
const nm = o => DE ? o.de : o.en;
const TABS = [['w', L('Weiß', 'White')], ['wx', L('Weiß gegen Sizilianisch & Co.', 'White vs Sicilian & co.')], ['b4', L('Schwarz gegen 1.e4', 'Black vs 1.e4')], ['bd', L('Schwarz gegen 1.d4', 'Black vs 1.d4')]];
const REPLY = { sic: ['c5'], fr: ['e6'], ck: ['c6'], sc: ['d5'], pi: ['d6', 'g6'], e4: ['e5'] };
let DATA, raw = null, run = 0, tab = 'w', S = null, sf = null;

/* ---------- Daten laden ---------- */
/* "name" = gewählte Seite, "lichess:name" = Lichess; Profil-Links legen die Seite selbst fest. */
export function parseUser(s, site = 'chesscom') {
  s = s.trim(); const l = s.match(/^lichess:([\w-]{2,30})$/i) || s.match(/lichess\.org\/@\/([\w-]{2,30})/i); if (l) return { site: 'lichess', user: l[1].toLowerCase() };
  const m = s.match(/chess\.com\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?(?:member|stats\/(?:live|daily)\/[^/]+|games\/archive|players)\/([\w-]+)/i);
  const u = m ? m[1] : s.replace(/^@/, ''); return /^[\w-]{2,30}$/.test(u) ? { site: m ? 'chesscom' : site, user: u.toLowerCase() } : null;
}
const siteName = s => s === 'lichess' ? 'Lichess' : 'Chess.com';
const E = {
  down: s => L(`${s} ist gerade nicht erreichbar. Bitte später noch einmal versuchen.`, `${s} cannot be reached right now. Please try again later.`),
  none: s => L(`Dieses Profil gibt es auf ${s} nicht. Stimmt der Name?`, `There is no such profile on ${s}. Is the name right?`),
  busy: s => L(`${s} nimmt gerade keine Anfragen an. Bitte in einer Minute noch einmal versuchen.`, `${s} is not accepting requests right now. Please try again in a minute.`)
};
const fail = m => Object.assign(new Error(m), { user: true });
async function get(u) {
  for (let i = 0; ; i++) {
    let r; try { r = await fetch(u, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30000) }); } catch { if (i < 2) { await new Promise(f => setTimeout(f, 1200)); continue; } throw fail(E.down('Chess.com')); }
    if (r.ok) return r.json();
    if (r.status === 404 || r.status === 410) throw fail(E.none('Chess.com'));
    if (i >= 2) throw fail(E.busy('Chess.com'));
    await new Promise(f => setTimeout(f, 2500));
  }
}
const say = (m, p) => { $('#status').textContent = m; $('#bar').hidden = p == null; if (p != null) $('#bar').value = p; };
const DRAW = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];
export const movesOf = pgn => pgn.slice(pgn.lastIndexOf(']\n\n') + 1).replace(/\{[^}]*\}/g, '').replace(/\([^)]*\)|\$\d+/g, '').split(/\s+/).map(t => t.replace(/^\d+\.+/, '').replace(/[!?]+$/, '')).filter(t => /^[a-hKQRBNO]/.test(t));

async function load(user, my) {
  const ar = (await get(`https://api.chess.com/pub/player/${user}/games/archives`)).archives || [];
  const list = ar.slice(-12).reverse(), out = [];
  for (let i = 0; i < list.length; i++) {
    say(L(`Partien werden geladen (Monat ${i + 1} von ${list.length})`, `Loading games (month ${i + 1} of ${list.length})`), i / list.length * .6);
    const g = (await get(list[i])).games || []; if (my !== run) return null;
    out.push(...g.filter(x => x.rules === 'chess' && x.rated && x.pgn && !/\[SetUp "1"\]/.test(x.pgn)).reverse());
    if (out.length > 4000) break;
  }
  return out;
}
/* Lichess liefert eine Partie pro Zeile (ohne Anmeldung etwa 25 pro Sekunde); hier in die Form von Chess.com gebracht. */
const LMAX = 1000;
export function fromLichess(g) {
  if (g.variant !== 'standard' || !g.moves || ['created', 'started', 'aborted', 'noStart', 'unknownFinish'].includes(g.status)) return null;
  const c = g.clock, d = g.daysPerTurn, est = c && c.initial + 40 * c.increment; if (!c && !d) return null;
  const P = k => { const p = g.players[k]; return { username: p.user?.name || '?', rating: p.rating, result: g.winner === k ? 'win' : g.winner ? 'lose' : 'agreed' }; };
  const white = P('white'), black = P('black'); if (!white.rating || !black.rating) return null;
  return { white, black, moves: g.moves.split(' '), url: 'https://lichess.org/' + g.id, end_time: Math.floor(g.lastMoveAt / 1000), time_class: d ? 'daily' : est < 180 ? 'bullet' : est < 600 ? 'blitz' : 'rapid', time_control: d ? '1/' + d * 86400 : c.initial + (c.increment ? '+' + c.increment : '') };
}
async function loadLichess(user, my) {
  const ctl = new AbortController(), out = []; let n = 0, buf = '', timer;
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 30000); };
  const add = l => { if (!l.trim()) return; n++; const g = fromLichess(JSON.parse(l)); if (g) out.push(g); };
  try {
    wait(); say(L('Partien werden von Lichess geladen', 'Loading games from Lichess'), 0);
    const r = await fetch(`https://lichess.org/api/games/user/${user}?max=${LMAX}&rated=true&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence`, { headers: { Accept: 'application/x-ndjson' }, referrerPolicy: 'no-referrer', signal: ctl.signal });
    if (r.status === 404) throw fail(E.none('Lichess')); if (!r.ok) throw fail(E.busy('Lichess'));
    const rd = r.body.getReader(), dec = new TextDecoder();
    for (;;) {
      const { done, value } = await rd.read(); if (my !== run) { ctl.abort(); return null; } if (done) break;
      wait(); buf += dec.decode(value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop(); ls.forEach(add);
      say(L(`Partien werden von Lichess geladen (${nf(n)}, höchstens ${nf(LMAX)})`, `Loading games from Lichess (${nf(n)}, at most ${nf(LMAX)})`), n / LMAX * .6);
    }
    add(buf); return out;
  } catch (e) { if (my !== run) return null; throw e.user ? e : fail(E.down('Lichess')); } finally { clearTimeout(timer); }
}
/* Zugfolgen teilen sich einen Baum, damit jede Stellung nur einmal berechnet wird. */
const tree = { f: new Chess().fen(), k: {} };
function walk(moves) {
  let n = tree; const path = [];
  for (const m of moves.slice(0, 24)) {
    if (!n.k[m]) { let c; try { c = new Chess(n.f); c.move(m); } catch { break; } const f = c.fen(); n.k[m] = { f, e: epd(f), k: {} }; n.k[m].n = DATA.names[n.k[m].e]; }
    n = n.k[m]; path.push(n);
  }
  return path;
}
/* Pflichtzüge: Ein Eintrag gilt nur, wenn diese Züge wirklich gespielt wurden. */
const bare = m => m.replace(/[+#]/g, '').replace(/^([NBRQK])[a-h1-8]?x?([a-h][1-8])$/, '$1$2').replace(/^[a-h]x/, '');
function fits(o, mv) { const b = mv.slice(0, 24).map(bare); return o.must.every((s, c) => s.split(' ').filter(Boolean).every(m => b.some((x, i) => i % 2 === c && x === m))); }
/* Offizieller Lichess-Name ohne Untervariante; 3.f4 in der Wiener Partie ist immer das Gambit. */
export function groupOf(name, mv) {
  if (/^Vienna Gambit/.test(name) || (/^Vienna Game/.test(name) && mv[0] === 'e4' && mv[2] === 'Nc3' && mv[4] === 'f4')) return 'Vienna Game: Vienna Gambit';
  return name.split(',')[0].trim();
}
async function prepare(games, user, my) {
  const res = [];
  for (let i = 0; i < games.length; i++) {
    if (i % 60 === 0) { say(L('Eröffnungen werden erkannt', 'Recognising openings'), .6 + .4 * i / games.length); await new Promise(f => setTimeout(f)); if (my !== run) return null; }
    const g = games[i], w = g.white.username.toLowerCase() === user, me = w ? g.white : g.black, op = w ? g.black : g.white;
    const mv = g.moves || movesOf(g.pgn); if (mv.length < 6) continue;
    const path = walk(mv); let name = ''; for (const p of path) if (p.n && !(name && mv[0] !== 'Nf3' && /^Zukertort/.test(p.n))) name = p.n; // 1.e4 d5 2.Nf3 bleibt Skandinavisch
    const side = w ? (mv[0] === 'e4' && mv[1] !== 'e5' ? 'wx' : 'w') : mv[0] === 'e4' ? 'b4' : mv[0] === 'd4' ? 'bd' : 'bo';
    res.push({ w, side, mv, path, name, grp: groupOf(name, mv), url: /^https:\/\/(www\.chess\.com|lichess\.org)\//.test(g.url) ? g.url : null, t: g.end_time, tc: g.time_class, ctl: g.time_control, me: me.rating, op: op.username, opr: op.rating, s: me.result === 'win' ? 1 : DRAW.includes(me.result) ? .5 : 0, x: 1 / (1 + 10 ** ((op.rating - me.rating) / 400)), ids: DATA.cat.filter(o => o.side[0] === (w ? 'w' : 'b') && (w ? true : o.side === side) && o.rx.test(name) && fits(o, mv)).map(o => o.id) });
  }
  return res;
}

/* ---------- Auswertung ---------- */
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function solve(A, b) { const n = b.length; A = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k]; } return A.map((r, i) => r[n] / r[i]); }
/* Bewertung in Bauerneinheiten -> Gewinnchance (Formel von Lichess) */
const winp = cp => 1 / (1 + Math.exp(-.00368208 * clamp(cp, -1000, 1000)));
const NOFRESH = ['d5qp', 'nf6qp', 'e5', 'pircw', 'scandiw'], PLAIN = NOFRESH;
function groupRows(G) {
  const m = {}, min = G.length < 200 ? 4 : 8; for (const g of G) if (g.grp && DATA.lines[g.grp]) (m[g.side + '|' + g.grp] ??= []).push(g);
  return Object.entries(m).filter(([, a]) => a.length >= min).map(([id, a]) => {
    const [side, name] = id.split('|'), cnt = {}; a.forEach(g => g.ids.forEach(i => cnt[i] = (cnt[i] || 0) + 1));
    const c = DATA.cat.filter(o => cnt[o.id] >= .8 * a.length).sort((x, y) => cnt[x.id] - cnt[y.id] || x.must.join().length - y.must.join().length).at(-1), same = c && !PLAIN.includes(c.id) && groupOf(c.lname, c.line) === name;
    const base = DATA.lines[name].split(' '), end = new Chess(); base.forEach(x => end.move(x)); let line = base, key = base.length, full = false;
    if (same) { line = c.line; key = c.key; full = true; }
    else if (c) { const t = new Chess(); for (let i = 0; i < c.line.length; i++) { t.move(c.line[i]); if (epd(t.fen()) === epd(end.fen())) { line = c.line; key = i + 1; full = true; break; } } }
    const n = a.length; return { id, name, a, n, o: { side: a[0].w ? 'w' : 'b', tab: side, de: same ? c.de : name, en: same ? c.en : name, lname: name, line, key, full, sh: c?.sh, th: c?.th, fam: same || !c ? null : c, ev: full ? c.ev : null }, perf: sum(a, g => g.r) / (n + 12), sc: sum(a, g => g.s) / n, ex: sum(a, g => g.x) / n };
  });
}
/* Reihenfolge: 65 % Stockfish (Stellungen nach 10 Zügen), 35 % Ergebnisse. Ohne Stockfish vorläufig nur Ergebnisse. */
function rank(S) {
  const m = {}; for (const w of [true, false]) { const e = S.groups.filter(r => r.ev && r.a[0].w === w); m[w] = sum(e, r => sum(r.ev, winp)) / (sum(e, r => r.ev.length) || 1); }
  for (const r of S.groups) { r.eng = r.ev ? sum(r.ev, x => winp(x) - m[r.a[0].w]) / (r.ev.length + 4) : null; r.score = r.eng == null ? r.perf : .65 * r.eng + .35 * r.perf; }
  const done = S.groups.some(r => r.ev), pool = done ? S.groups.filter(r => r.ev) : S.groups;
  for (const [t] of TABS) S.tabs[t].build = pool.filter(r => r.o.tab === t && r.score > 0 && r.perf > -.01).sort((a, b) => b.score - a.score);
  S.weak = pool.filter(r => r.score < -.01).sort((a, b) => a.score - b.score).slice(0, 5); S.done = done; return S;
}
export function analyse(G) {
  const mean = {}; for (const c of [true, false]) { const a = G.filter(g => g.w === c); mean[c] = sum(a, g => g.s - g.x) / (a.length + 20); }
  G.forEach(g => g.r = g.s - g.x - mean[g.w]);
  const cnt = {}; G.forEach(g => cnt[g.tc] = (cnt[g.tc] || 0) + 1); const main = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  const ra = G.filter(g => g.tc === main).sort((a, b) => b.t - a.t).slice(0, 40).map(g => g.me).sort((a, b) => a - b), rating = ra[ra.length >> 1];
  const band = rating < 1000 ? 0 : rating < 1350 ? 1 : rating < 1700 ? 2 : rating < 2050 ? 3 : 4, level = clamp((rating - 400) / 1700, .2, 1);
  const by = Object.fromEntries(DATA.cat.map(o => [o.id, o])), fx = o => [o.sh - .5, o.op - .5, o.th - .5];
  const A = [0, 1, 2].map(i => [0, 1, 2].map(j => i === j ? 15 : 0)), B = [0, 0, 0], sty = { hi: [], lo: [] };
  for (const g of G) { const o = by[g.ids.at(-1)]; if (!o) continue; const f = fx(o); for (let i = 0; i < 3; i++) { B[i] += f[i] * g.r; for (let j = 0; j < 3; j++) A[i][j] += f[i] * f[j]; } if (o.sh >= .6) sty.hi.push(g.r); if (o.sh <= .4) sty.lo.push(g.r); }
  const W = solve(A, B), e4 = G.filter(g => g.w && g.mv[0] === 'e4');
  const share = grp => (e4.filter(g => REPLY[grp].includes(g.mv[1])).length + 20 * ({ e4: .4, sic: .22, fr: .1, ck: .1, sc: .08, pi: .06 })[grp]) / (e4.length + 20);
  const rows = DATA.cat.map(o => {
    const a = G.filter(g => g.ids.includes(o.id)), n = a.length, perf = sum(a, g => g.r) / (n + 12), sc = n ? sum(a, g => g.s) / n : 0, ex = n ? sum(a, g => g.x) / n : 0;
    const pop = o.pop[band], fit = clamp(fx(o).reduce((t, f, i) => t + f * W[i], 0), -.06, .06), over = Math.max(0, o.th - level), rc = REPLY[o.grp] ? share(o.grp) : 1;
    return { o, a, n, perf, sc, ex, pop, fit, over, rc, id: o.id };
  });
  const soll = {}; for (const [t] of TABS) { const a = DATA.cat.filter(o => o.side === t); soll[t] = sum(a, o => winp((t[0] === 'w' ? 1 : -1) * o.evk)) / a.length; }
  for (const r of rows) { const kin = rows.filter(q => q.o.grp === r.o.grp && q.o.side === r.o.side && q !== r && q.n >= 15 && q.perf > .02); r.kin = kin.length > 0 && r.n < 5; r.nw = .65 * (winp((r.o.side[0] === 'w' ? 1 : -1) * r.o.evk) - soll[r.o.side]) + .35 * (r.pop.e + r.fit - .12 * r.over + (r.kin ? .015 : 0) - .03 * (1 - r.rc)); }
  const tabs = {};
  for (const [t] of TABS) {
    const R = rows.filter(r => r.o.side === t), tot = G.filter(g => t === 'w' ? g.w : g.side === t).length, few = Math.max(5, .03 * tot);
    const build = [];
    const seen = {}, cand = R.filter(r => r.n < few && !NOFRESH.includes(r.id)).sort((a, b) => b.nw - a.nw), first = [], rest = [];
    for (const r of cand) (seen[r.o.grp] && t !== 'bd' ? rest : first).push(r), seen[r.o.grp] = 1;
    tabs[t] = { tot, build, fresh: [...first, ...rest].filter(r => r.pop.n >= 150) };
  }
  const avg = a => a.length >= 30 ? sum(a, x => x) / a.length : null;
  return rank({ G, main, rating, band, tabs, groups: groupRows(G), weak: [], sharp: [avg(sty.hi), avg(sty.lo)], rows });
}

/* ---------- Brett ---------- */
function board(fen, flip, marks = {}, act = null) {
  const b = el('div', 'board'), rows = fen.split(' ')[0].split('/').map(r => r.replace(/\d/g, d => ' '.repeat(d)));
  b.setAttribute('role', act ? 'group' : 'img'); if (act) b.classList.add('live'); b.setAttribute('aria-label', L('Schachbrett, Stellung ', 'Chess board, position ') + fen.split(' ')[0]);
  for (let i = 0; i < 64; i++) {
    const k = flip ? 63 - i : i, y = k >> 3, x = k & 7, p = rows[y][x], sq = 'abcdefgh'[x] + (8 - y), c = el(act ? 'button' : 'div', ((x + y) % 2 ? 'dk' : 'lt') + (marks[sq] ? ' ' + marks[sq] : ''));
    if (p !== ' ') { const im = el('img'); im.src = `${ROOT}pieces/${p === p.toUpperCase() ? 'w' : 'b'}${p.toUpperCase()}.svg`; im.alt = ''; im.draggable = false; c.append(im); }
    if (i % 8 === 0) c.append(el('i', 'rk', 8 - y)); if (i > 55) c.append(el('i', 'fl', 'abcdefgh'[x]));
    c.dataset.sq = sq; if (act) { c.type = 'button'; c.setAttribute('aria-label', sq + (p === ' ' ? '' : ' ' + p)); }
    b.append(c);
  }
  if (act) act(b);
  return b;
}
const stage = $('#stage'), narrow = matchMedia('(max-width: 860px)'); let step = null, picked = null;
const link = (h, t) => { const a = el('a', '', t); a.href = h; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.getAttribute?.('role') === 'tab';
document.addEventListener('keydown', e => { if (step && !typing(e) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); } });
function place() { if (narrow.matches) { if (picked?.isConnected) picked.after(stage); stage.hidden = !picked; } else { $('#split').prepend(stage); stage.hidden = false; } }
narrow.addEventListener('change', place);
/* Zeigt etwas auf dem festen Brett; am Handy klappt es unter der gewählten Zeile auf. */
function pick(row, title, ...nodes) {
  if (S && !row?.rec) S.sel = null;
  endPlay();
  document.querySelectorAll('.row.on').forEach(r => { r.classList.remove('on'); r.setAttribute('aria-expanded', 'false'); });
  if (narrow.matches && row && row === picked) { picked = null; step = null; place(); return false; }
  picked = row; if (row) { row.classList.add('on'); row.setAttribute('aria-expanded', 'true'); }
  stage.replaceChildren(...nodes.slice(0, 1), el('h2', '', title), ...nodes.slice(1)); place(); stage.scrollTop = 0; return true;
}
function gameList(a) {
  const u = a.filter(g => g.url), won = u.filter(g => g.s === 1).sort((x, y) => y.opr - x.opr).slice(0, 3), lost = u.filter(g => g.s === 0).sort((x, y) => x.opr - y.opr).slice(0, 3), box = el('div', 'two');
  for (const [h, l] of [[L('Gut gelaufen', 'Went well'), won], [L('Noch mal anschauen', 'Worth a second look'), lost]]) if (l.length) { const ul = el('ul'); l.forEach(g => ul.append(el('li', '', null, link(g.url, `${g.op} (${g.opr})`), ' ' + new Date(g.t * 1000).toLocaleDateString(DE ? 'de-DE' : 'en-GB')))); box.append(el('div', '', null, el('h3', '', h), ul)); }
  return box;
}
/* ---------- Theorie, Erklärungen, Bewertungsleiste ---------- */
/* Theorie = Stellungen aus der Lichess-Liste und aus Wikibooks. Erklärungen stammen nur aus Wikibooks, nichts wird ergänzt. */
let TH = null, he = null, chain = Promise.resolve(); const EC = new Map();
const thReady = fetch(ROOT + 'theory.json').then(r => r.json()).then(t => { TH = { h: new Set(t.h.match(/.{9}/g)), t: t.t }; }).catch(() => {});
export function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (131071 & b) + (a >>> 0)).toString(36).padStart(10, '0').slice(-9); }
const isBook = fen => !!TH?.h.has(hash(epd(fen)));
/* Bewertung aus Sicht von Weiß; veraltete Anfragen werden übersprungen */
function evalFen(fen, want = () => true) {
  if (EC.has(fen)) return Promise.resolve(EC.get(fen));
  const p = chain.then(async () => {
    if (EC.has(fen)) return EC.get(fen); if (!want()) return null;
    he ??= engine(); try { await he.ok; } catch (e) { he?.stop(); he = null; throw e; }
    const r = await he.ev(fen, 'go depth 15 movetime 1500'); if (!r) return null; const v = { cp: fen.split(' ')[1] === 'w' ? r.cp : -r.cp, best: r.best }; EC.set(fen, v); return v;
  });
  chain = p.catch(() => {}); return p;
}
function evalBar(flip) {
  const fill = el('span', 'evf'), num = el('span', 'evn', '…'), e = el('div', 'evb' + (flip ? ' flip' : ''), null, fill, num); let cur = null; e.setAttribute('role', 'img');
  return { el: e, set(fen) {
    cur = fen; evalFen(fen, () => cur === fen).then(v => {
      if (!v || cur !== fen) return; const m = Math.abs(v.cp) >= 2000, t = m ? (v.cp > 0 ? '+M' : '−M') : sg(v.cp / 100, 1); fill.style.height = 100 * winp(v.cp) + '%'; num.textContent = t; num.classList.toggle('low', v.cp < 0);
      e.setAttribute('aria-label', L(`Bewertung von Stockfish: ${t} aus Sicht von Weiß`, `Stockfish evaluation: ${t} from White’s side`));
    }).catch(() => { num.textContent = '–'; });
  } };
}
/* Erklärung zur Stellung nach einem Zug, oder nichts */
function explain(fen, label) {
  if (!TH || !isBook(fen)) return null; const k = hash(epd(fen)), t = TH.t[k], name = DATA?.names[epd(fen)], box = el('div', 'exp', null, el('b', '', label + (name ? ': ' + name : '')));
  if (!t) { box.append(el('p', 'mut', L('Theoriezug. Dazu gibt es in der freien Quelle keine Erklärung.', 'Theory move. The free source has no explanation for it.'))); return box; }
  const [page, rev, en, de] = t, own = DE && de; (own || en).split('\n').forEach(x => { const p = el('p', '', x); if (DE && !own) p.lang = 'en'; box.append(p); });
  const a = link('https://en.wikibooks.org/w/index.php?title=' + encodeURIComponent('Chess_Opening_Theory/' + page.replace(/ /g, '_')) + '&oldid=' + rev, 'Wikibooks'); box.append(el('p', 'src', null, own ? 'Quelle, übersetzt und gekürzt: ' : L('Quelle, englischer Originaltext, gekürzt: ', 'Source, shortened: '), a, ', CC BY-SA 4.0')); return box;
}
const plyLabel = (i, m) => `${(i >> 1) + 1}${i % 2 ? '…' : '.'} ${san(m)}`;

/* Zugfolge zum Durchklicken; at = Startstellung, marks = Felder der Endstellung */
function player(line, flip, at, marks, train = () => [line, 0]) {
  const c = new Chess(), pos = [{ f: c.fen(), m: {} }]; for (const m of line) { const v = c.move(m); pos.push({ f: c.fen(), m: { [v.from]: 'hl', [v.to]: 'hl' } }); }
  if (marks) pos.at(-1).m = marks;
  let i = at; const bw = el('div'), mv = el('div', 'moves'), btn = [], nav = el('div', 'nav'), note = el('div', 'note2'), under = el('div', '', null, mv, note), bar = evalBar(flip), bdrow = el('div', 'bdrow', null, bar.el, bw);
  line.forEach((m, k) => { if (k % 2 === 0) mv.append(el('span', '', k / 2 + 1 + '.')); const b = el('button', '', san(m)); b.onclick = () => { i = k + 1; draw(); }; btn.push(b); mv.append(b); });
  const B = (t, a, f) => { const b = el('button', '', t); b.setAttribute('aria-label', a); b.onclick = f; nav.append(b); return b; };
  const go = d => { i = clamp(i + d, 0, pos.length - 1); draw(); };
  const b0 = B('«', L('Zum Anfang', 'To start'), () => go(-99)), b1 = B('‹', L('Zug zurück', 'Previous move'), () => go(-1)), b2 = B('›', L('Nächster Zug', 'Next move'), () => go(1)), b3 = B('»', L('Zum Ende', 'To end'), () => go(99));
  function text() {
    btn.forEach((b, k) => b.classList.toggle('bk', isBook(pos[k + 1].f))); note.replaceChildren(); if (!i || !TH) return;
    const e = explain(pos[i].f, plyLabel(i - 1, line[i - 1])); note.append(e || el('p', 'mut', L('Hier endet die Theorie aus den freien Quellen. Deshalb gibt es keine Erklärung mehr.', 'Theory from the free sources ends here, so there is no explanation any more.')));
  }
  function draw() { bw.replaceChildren(board(pos[i].f, flip, pos[i].m)); bar.set(pos[i].f); btn.forEach((b, k) => b.classList.toggle('on', k === i - 1)); b0.disabled = b1.disabled = !i; b2.disabled = b3.disabled = i === pos.length - 1; text(); }
  const top = el('div', 'bd'), pb = el('button', 'play', L('Selbst spielen', 'Play it yourself')); pb.onclick = () => { under.hidden = true; const st = step; step = null; play(top, ...train(i), flip, () => { under.hidden = false; step = st; top.replaceChildren(bdrow, nav, pb); bar.set(pos[i].f); pb.focus(); }); };
  top.append(bdrow, nav, pb); draw(); if (!TH) thReady.then(text); return { top, mv: under, go };
}

/* ---------- Selbst spielen ---------- */
let pe = null, pg = 0, hn = 0;
function endPlay() { pg++; pe?.stop(); pe = null; }
/* Fehlergrenzen wie bei Lichess: Verlust an Gewinnchance ab 5, 10 und 15 Prozentpunkten */
const KIND = {
  book: ['✓', 'vk', 'Theoriezug', 'Theory move'], good: ['✓', 'vk', 'Guter Zug', 'Good move'], fine: ['', 'vk', 'Spielbar', 'Playable'],
  inacc: ['?!', 'vs', 'Ungenau', 'Inaccuracy'], mist: ['?', 'vx', 'Falscher Zug', 'Wrong move'], blun: ['??', 'vx', 'Grober Fehler', 'Blunder']
};
export function verdict(loss, book) { return loss >= .15 ? 'blun' : loss >= .10 ? 'mist' : book ? 'book' : loss >= .05 ? 'inacc' : loss >= .02 ? 'fine' : 'good'; }
function play(host, line, from, flip, back) {
  endPlay(); const my = pg, c = new Chess(), t = new Chess(); line.forEach(m => t.move(m)); const trained = t.history(), me = flip ? 'b' : 'w', skill = clamp(Math.round(((S?.rating || 1200) - 900) / 100), 0, 20);
  trained.slice(0, from).forEach(m => c.move(m)); let sel = null, busy = false, hint = null, hold = false, tk = 0; const V = {}, fens = [c.fen()]; { const u = new Chess(); fens[0] = u.fen(); trained.slice(0, from).forEach(m => { u.move(m); fens.push(u.fen()); }); }
  const bw = el('div'), bar = evalBar(flip), msg = el('p', 'msg'), nav = el('div', 'nav txt'), list = el('div', 'moves plist'), ex = el('div', 'note2'), B = (x, f, k) => { const b = el('button', k || '', x); b.type = 'button'; b.onclick = f; nav.append(b); return b; };
  msg.setAttribute('role', 'status');
  const len = () => c.history().length, next = () => { const h = c.history(); return h.length < trained.length && h.every((m, i) => m === trained[i]) ? trained[h.length] : null; };
  const say = (x, k = '') => { msg.textContent = x; msg.className = 'msg ' + k; }, mine = () => c.turn() === me && !c.isGameOver(), live = k => my === pg && k === tk;
  const mySide = cp => winp(me === 'w' ? cp : -cp), fail = () => say(L('Stockfish läuft in diesem Browser nicht. Züge lassen sich deshalb nicht bewerten.', 'Stockfish does not run in this browser, so moves cannot be rated.'));
  const bu = B(L('‹ Zug zurück', '‹ Take back'), () => { if (len() <= from) return; tk++; busy = hold = false; hint = sel = null; do { c.undo(); delete V[len()]; fens.pop(); } while (len() > from && c.turn() !== me); say(L('Zug zurückgenommen. Du bist am Zug.', 'Move taken back. Your move.')); draw(); if (c.turn() !== me) reply(); }, 'undo');
  const bw2 = B(L('Trotzdem weiter', 'Play on anyway'), () => { if (!hold) return; hold = false; if (!over()) reply(); else draw(); });
  const bt = B(L('Tipp', 'Hint'), async () => {
    if (!can()) return; let v; const n = next(), k = tk;
    if (n) v = new Chess(c.fen()).move(n); else { busy = true; draw(); try { const r = await evalFen(c.fen()); if (!live(k)) return; if (r?.best) v = new Chess(c.fen()).move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }); } catch { if (live(k)) fail(); } if (!live(k)) return; busy = false; }
    if (v) { hint = { [v.from]: 'good', [v.to]: 'good' }; say(L(`Tipp: ${san(v.san)}`, `Hint: ${v.san}`)); } draw();
  });
  B(L('Neu starten', 'Restart'), () => play(host, line, from, flip, back)); B(L('Beenden', 'Exit'), () => { endPlay(); back(); });
  function over() {
    if (!c.isGameOver()) return false;
    say(c.isCheckmate() ? (c.turn() === me ? L('Matt. Stockfish gewinnt.', 'Checkmate. Stockfish wins.') : L('Matt. Du gewinnst!', 'Checkmate. You win!')) : L('Remis.', 'Draw.')); return true;
  }
  async function reply(note = '', cls = '') {
    const k = ++tk; busy = true; draw();
    try {
      await new Promise(f => setTimeout(f, 300)); if (!live(k)) return; const n = next(), inBook = isBook(c.fen()); let v;
      if (n) v = c.move(n);
      else { let r; if (inBook) r = await evalFen(c.fen()); else { if (!pe) pe = engine(); await pe.ok; if (!live(k)) return; pe.opt('Skill Level', skill); r = await pe.ev(c.fen(), 'go movetime 400'); } if (!live(k) || !r?.best) return; v = c.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }); }
      fens.push(c.fen()); busy = false; if (over()) return draw();
      const end = inBook && !isBook(c.fen()) ? L(' Hier endet die Theorie. Ab jetzt bewertet nur noch Stockfish.', ' Theory ends here. From now on only Stockfish rates the moves.') : '';
      say((note ? note + ' ' : '') + L(`Gegner: ${san(v.san)}. Du bist am Zug.`, `Opponent: ${v.san}. Your move.`) + end, cls);
    } catch { if (!live(k)) return; busy = false; fail(); }
    draw();
  }
  async function judge(v, n, before, after, k) {
    let kind, a, b; const book = isBook(after); await thReady;
    try { a = await evalFen(before); b = await evalFen(after); } catch { a = null; } if (!live(k)) return;
    if (!a || !b) { busy = false; V[len() - 1] = book ? 'book' : null; if (book) return over() ? draw() : reply(L('Theoriezug.', 'Theory move.')); fail(); hold = true; return draw(); }
    const same = a.best && a.best.slice(0, 4) === v.from + v.to, loss = same ? 0 : mySide(a.cp) - mySide(b.cp); kind = verdict(loss, isBook(after)); V[len() - 1] = kind; busy = false;
    const wv = x => Math.abs(x) >= 2000 ? (x > 0 ? '+M' : '−M') : sg(x / 100, 1), K = KIND[kind], best = a.best ? new Chess(before).move({ from: a.best.slice(0, 2), to: a.best.slice(2, 4), promotion: a.best[4] }).san : null;
    let x = `${san(v.san)}: ${DE ? K[2] : K[3]}.`; const bad = ['inacc', 'mist', 'blun'].includes(kind);
    if (bad) {
      if (isBook(after)) x += L(' Der Zug kommt in der Theorie vor, Stockfish hält ihn aber für schlecht.', ' The move is known in theory, but Stockfish considers it bad.');
      x += L(` Bewertung: ${wv(a.cp)} → ${wv(b.cp)}.`, ` Evaluation: ${wv(a.cp)} → ${wv(b.cp)}.`); if (n) { const u = new Chess(before); u.move(n); x += isBook(u.fen()) ? L(` Theorie ist hier ${san(n)}.`, ` Theory here is ${n}.`) : L(` Die geübte Variante spielt ${san(n)}.`, ` The training line plays ${n}.`); } if (best && best !== n) x += L(` Stockfish spielt ${san(best)}.`, ` Stockfish plays ${best}.`);
    } else if (n && v.san !== n) x += L(` Die geübte Variante geht mit ${san(n)} weiter.`, ` The line you are training continues with ${n}.`);
    if (isBook(before) && !isBook(after)) x += bad ? '' : L(' Die Theorie aus den Quellen endet hier, ab jetzt bewertet nur noch Stockfish.', ' Theory from the sources ends here, from now on only Stockfish rates the moves.');
    if (over()) return draw(); if (bad) { hold = true; say(x, K[1]); return draw(); } reply(x, K[1]);
  }
  function tryMove(p, q) {
    const n = next(), before = c.fen(); let v; try { v = c.move({ from: p, to: q, promotion: 'q' }); } catch { return false; }
    const k = ++tk; fens.push(c.fen()); sel = hint = null; busy = true; say(L(`${san(v.san)} wird geprüft …`, `Checking ${v.san} …`)); draw(); judge(v, n, before, c.fen(), k); return true;
  }
  const own = q => c.get(q)?.color === me, can = () => !busy && !hold && mine();
  function tap(q) { if (!can()) return; if (sel && sel !== q && tryMove(sel, q)) return; sel = own(q) && sel !== q ? q : null; draw(); }
  function wire(b) {
    b.onclick = e => { if (e.detail === 0) { const q = e.target.closest('[data-sq]')?.dataset.sq; if (q) { tap(q); bw.querySelector(`[data-sq=${q}]`)?.focus(); } } };
    b.onpointerdown = e => {
      const cell = e.target.closest('[data-sq]'); if (!cell || e.button || !can()) return; e.preventDefault(); const q = cell.dataset.sq;
      if (!own(q)) return tap(q);
      const was = sel === q; sel = q; draw(); const im = bw.querySelector(`[data-sq=${q}] img`), x0 = e.clientX, y0 = e.clientY; let moved = false; im.classList.add('drag');
      const mv = ev => { if (ev.pointerId !== e.pointerId) return; if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 5) moved = true; if (moved) im.style.transform = `translate(${ev.clientX - x0}px,${ev.clientY - y0}px)`; };
      const off = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); };
      const cancel = () => { off(); if (my === pg) draw(); };
      const up = ev => { if (ev.pointerId !== e.pointerId) return; off(); if (my !== pg) return; const to = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-sq]')?.dataset.sq; if (moved && to && to !== q && can() && tryMove(q, to)) return; if (!moved && was) sel = null; draw(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
    };
  }
  function draw() {
    const m = {}, H = c.history({ verbose: true }), h = H.at(-1), kd = V[H.length - 1]; if (h) m[h.from] = m[h.to] = kd ? KIND[kd][1] : 'hl'; Object.assign(m, hint || {});
    if (sel) { m[sel] = 'hl'; c.moves({ square: sel, verbose: true }).forEach(v => m[v.to] = (m[v.to] ? m[v.to] + ' ' : '') + 'to'); }
    bw.replaceChildren(board(c.fen(), flip, m, wire)); if (h && kd && KIND[kd][0]) bw.querySelector(`[data-sq=${h.to}]`).append(el('span', 'gly ' + KIND[kd][1], KIND[kd][0]));
    bar.set(c.fen()); bu.disabled = len() <= from; bw2.hidden = !hold; bt.disabled = !can(); bu.classList.toggle('hot', hold);
    list.replaceChildren(...H.flatMap((x, i) => { const z = V[i], s = el('span', 'pm ' + (z ? KIND[z][1] : ''), san(x.san) + (z && ['?!', '?', '??'].includes(KIND[z][0]) ? KIND[z][0] : '')); return i % 2 ? [s, ' '] : [el('span', '', (i >> 1) + 1 + '.'), s, ' ']; }));
    ex.replaceChildren(...[H.length - 2, H.length - 1].filter(i => i >= 0 && !['inacc', 'mist', 'blun'].includes(V[i])).map(i => explain(fens[i + 1], plyLabel(i, H[i].san))).filter(Boolean));
  }
  host.replaceChildren(el('div', 'bdrow', null, bar.el, bw), msg, nav, list, ex); say(L('Zieh eine Figur oder tippe sie an und dann das Zielfeld.', 'Drag a piece, or tap it and then the target square.')); draw(); thReady.then(() => my === pg && draw()); if (c.turn() !== me) reply();
}
/* Verlängert eine offizielle Zugfolge mit den besten Zügen von Stockfish. */
async function extend(o) {
  he ??= engine(); await he.ok; const c = new Chess(); o.line.forEach(m => c.move(m));
  const to = Math.max(12, o.line.length + 6); while (c.history().length < to && !c.isGameOver()) { const r = await he.ev(c.fen()); if (!r?.best) break; o.ev = (c.turn() === 'w' ? 1 : -1) * r.cp; c.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }); }
  o.line = c.history(); o.full = o.sfl = true;
}
function variants(r) {
  const m = {}; r.a.forEach(g => (m[g.name.split(',')[0] === 'Vienna Game' && g.grp !== 'Vienna Game' ? g.grp : g.name] ??= []).push(g)); const ul = el('ul');
  Object.entries(m).sort((a, b) => b[1].length - a[1].length).slice(0, 6).forEach(([n, a]) => ul.append(el('li', '', L(`${a.length}× ${n}: ${pct(sum(a, g => g.s) / a.length)} der Punkte`, `${a.length}× ${n}: ${pct(sum(a, g => g.s) / a.length)} of the points`)))); return el('div', 'vars', null, el('h3', '', L('Genau so gespielt', 'Exactly what was played')), ul);
}
function learn(row, r) {
  const o = r.o, flip = o.side[0] === 'b', p = player(o.line, flip, o.key), evl = o.ev / 100, my = ++hn;
  const ok = pick(row, nm(o), p.top, p.mv, ...(nm(o) !== o.lname ? [el('p', 'mut', L('Offizieller Name: ', 'Official name: ') + o.lname)] : []),
    el('p', 'mut', !o.full ? L('Stockfish berechnet die Fortsetzung …', 'Stockfish is working out the continuation …') : (o.sfl ? L(`Ab Zug ${Math.floor(o.key / 2) + 1} berechnet von Stockfish. `, `From move ${Math.floor(o.key / 2) + 1} worked out by Stockfish. `) : '') + L(`Am Ende dieser Variante steht es ${sg(evl, 1)} (plus: Weiß besser, minus: Schwarz besser).`, `At the end of this line it stands at ${sg(evl, 1)} (plus: White is better, minus: Black is better).`)),
    el('p', '', null, link('https://lichess.org/opening/' + encodeURIComponent(o.lname.normalize('NFD').replace(/[^\w\s-]/g, '').replace(/ /g, '_')), L('Varianten auf Lichess', 'Lines on Lichess')), ' · ', link('https://lichess.org/study/search?q=' + encodeURIComponent(o.lname.replace(/:/g, '')), L('Kostenlose Studien', 'Free studies'))), ...(r.a.length ? [variants(r), gameList(r.a)] : []));
  if (!ok) return; step = p.go;
  if (!o.full) extend(o).then(() => { if (my === hn && picked === row && row.isConnected && !p.top.querySelector('.msg')) { if (narrow.matches) picked = null; learn(row, r); } }).catch(() => { he?.stop(); he = null; });
}

/* ---------- Anzeige ---------- */
function why(r, fresh) {
  const c = [];
  if (!fresh) { c.push(L(`${r.n} Partien, ${pct(r.sc)} der Punkte (erwartet ${pct(r.ex)})`, `${r.n} games, ${pct(r.sc)} of the points (expected ${pct(r.ex)})`)); if (r.n < 15) c.push(L('noch wenige Partien damit', 'few games with it so far')); }
  else {
    c.push(L(`Spieler deines Niveaus holen ${pct(r.pop.s)}`, `players at your level score ${pct(r.pop.s)}`)); if (r.fit > .008) c.push(L('passt zu deinen Ergebnissen', 'fits your results')); if (r.kin) c.push(L('verwandt mit einer deiner Stärken', 'related to one of your strengths')); if (r.n) c.push(L(`schon ${r.n}× gespielt`, `already played ${r.n}×`));
    if (r.o.side === 'wx') c.push(L(`betrifft ${pct(r.rc)} deiner 1.e4-Partien`, `relevant in ${pct(r.rc)} of your 1.e4 games`));
  }
  if (r.o.sh != null) { c.push(r.o.sh >= .7 ? L('scharf', 'sharp') : r.o.sh <= .3 ? L('ruhig', 'calm') : L('ausgewogen', 'balanced')); if (r.o.th <= .3) c.push(L('wenig Theorie', 'little theory')); if (r.o.th >= .8) c.push(L('viel Theorie', 'heavy theory')); }
  return c.join(', ');
}
function row(no, name, text, big, sc, ex, act) {
  const b = el('button', 'row'), num = el('span', 'sc', big), bar = el('span', 'meter'), f = el('span', 'fill'); f.style.width = 100 * sc + '%'; bar.append(f);
  if (ex != null) { const t = el('span', 'tick'); t.style.left = 100 * ex + '%'; bar.append(t); }
  b.setAttribute('aria-expanded', 'false'); b.append(el('span', 'no', no), el('span', 'tx', null, el('b', '', name), el('span', 'why', text)), el('span', 'res', null, num, bar)); b.onclick = () => act(b); return b;
}
const mean = a => sum(a, x => x) / a.length, evBig = r => r.ev ? sg((r.a[0].w ? 1 : -1) * mean(r.ev) / 100, 1) : '…';
function opRow(r, fresh, i) {
  const b = row(i, nm(r.o), why(r, fresh), fresh ? sg(r.o.evk / 100, 1) : evBig(r), fresh ? r.pop.s : r.sc, fresh ? null : r.ex, x => { S.sel = r; learn(x, r); }); b.rec = r;
  if (nm(r.o) !== r.o.lname) b.querySelector('b').after(el('span', 'off', r.o.lname)); return b;
}
function noBuild() {
  const t = S.tabs[tab], m = S.groups.filter(r => r.o.tab === tab).sort((a, b) => b.n - a.n)[0];
  if (!m) return L(`Du hast hier ${nf(t.tot)} Partien, aber keine einzelne Eröffnung oft genug gespielt.`, `You have ${nf(t.tot)} games here, but no single opening often enough.`);
  return L(`Du hast hier ${nf(t.tot)} Partien gespielt, aber keine Eröffnung läuft besser als dein Schnitt. Am häufigsten: ${nm(m.o)} mit ${m.n} Partien, ${pct(m.sc)} der Punkte (erwartet ${pct(m.ex)}).`, `You have played ${nf(t.tot)} games here, but no opening works better than your average. Most played: ${nm(m.o)} with ${m.n} games, ${pct(m.sc)} of the points (expected ${pct(m.ex)}).`);
}
function section(h, sub, list, fresh) {
  const s = el('section', '', null, el('h3', '', h), el('p', 'mut', sub)), box = el('div', 'rows'); let n = 0; s.append(box);
  const more = el('button', 'more', L('Mehr anzeigen', 'Show more')), add = () => { list.slice(n, n + 3).forEach((r, i) => box.append(opRow(r, fresh, n + i + 1))); n += 3; more.hidden = n >= list.length; };
  add(); more.onclick = add; if (list.length) s.append(more);
  else box.append(el('p', 'note', fresh ? L('Hier spielst du schon fast alles aus unserer Liste.', 'You already play almost everything on our list here.') : noBuild()));
  return s;
}
function renderTab(keep = false) {
  const t = S.tabs[tab], out = $('#tabout'); document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.t === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  if (!keep) { endPlay(); picked = null; step = null; place(); } out.replaceChildren(); if (t.tot < 20) out.append(el('p', 'note', L(`Nur ${t.tot} Partien in diesem Bereich. Die Vorschläge stützen sich hier vor allem auf andere Spieler deines Niveaus.`, `Only ${t.tot} games in this area. Suggestions here rely mostly on other players at your level.`)));
  out.append(section(L('Ausbauen', 'Build on this'), L('Sortiert vor allem nach Stockfish. Große Zahl: durchschnittliche Stellung nach 10 Zügen (plus: Weiß besser, minus: Schwarz besser). Balken: deine Punkte, Strich: erwartet.', 'Sorted mainly by Stockfish. Big number: average position after 10 moves (plus: White is better, minus: Black is better). Bar: your points, tick: expected.'), t.build, false), section(L('Neu ausprobieren', 'Try something new'), L('Spielst du kaum. Große Zahl: So bewertet Stockfish die Eröffnung (plus: Weiß besser, minus: Schwarz besser). Balken: Punkte von Lichess-Spielern auf etwa deinem Niveau.', 'You rarely play these. Big number: Stockfish’s rating of the opening (plus: White is better, minus: Black is better). Bar: points scored by Lichess players around your level.'), t.fresh, true));
  if (keep) return remark(); if (!narrow.matches) out.querySelector('.row')?.click();
}
/* Nach dem Neusortieren bleibt offen, was der Nutzer gerade ansieht. */
function remark() {
  if (!S.sel) { if (!narrow.matches) $('#tabout .row')?.click(); return; }
  const n = [...document.querySelectorAll('#res .row')].find(x => x.rec === S.sel); picked = n || null;
  if (n) { n.classList.add('on'); n.setAttribute('aria-expanded', 'true'); place(); } else if (narrow.matches) $('#tabout').prepend(stage);
}
function renderWeak() {
  $('#weak').hidden = !S.weak.length; $('#weakl').replaceChildren(...S.weak.map(r => opRow(r, false, r.a[0].w ? '♔' : '♚')));
}
function render(user, site) {
  const n = S.G.length, p = $('#sum'); p.replaceChildren(el('h2', '', user, el('small', 'mut', ' · ' + siteName(site))), el('p', '', L(`${nf(n)} gewertete Partien, Wertung etwa ${S.rating} (${S.main === 'daily' ? 'Fernschach' : S.main[0].toUpperCase() + S.main.slice(1)}), ${pct(sum(S.G, g => g.s) / n)} der Punkte.`, `${nf(n)} rated games, rating about ${S.rating} (${S.main}), ${pct(sum(S.G, g => g.s) / n)} of the points.`)));
  const [h, l] = S.sharp; if (h != null && l != null) { const d = h - l, q = nf(Math.abs(100 * d)); p.append(el('p', '', Math.abs(d) < .03 ? L('Scharfe und ruhige Eröffnungen liegen dir etwa gleich gut.', 'Sharp and calm openings suit you about equally.') : d > 0 ? L(`In scharfen Eröffnungen holst du mehr als in ruhigen (${q} Prozentpunkte Unterschied).`, `You score better in sharp openings than in calm ones (${q} points difference).`) : L(`In ruhigen Eröffnungen holst du mehr als in scharfen (${q} Prozentpunkte Unterschied).`, `You score better in calm openings than in sharp ones (${q} points difference).`))); }
  if (n < 50) p.append(el('p', 'note', L('Das sind wenige Partien. Nimm die Ergebnisse als grobe Richtung.', 'That is not many games. Treat the results as a rough guide.')));
  renderWeak();
  $('#mis').hidden = true; $('#res').hidden = false; document.body.classList.add('done'); renderTab();
}

/* ---------- Stockfish ---------- */
function engine() {
  const w = new Worker(ROOT + 'lib/stockfish-19-lite-single.js'); let cb = null, cp = 0, ready, q = Promise.resolve(), dead = false; const ok = new Promise((f, j) => { ready = f; w.onerror = () => { cb?.(null); j(new Error('sf')); }; setTimeout(() => j(new Error('sf')), 45000); });
  w.onmessage = ({ data }) => { const s = String(data), m = s.match(/score (cp|mate) (-?\d+)/); if (s.startsWith('uciok')) ready(); if (m) cp = m[1] === 'cp' ? +m[2] : Math.sign(+m[2] || -1) * 2000; if (s.startsWith('bestmove') && cb) { const f = cb; cb = null; f({ cp: clamp(cp, -2000, 2000), best: s.split(' ')[1] }); } };
  w.postMessage('uci');
  return { ok, stop: () => { dead = true; cb?.(null); w.terminate(); }, opt: (n, v) => w.postMessage(`setoption name ${n} value ${v}`), ev: (fen, go = 'go depth 12 movetime 500') => q = q.then(() => dead ? null : new Promise(f => { const c = new Chess(fen); if (c.isGameOver()) return f({ cp: c.isCheckmate() ? -2000 : 0, best: null }); cb = f; w.postMessage('position fen ' + fen); w.postMessage(go); })) };
}
async function deep(my) {
  const st = $('#est'), R = S, K = clamp((navigator.hardwareConcurrency || 2) - 1, 1, 3), pool = Array.from({ length: K }, engine), all = { stop: () => pool.forEach(e => e.stop()) }; sf = all; st.textContent = L('Stockfish wird geladen …', 'Loading Stockfish …');
  const each = async (jobs, f) => { let i = 0; await Promise.all(pool.map(async e => { while (i < jobs.length && my === run) await f(e, jobs[i++]); })); };
  try {
    await Promise.all(pool.map(e => e.ok)); if (my !== run) return;
    const gr = [...R.groups].sort((a, b) => b.n - a.n).slice(0, 40), jobs = gr.flatMap(r => r.a.slice(0, 10).map((g, i) => [r, g, i])), res = new Map(gr.map(r => [r, []])); let d = 0;
    await each(jobs, async (e, [r, g, i]) => {
      const f = g.path[Math.min(20, g.path.length) - 1].f, v = await e.ev(f, 'go depth 12 movetime 1500'); if (!v || my !== run) return;
      const mine = (f.split(' ')[1] === 'w') === g.w ? 1 : -1; res.get(r)[i] = clamp(v.cp, -1000, 1000) * mine; st.textContent = L(`Vorläufige Reihenfolge. Stockfish bewertet deine Partien: ${++d} von ${jobs.length}`, `Preliminary order. Stockfish is rating your games: ${++d} of ${jobs.length}`);
    });
    if (my !== run) return; for (const [r, v] of res) r.ev = v.filter(x => x != null); rank(R); renderWeak(); renderTab(true);
    const P = {}; for (const g of R.G) { let prev = tree; g.path.slice(0, 18).forEach((p, i) => { if (i % 2 === (g.w ? 0 : 1) && i >= 4) { const k = prev.e + g.mv[i]; (P[k] ??= { f: prev.f, a: p.f, m: g.mv[i], w: g.w, n: 0, gs: [] }).n++; P[k].gs.push(g); } prev = p; }); }
    const pos = Object.values(P).filter(p => p.n >= 3).sort((a, b) => b.n - a.n).slice(0, 60), mis = []; d = 0;
    await each(pos, async (e, p) => {
      st.textContent = L(`Rangliste steht. Stockfish sucht wiederkehrende Fehler: ${++d} von ${pos.length}`, `Ranking is final. Stockfish is looking for recurring mistakes: ${++d} of ${pos.length}`);
      const a = await e.ev(p.f, 'go depth 14 movetime 2000'); if (!a || my !== run) return; const c = new Chess(p.f), v = c.move(p.m); if (!a.best || v.from + v.to === a.best.slice(0, 4)) return; const b = await e.ev(p.a, 'go depth 14 movetime 2000'); if (!b || my !== run) return;
      p.loss = a.cp + b.cp; if (p.loss < 70) return; p.mv = v; p.best = new Chess(p.f).move({ from: a.best.slice(0, 2), to: a.best.slice(2, 4), promotion: a.best[4] }); mis.push(p);
    });
    if (my !== run) return; mis.sort((a, b) => Math.min(b.loss, 400) * b.n - Math.min(a.loss, 400) * a.n); $('#mis').hidden = false;
    $('#misl').replaceChildren(...mis.slice(0, 6).map(p => {
      const g = p.gs[0], at = g.path.findIndex(q => q.f === p.a), seq = g.mv.slice(0, at), no = p.f.split(' ')[5] + (p.w ? '. ' : '… ');
      const b = el('button', 'row mrow'); b.setAttribute('aria-expanded', 'false');
      b.append(el('span', 'no', p.n + '×'), el('span', 'tx', null, el('b', '', `${no}${san(p.mv.san)} → ${san(p.best.san)}`), el('span', 'why', g.name)), el('span', 'res', null, el('span', 'sc', '−' + nf(p.loss / 100, 1)), el('span', 'why', L('Bauern', 'pawns'))));
      b.onclick = () => { const pl = player(seq, !p.w, seq.length, { [p.mv.from]: 'bad', [p.mv.to]: 'bad', [p.best.from]: 'good', [p.best.to]: 'good' }, () => [[...seq, p.best.san], seq.length]); if (pick(b, `${no}${san(p.mv.san)}`, pl.top, pl.mv, el('p', '', L(`Du hast hier ${p.n}× ${san(p.mv.san)} gespielt (rot). Stockfish spielt ${san(p.best.san)} (grün), das ist etwa ${nf(p.loss / 100, 1)} Bauern besser. Aus diesen Partien hast du ${pct(sum(p.gs, g => g.s) / p.n)} der Punkte geholt.`, `You played ${p.mv.san} here ${p.n}× (red). Stockfish plays ${p.best.san} (green), about ${nf(p.loss / 100, 1)} pawns better. You scored ${pct(sum(p.gs, g => g.s) / p.n)} in these games.`)), gameList(p.gs))) step = pl.go; };
      return b; }));
    if (!mis.length) $('#misl').append(el('p', 'note', L('Keine wiederkehrenden groben Fehler in deinen häufigsten Stellungen gefunden.', 'No recurring serious mistakes found in your most frequent positions.')));
    st.textContent = L(`Rangliste endgültig: Stockfish hat ${jobs.length} deiner Partien und ${pos.length} häufige Stellungen geprüft.`, `Ranking final: Stockfish checked ${jobs.length} of your games and ${pos.length} common positions.`);
  } catch (e) { if (my === run) { console.error(e); st.textContent = L('Stockfish läuft in diesem Browser nicht. Die Reihenfolge beruht deshalb nur auf deinen Ergebnissen.', 'Stockfish does not run in this browser. The order is therefore based on your results only.'); document.querySelectorAll('.sc').forEach(x => { if (x.textContent === '…') x.textContent = '–'; }); } }
  finally { all.stop(); if (sf === all) sf = null; }
}

/* ---------- Ablauf ---------- */
/* "600" -> 10 Min, "180+2" -> 3 Min + 2 Sek, "1/86400" -> 1 Tag pro Zug */
export function timeLabel(c) {
  if (c.includes('/')) { const d = Math.round(+c.split('/')[1] / 86400); return L(`${d} ${d === 1 ? 'Tag' : 'Tage'} pro Zug`, `${d} ${d === 1 ? 'day' : 'days'} per move`); }
  const [b, i] = c.split('+').map(Number); return (b < 60 ? L(`${b} Sek`, `${b} sec`) : `${nf(b / 60, b % 60 ? 1 : 0)} ${L('Min', 'min')}`) + (i ? ` + ${i} ${L('Sek', 'sec')}` : '');
}
function fillTimes(G) {
  const n = {}; G.forEach(g => n[g.ctl] = (n[g.ctl] || 0) + 1); const sec = c => c.includes('/') ? 1e6 + +c.split('/')[1] : parseInt(c) + (+c.split('+')[1] || 0) / 100;
  $('#ex').replaceChildren(new Option(L('Alle', 'All'), ''), ...Object.keys(n).sort((a, b) => sec(a) - sec(b)).map(c => new Option(`${timeLabel(c)} (${nf(n[c])} ${n[c] === 1 ? L('Partie', 'game') : L('Partien', 'games')})`, c)));
}
function show() {
  const my = ++run; sf?.stop(); $('#go').disabled = false; const tc = [...document.querySelectorAll('#tc input:checked')].map(i => i.value), ex = $('#ex').value, G = raw.G.filter(g => ex ? g.ctl === ex : tc.includes(g.tc)); document.querySelectorAll('#tc input').forEach(i => i.disabled = !!ex);
  $('#filt').hidden = false; $('#est').textContent = '';
  if (G.length < 10) { $('#res').hidden = true; idle(); say(L(`Zu wenige gewertete Partien mit dieser Auswahl: ${G.length}, nötig sind mindestens 10. Wähle oben eine andere Bedenkzeit.`, `Too few rated games match: ${G.length}, at least 10 are needed. Choose another time control above.`)); return; }
  say(''); S = analyse(G); render(raw.user, raw.site); deep(my);
}
async function start({ site, user }) {
  const my = ++run; sf?.stop(); $('#res').hidden = true; $('#filt').hidden = true; $('#go').disabled = true; idle();
  try {
    say(L('Profil wird gesucht', 'Looking up profile'), 0);
    if (!DATA) { const r = await fetch(ROOT + 'data.json'); if (!r.ok) throw new Error('data'); DATA = await r.json(); DATA.cat.forEach(o => o.rx = new RegExp(o.re)); }
    const g = await (site === 'lichess' ? loadLichess : load)(user, my); if (!g) return; const G = await prepare(g, user, my); if (!G) return;
    const h = (site === 'lichess' ? 'lichess:' : '') + user; raw = { user, site, G }; fillTimes(G); history.replaceState(null, '', '#' + h); document.querySelectorAll('a.lang').forEach(a => a.hash = h); show();
  } catch (e) { if (!e.user) console.error(e); if (my === run) say(e.user ? e.message : L('Da ist etwas schiefgelaufen. Bitte die Seite neu laden.', 'Something went wrong. Please reload the page.')); }
  finally { if (my === run || !$('#res').hidden) $('#go').disabled = false; }
}
function idle() { endPlay(); picked = null; step = null; stage.replaceChildren(el('div', 'bd', null, board(new Chess().fen(), false))); place(); }
idle();
TABS.forEach(([t, n]) => { const b = el('button', '', n); b.dataset.t = t; b.setAttribute('role', 'tab'); b.onclick = () => { tab = t; renderTab(); }; $('#tabs').append(b); });
$('#tabs').onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; const i = TABS.findIndex(x => x[0] === tab); tab = TABS[(i + d + 4) % 4][0]; renderTab(); $(`#tabs [data-t=${tab}]`).focus(); };
$('#tc').onchange = $('#ex').onchange = () => raw && show();
$('#f').onsubmit = e => { e.preventDefault(); const u = parseUser($('#u').value, $('#site input:checked').value); u ? (setSite(u.site), start(u)) : say(L('Bitte einen Spielernamen (ohne Leerzeichen) oder Profil-Link eingeben.', 'Please enter a username or profile link.')); };
function setSite(s) { $(`#site [value=${s}]`).checked = true; }
/* Name in der Adresszeile (#name), auch wenn die Seite schon offen ist */
function fromHash() { let t = ''; try { t = decodeURIComponent(location.hash.slice(1)); } catch { } const h = parseUser(t || ' '); if (h) { $('#u').value = h.user; setSite(h.site); start(h); } }
window.addEventListener('hashchange', fromHash); fromHash();
