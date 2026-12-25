// Christmas Showdown: party trivia game. Run with: node server.js   (add --online if phones can't reach the laptop)
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const { WebSocketServer } = require('ws');
const DIR = __dirname, PUB = path.join(DIR, 'public'), DATA = process.env.DATA_DIR || path.join(DIR, 'data');
const GAME = path.join(DATA, 'game.json'), STATE = path.join(DATA, 'saved-game.json'), IMG = path.join(DATA, 'img');
fs.mkdirSync(IMG, { recursive: true });
let PORT = +process.env.PORT || 3000;
let cfg = JSON.parse(fs.readFileSync(GAME, 'utf8'));
const PIN = () => String(cfg.settings.pin);
const BUZZ_WINDOW = 180; // ms: wait this long so a slow Wi-Fi hop can't steal a buzz

// ---------- state ----------
let players = []; // {id, token, name, cast, team, photo, on}
let G = fresh(), undo = [], timer = null, buzzes = [], buzzTimer = null, publicURL = null;
function fresh(mode = cfg.settings.mode === 'teams' ? 'teams' : 'solo') {
  return { phase: 'lobby', mode, round: 0, used: {}, cur: null, tried: [], buzz: null, control: null, wager: 0, isDouble: false,
    doubles: [], scores: {}, seq: 1, deadline: 0, dur: 0, final: null, last: null, timeUp: false, showQR: false, muted: false, introPaused: false, introReturn: null };
}
const unitOf = p => p ? (G.mode === 'teams' ? 't' + p.team : p.id) : null;
const P = id => players.find(p => p.id === id);
const units = () => G.mode === 'teams' ? cfg.teams.map((_, i) => 't' + i) : [...new Set(players.map(unitOf))];
const activeUnits = () => [...new Set(players.map(unitOf))];
const score = u => G.scores[u] || 0;
const add = (u, n) => { G.scores[u] = score(u) + n; };
const cats = r => (cfg.rounds[r] || { categories: [] }).categories;
const value = (r, i) => cfg.rounds[r].values[i];
const clue = () => G.cur && cats(G.cur.r)[G.cur.c].clues[G.cur.i];
const playable = c => c && (c.q || c.audio || c.img);
function dealDoubles() {
  G.doubles = [];
  cfg.rounds.forEach((rd, r) => {
    const spots = [];
    rd.categories.forEach((c, ci) => c.clues.forEach((q, i) => { if (i >= 2 && playable(q) && !q.audio && !c.noDouble) spots.push(`${r}-${ci}-${i}`); }));
    let lastCat = null;
    for (let n = 0; n < (r === 0 ? 1 : 2) && spots.length; n++) {
      const pool = spots.filter(s => s.split('-')[1] !== lastCat), s = pool[Math.floor(Math.random() * pool.length)];
      if (!s) break; G.doubles.push(s); lastCat = s.split('-')[1];
    }
  });
}
const left = r => cats(r).reduce((n, c, ci) => n + c.clues.filter((q, i) => playable(q) && !G.used[`${r}-${ci}-${i}`]).length, 0);

// ---------- phase changes and timers ----------
function go(phase, secs = 0) {
  G.phase = phase; G.seq++; G.dur = secs * 1000; G.deadline = secs ? Date.now() + G.dur : 0; G.timeUp = false;
  buzzes = []; clearTimeout(buzzTimer); buzzTimer = null; arm();
}
function arm() {
  clearTimeout(timer); if (!G.deadline) return;
  const seq = G.seq;
  timer = setTimeout(() => {
    if (seq !== G.seq) return;
    if (G.phase === 'clue') go('open', cfg.settings.openSeconds);
    else if (G.phase === 'open') { if (buzzes.length) return; G.last = { kind: 'none' }; reveal(); }
    else { G.timeUp = true; if (G.phase === 'final-clue') startJudging(); }
    push();
  }, Math.max(0, G.deadline - Date.now()));
}
function reveal() { G.used[`${G.cur.r}-${G.cur.c}-${G.cur.i}`] = 1; go('reveal'); }
function settleBuzz() {
  buzzTimer = null; if (G.phase !== 'open' || !buzzes.length) return;
  buzzes.sort((a, b) => a.rt - b.rt); const w = buzzes[0];
  G.buzz = w.pid; G.last = { kind: 'buzz', pid: w.pid, ms: Math.round(w.rt), beat: buzzes[1] ? { pid: buzzes[1].pid, by: Math.round(buzzes[1].rt - w.rt) } : null };
  go('answer', cfg.settings.answerSeconds); push();
}
function startJudging() {
  const order = activeUnits().sort((a, b) => score(a) - score(b));
  G.final.order = order; G.final.idx = 0; G.final.step = order.length ? 'name' : 'done'; go('final-judge');
}
const maxWager = u => ['final-cat'].includes(G.phase) ? Math.max(score(u), 1000) : Math.max(score(u), Math.max(...cfg.rounds[G.round].values));
const clamp = (n, u) => Math.max(0, Math.min(maxWager(u), Math.round(+n) || 0));

