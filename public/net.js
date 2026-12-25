// Live connection that reconnects by itself (phones drop Wi-Fi when they lock).
function connect(hello, onMsg, onStatus) {
  let ws, last = 0, wait = 300, dead = false;
  function open() {
    clearTimeout(open.t); const w = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    w.onopen = () => { wait = 300; last = Date.now(); w.send(JSON.stringify({ t: 'hello', ...hello() })); onStatus && onStatus(true); };
    w.onmessage = e => { last = Date.now(); const m = JSON.parse(e.data); if (m.t !== 'pong') onMsg(m); };
    w.onclose = () => { if (w !== ws || dead) return; onStatus && onStatus(false); open.t = setTimeout(open, wait); wait = Math.min(3000, wait * 1.6); };
  }
  open();
  const check = () => { if (ws.readyState === 1) { if (Date.now() - last > 9000) { const o = ws; o.onclose = null; o.close(); onStatus && onStatus(false); open(); } else ws.send('{"t":"ping"}'); } };
  setInterval(check, 3000);
  addEventListener('visibilitychange', () => { if (!document.hidden) { if (ws.readyState > 1) open(); else check(); } });
  return {
    send: (t, d) => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ t, ...d })); return true; } return false; },
    again: () => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ t: 'hello', ...hello() })); return; } const o = ws; if (o) { o.onclose = null; o.close(); } open(); },
  };
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US');
const cleanUrl = u => String(u || '').replace(/^https?:\/\//, '');
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { } }, del(k) { try { localStorage.removeItem(k); } catch { } } };