function snapshot() { undo.push(JSON.stringify(G)); if (undo.length > 40) undo.shift(); }
const HOST = {
  mode(m) { if (G.phase === 'lobby') G.mode = m.mode === 'teams' ? 'teams' : 'solo'; },
  intro() { if (G.phase !== 'lobby') return; const keep = G.mode, mu = G.muted; G = fresh(keep); G.muted = mu; dealDoubles(); undo = []; go('intro'); },
  startDirect() { if (G.phase !== 'lobby') return; const keep = G.mode, mu = G.muted; G = fresh(keep); G.muted = mu; dealDoubles(); undo = []; go('round'); },
  skipIntro() { if (G.phase === 'intro') { const back = G.introReturn || 'round'; G.introReturn = null; G.introPaused = false; go(back); } },
  restartIntro() { if (G.phase === 'intro') { G.introPaused = false; G.seq++; } },
  pauseIntro(m) { if (G.phase === 'intro') G.introPaused = m.on !== undefined ? !!m.on : !G.introPaused; },
  replayIntro() { if (['round', 'board', 'reveal', 'winner'].includes(G.phase)) { G.introReturn = G.phase; G.introPaused = false; go('intro'); } },
  qr(m) { G.showQR = m.on !== undefined ? !!m.on : !G.showQR; },
  mute(m) { G.muted = m.on !== undefined ? !!m.on : !G.muted; },
  board() { if (['round', 'reveal'].includes(G.phase)) { G.cur = null; G.buzz = null; G.tried = []; G.last = null; G.isDouble = false; go('board'); } },
  pick(m) {
    if (G.phase !== 'board') return; const k = `${G.round}-${m.c}-${m.i}`, q = cats(G.round)[m.c]?.clues[m.i];
    if (!playable(q) || G.used[k]) return;
    snapshot(); G.showQR = false; G.cur = { r: G.round, c: m.c, i: m.i }; G.tried = []; G.buzz = null; G.last = null; G.wager = 0;
    if (G.doubles.includes(k) && players.length) { G.isDouble = true; if (!P(G.control)) G.control = null; go('wager'); }
    else {
      G.isDouble = false;
      const base = cfg.settings.buzzDelay ?? 2;
      const wait = base > 0 ? Math.max(0.5, base + (Math.random() - 0.5)) : 0; // random 1.5–2.5s when base=2
      go('clue', (q.audio ? 1.7 : 1.25) + wait);
    }
  },
  control(m) { if (P(m.pid)) { G.control = m.pid; } },
  wager(m) { if (G.phase === 'wager' && P(G.control)) { snapshot(); G.wager = clamp(m.amount, unitOf(P(G.control))); G.buzz = G.control; go('answer', 30); } },
  open() { if (G.phase === 'clue') { snapshot(); go('open', cfg.settings.openSeconds); } },
  moreTime() { if (G.phase === 'open' || G.phase === 'answer' || G.phase === 'final-clue') { G.dur = Math.max(15000, G.dur); G.deadline = Date.now() + G.dur; G.timeUp = false; arm(); } },
  right() {
    if (G.phase !== 'answer') return; snapshot(); const p = P(G.buzz), v = G.isDouble ? G.wager : value(G.cur.r, G.cur.i);
    if (p) { add(unitOf(p), v); G.control = p.id; } G.last = { kind: 'right', pid: G.buzz, v }; reveal();
  },
  wrong() {
    if (G.phase !== 'answer') return; snapshot(); const p = P(G.buzz), v = G.isDouble ? G.wager : value(G.cur.r, G.cur.i);
    if (p) { add(unitOf(p), -v); G.tried.push(unitOf(p)); } G.last = { kind: 'wrong', pid: G.buzz, v }; G.buzz = null;
    if (G.isDouble || activeUnits().every(u => G.tried.includes(u))) reveal(); else go('open', cfg.settings.openSeconds);
  },
  reveal() { if (['clue', 'open', 'answer', 'wager'].includes(G.phase)) { snapshot(); G.last = { kind: 'none' }; reveal(); } },
  nextRound() {
    if (!['board', 'reveal', 'round'].includes(G.phase)) return; snapshot(); G.cur = null; G.buzz = null; G.last = null; G.isDouble = false; G.showQR = false;
    if (G.round + 1 < cfg.rounds.length) {
      G.round++; const low = activeUnits().sort((a, b) => score(a) - score(b))[0], p = players.find(x => unitOf(x) === low); if (p) G.control = p.id; go('round');
    } else HOST.final();
  },
  final() { if (G.phase !== 'final-cat') snapshot(); G.cur = null; G.buzz = null; G.last = null; G.isDouble = false; G.showQR = false; G.final = { wagers: {}, answers: {}, results: {}, order: [], idx: 0, step: null }; go('final-cat'); },
  finalClue() { if (G.phase === 'final-cat') { snapshot(); go('final-clue', cfg.settings.finalSeconds); } },
  finalStop() { if (G.phase === 'final-clue') { snapshot(); startJudging(); } },
  finalShow() { if (G.phase === 'final-judge' && G.final.step === 'name') G.final.step = 'answer'; },
  finalJudge(m) {
    if (G.phase !== 'final-judge' || G.final.step !== 'answer') return; snapshot(); const u = G.final.order[G.final.idx], w = G.final.wagers[u] || 0;
    add(u, m.ok ? w : -w); G.final.results[u] = !!m.ok; G.final.step = 'scored'; G.seq++;
  },
  finalNext() {
    if (G.phase !== 'final-judge') return;
    if (G.final.step === 'done') return go('winner');
    if (G.final.step !== 'scored') return; snapshot(); G.final.idx++; G.final.step = G.final.idx < G.final.order.length ? 'name' : 'done'; G.seq++;
  },
  adjust(m) { if (units().includes(m.unit)) { snapshot(); add(m.unit, Math.round(+m.delta) || 0); } },
  team(m) { const p = P(m.pid); if (p && cfg.teams[m.team]) p.team = +m.team; },
  kick(m) { const p = P(m.pid); if (!p) return; players = players.filter(x => x !== p); if (G.control === p.id) G.control = null; if (G.buzz === p.id) HOST.reveal(); for (const c of wss.clients) if (c.pid === p.id) { c.pid = null; c.send('{"t":"out"}'); } },
  undo() { const s = undo.pop(); if (!s) return; const seq = G.seq; G = JSON.parse(s); G.seq = seq + 1; if (G.dur) G.deadline = Date.now() + G.dur; buzzes = []; clearTimeout(buzzTimer); buzzTimer = null; G.undone = G.seq; arm(); },
  restart() { const mu = G.muted; G = fresh(G.mode); G.muted = mu; undo = []; go('lobby'); },
  fx(m) { cast('tv', { t: 'fx', k: String(m.k) }); return true; },
};

// ---------- what each screen is allowed to see ----------
function view(role, me) {
  const c = clue(), host = role === 'host', shown = G.phase === 'reveal', f = G.final, fin = cfg.final;
  const v = {
    t: 'state', now: Date.now(), role, phase: G.phase, mode: G.mode, seq: G.seq, round: G.round, rounds: cfg.rounds.length, values: cfg.rounds[G.round].values,
    title: cfg.settings.title, host: cfg.settings.host, sound: 1, muted: !!G.muted, introPaused: !!G.introPaused, introReturn: G.introReturn || null, url: joinURL(), urls: lanURLs(), showQR: !!G.showQR, families: cfg.teams, rides: cfg.families, people: cfg.people, deadline: G.deadline, dur: G.dur, timeUp: G.timeUp,
    left: left(G.round), control: G.control, buzz: G.buzz, tried: G.tried, last: G.last, wager: G.wager, isDouble: G.isDouble, undone: G.undone,
    players: players.map(p => ({ id: p.id, name: p.name, cast: p.cast, team: p.team, photo: p.photo || 0, on: p.on, unit: unitOf(p) })),
    scores: Object.fromEntries(units().map(u => [u, score(u)])),
    board: cats(G.round).map((c, ci) => ({ name: c.name, icon: c.icon, left: c.clues.map((q, i) => playable(q) && !G.used[`${G.round}-${ci}-${i}`] ? 1 : 0) })),
  };
  if (c && G.phase !== 'wager') v.clue = { ...G.cur, cat: cats(G.cur.r)[G.cur.c].name, value: value(G.cur.r, G.cur.i), q: c.q, img: c.img, audio: role === 'player' ? !!c.audio : c.audio, a: shown || host ? c.a : undefined, note: host ? c.note : undefined };
  else if (c) v.clue = { ...G.cur, cat: cats(G.cur.r)[G.cur.c].name, value: value(G.cur.r, G.cur.i) };
  if (G.phase === 'wager' && P(G.control)) v.maxWager = maxWager(unitOf(P(G.control)));
  if (f) {
    const u = f.order[f.idx], see = f.step === 'answer' || f.step === 'scored';
    v.final = { cat: fin.category, q: G.phase !== 'final-cat' || host ? fin.q : undefined, a: host || f.step === 'done' || G.phase === 'winner' ? fin.a : undefined,
      inW: Object.keys(f.wagers), inA: Object.keys(f.answers).filter(k => f.answers[k]), unit: u, step: f.step, results: f.results, n: f.idx, of: f.order.length,
      answer: see ? f.answers[u] || '' : undefined, wager: f.step === 'scored' || (host && see) ? f.wagers[u] || 0 : undefined };
    if (me && G.phase === 'final-cat') v.maxWager = maxWager(unitOf(me));
    if (me) { v.final.myW = f.wagers[unitOf(me)]; v.final.myA = f.answers[unitOf(me)]; }
  }
  if (host) { v.canUndo = undo.length > 0; if (G.phase === 'board' || G.phase === 'round') v.clues = cats(G.round).map(c => c.clues.map(q => ({ q: q.audio ? '♪ ' + q.a : q.q, a: q.a }))); }
  if (me) v.me = me.id;
  return JSON.stringify(v);
}
const sendTo = ws => { if (ws.readyState === 1 && ws.role && (ws.role !== 'player' || ws.pid)) ws.send(view(ws.role, P(ws.pid))); else if (ws.role === 'player') ws.send(JSON.stringify({ t: 'join', title: cfg.settings.title, mode: G.mode, people: cfg.people, families: cfg.teams, taken: players.map(p => ({ cast: p.cast, on: p.on, id: p.id })) })); };
const cast = (role, m) => { for (const c of wss.clients) if (c.role === role && c.readyState === 1) c.send(JSON.stringify(m)); };
let saveT;
function push() {
  for (const c of wss.clients) if (c.readyState === 1) sendTo(c);
  clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(STATE, JSON.stringify({ at: Date.now(), G, players, undo: undo.slice(-10) }), () => { }), 250);
}
try { const s = JSON.parse(fs.readFileSync(STATE, 'utf8')); if (Date.now() - s.at < 10 * 3600e3) { G = s.G; undo = s.undo; players = s.players.map(p => ({ ...p, on: false })); if (G.dur) G.deadline = Date.now() + G.dur; setImmediate(arm); console.log('Picked up the game where it left off.'); } } catch { }

// ---------- web server ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
const PAGES = { '/': 'play.html', '/tv': 'tv.html', '/host': 'host.html', '/edit': 'edit.html' };
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400).end(); return; }
  if (u.startsWith('/photo/')) { const p = players.find(x => x.id === u.slice(7)); if (!p || !p.pic) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=86400' }); r.end(Buffer.from(p.pic, 'base64')); return; }
  const base = u.startsWith('/img/') ? IMG : PUB, f = path.resolve(base, '.' + path.posix.normalize(u.startsWith('/img/') ? u.slice(4) : '/' + (PAGES[u] || u.slice(1))));
  if (!f.startsWith(base + path.sep)) { r.writeHead(403).end(); return; }
  if (f.endsWith('.mp4')) return fs.stat(f, (e, st) => { // stream video in pieces so it starts fast and never loads whole
    if (e) { r.writeHead(404).end(); return; }
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), s = m ? +m[1] : 0, n = m && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1; if (s > n) { r.writeHead(416, { 'content-range': `bytes */${st.size}` }).end(); return; }
    r.writeHead(m ? 206 : 200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'no-cache', 'content-length': n - s + 1, ...(m ? { 'content-range': `bytes ${s}-${n}/${st.size}` } : {}) }); const fsr = fs.createReadStream(f, { start: s, end: n }); fsr.on('error', () => r.destroy()); r.on('close', () => fsr.destroy()); fsr.pipe(r);
  });
  fs.readFile(f, (e, b) => {
    if (e) { r.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
    const h = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' }, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (m && +m[1] < b.length) { const s = +m[1], n = m[2] ? Math.min(+m[2], b.length - 1) : b.length - 1; r.writeHead(206, { ...h, 'content-range': `bytes ${s}-${n}/${b.length}` }); r.end(b.subarray(s, n + 1)); }
    else { r.writeHead(200, h); r.end(b); }
  });
});
const wss = new WebSocketServer({ server, maxPayload: 6e6 });
const rid = () => Math.random().toString(36).slice(2, 10);
const jpeg = d => { const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(d || ''); return m && m[2]; };
wss.on('connection', ws => {
  ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => { });
  ws.on('message', raw => { let m; try { m = JSON.parse(raw); } catch { return; } try { handle(ws, m); } catch (e) { console.error('Problem handling', m && m.t, e.message); } });
  ws.on('close', () => { const p = P(ws.pid); if (p && ![...wss.clients].some(c => c !== ws && c.pid === p.id && c.readyState === 1)) { p.on = false; push(); } });
});
setInterval(() => { for (const c of wss.clients) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); } }, 5000).unref();

function handle(ws, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'ping') return ws.send(JSON.stringify({ t: 'pong', c: m.c, now: Date.now() }));
  if (m.t === 'hello') {
    if (m.role === 'host' || m.role === 'edit') {
      if (ws.bad > 20) return ws.close();
      if (String(m.pin) !== PIN()) { ws.bad = (ws.bad || 0) + 1; return ws.send('{"t":"badpin"}'); }
      if (m.role === 'edit') { ws.editor = true; return ws.send(JSON.stringify({ t: 'cfg', cfg })); }
      ws.role = 'host';
    } else if (m.role === 'tv') ws.role = 'tv';
    else { ws.role = 'player'; const p = m.token && players.find(x => x.token === m.token); if (p) { ws.pid = p.id; if (!p.on) { p.on = true; return push(); } } }
    return sendTo(ws);
  }
  if (ws.editor && m.t === 'save') {
    const n = m.cfg; if (!n || !Array.isArray(n.rounds) || !n.rounds.length || !Array.isArray(n.people) || !n.settings || !n.final) return;
    fs.copyFileSync(GAME, GAME + '.bak'); cfg = n; fs.writeFileSync(GAME, JSON.stringify(cfg, null, 1)); ws.send('{"t":"saved"}');
    if (G.round >= cfg.rounds.length) G.round = 0; return push();
  }
  if (ws.editor && m.t === 'img') { const b = jpeg(m.data); if (!b) return; const n = rid() + '.jpg'; fs.writeFileSync(path.join(IMG, n), Buffer.from(b, 'base64')); return ws.send(JSON.stringify({ t: 'img', id: m.id, src: '/img/' + n })); }
  if (ws.role === 'tv' && m.t === 'introDone') { if (G.phase === 'intro') { const back = G.introReturn || 'round'; G.introReturn = null; G.introPaused = false; go(back); push(); } return; }
  if (ws.role === 'tv' && m.t === 'closeQR') { if (G.showQR) { G.showQR = false; push(); } return; }
  if (ws.role === 'host' && m.t === 'do' && Object.prototype.hasOwnProperty.call(HOST, m.a)) { if (HOST[m.a](m) !== true) push(); return; }
  if (ws.role !== 'player') return;
  if (m.t === 'join') {
    const person = cfg.people.find(x => x.id === m.cast), name = (person ? person.name : String(m.name || '').replace(/\s+/g, ' ').trim()).slice(0, 18); if (!name) return;
    let p = person && players.find(x => x.cast === person.id);
    if (p) { if (p.on) return ws.send('{"t":"taken"}'); p.token = rid() + rid(); p.on = true; }
    else { p = { id: rid(), token: rid() + rid(), name, cast: person ? person.id : null, team: person ? person.team : Math.max(0, Math.min(cfg.teams.length - 1, m.team | 0)), on: true }; players.push(p); }
    const pic = jpeg(m.photo); if (pic && pic.length < 4e5) { p.pic = pic; p.photo = Date.now(); }
    ws.pid = p.id; ws.send(JSON.stringify({ t: 'token', token: p.token })); cast('tv', { t: 'fx', k: 'join' }); return push();
  }
  const me = P(ws.pid); if (!me) return; const u = unitOf(me);
  if (m.t === 'leave') { HOST.kick({ pid: me.id }); return push(); }
  if (m.t === 'buzz') {
    if (G.phase !== 'open' || m.seq !== G.seq || G.tried.includes(u) || buzzes.some(b => b.pid === me.id)) return;
    const seen = Date.now() - (G.deadline - G.dur), rt = Math.min(seen, Math.max(+m.rt || seen, seen - 400)); // never credit more than 400 ms of lag
    buzzes.push({ pid: me.id, rt }); if (!buzzTimer) buzzTimer = setTimeout(settleBuzz, BUZZ_WINDOW); return;
  }
  if (m.t === 'wager') {
    if (G.phase === 'wager' && G.control === me.id) { HOST.wager(m); return push(); }
    if (G.phase === 'final-cat') { G.final.wagers[u] = clamp(m.amount, u); return push(); }
  }
  if (m.t === 'answer' && G.phase === 'final-clue') { const was = !!G.final.answers[u]; G.final.answers[u] = String(m.text || '').slice(0, 80); if (was !== !!G.final.answers[u] || m.done) push(); }
}

// ---------- addresses ----------
function lanURLs() {
  const out = [];
  for (const [n, list] of Object.entries(os.networkInterfaces())) for (const a of list) if ((a.family === 'IPv4' || a.family === 4) && !a.internal && !a.address.startsWith('169.254'))
    out.push({ s: (/virtual|vEthernet|wsl|docker|vmware|vbox|tailscale|zerotier|utun|bridge|br-|hyper/i.test(n) ? 10 : 0) + (/wi-?fi|wlan|en0|wlp/i.test(n) ? -2 : 0) + (a.address.startsWith('192.168.') ? -1 : 0), u: `http://${a.address}:${PORT}` });
  return out.sort((a, b) => a.s - b.s).map(x => x.u);
}
const joinURL = () => publicURL || process.env.PUBLIC_URL || lanURLs()[0] || `http://localhost:${PORT}`;
function banner() {
  const u = joinURL();
  console.log(`\n  ${cfg.settings.title}\n  ----------------------------------------\n  TV screen    ${`http://localhost:${PORT}/tv`}   (or on the Fire TV: ${u}/tv)\n  Players      ${u}\n  Host phone   ${u}/host    PIN ${PIN()}\n  Edit clues   http://localhost:${PORT}/edit    PIN ${PIN()}\n\n  Leave this window open while you play. Ctrl+C stops the game.\n`);
}
function online() {
  console.log('Setting up a public link...');
  const c = cp.spawn('npx', ['--yes', 'cloudflared', 'tunnel', '--url', `http://localhost:${PORT}`], { shell: process.platform === 'win32' });
  const see = d => { const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(d); if (m && !publicURL) { publicURL = m[0]; banner(); push(); } };
  c.stdout.on('data', see); c.stderr.on('data', see); c.on('error', e => console.log('Could not start the public link:', e.message));
  c.on('exit', () => { publicURL = null; console.log('The public link closed.'); push(); }); process.on('exit', () => c.kill());
}
server.on('error', e => { if (e.code === 'EADDRINUSE' && !process.env.PORT && PORT < 3010) { PORT++; server.listen(PORT); } else { console.error(e.message); process.exit(1); } });
server.on('listening', () => {
  banner(); if (process.argv.includes('--online')) online();
  if (!process.env.NO_OPEN) { const u = `http://localhost:${PORT}/tv`, [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [u]]; cp.spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => { }).unref(); }
});
process.on('SIGINT', () => process.exit()); server.listen(PORT);
