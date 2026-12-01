/* ---------- Core helpers ---------- */
const $ = s => document.querySelector(s);
const rnd = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('prost_' + k); return v ? JSON.parse(v) : d } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem('prost_' + k, JSON.stringify(v)) } catch (e) { } }
};
const S0 = { factor: store.get('factor', 1), spicy: store.get('spicy', true) };
let players = store.get('players', []);

function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 1900) }
function sipsTxt(n, f = S0.factor) { const v = Math.max(1, Math.round(n * f)); return v + ' ' + (v === 1 ? 'Schluck' : 'Schlucke') }
function sipN(n, f = S0.factor) { return Math.max(1, Math.round(n * f)) }
function pl() { return players.length ? players : ['Spieler 1', 'Spieler 2', 'Spieler 3'] }
function fillT(t, names = pl(), f = S0.factor) {
  const ps = shuffle(names);
  return esc(t).replace(/\{p\}/g, '<b>' + esc(ps[0]) + '</b>').replace(/\{p2\}/g, '<b>' + esc(ps[1] || ps[0]) + '</b>').replace(/\{p3\}/g, '<b>' + esc(ps[2] || ps[0]) + '</b>')
    .replace(/\{(\d)\}/g, (m, n) => '<b>' + sipsTxt(+n, f) + '</b>');
}
/* Deck mit optional spicy-Erweiterung */
function deck(base, spicyArr, spicy = S0.spicy) { return spicy && spicyArr ? base.concat(spicyArr, spicyArr) : base.slice() }

/* ---------- Sound / haptics ---------- */
let actx;
function beep(f = 880, d = .08, type = 'square', vol = .06) {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = vol; o.connect(g); g.connect(actx.destination); o.start(); g.gain.exponentialRampToValueAtTime(.0001, actx.currentTime + d); o.stop(actx.currentTime + d + .02) } catch (e) { }
}
function buzz(p = 30) { try { navigator.vibrate && navigator.vibrate(p) } catch (e) { } }
function fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .15, 'triangle', .08), i * 110)) }
function boom() { beep(70, .9, 'sawtooth', .25); buzz([200, 80, 300]) }

/* ---------- Confetti ---------- */
const conf = (() => {
  const c = $('#confetti'), x = c.getContext('2d'); let parts = [], raf = 0;
  const size = () => { c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio };
  addEventListener('resize', size); size();
  const cols = ['#c8ff3d', '#ff2e7e', '#2ff3e0', '#ffc83d', '#5b7cff', '#fff'];
  function loop() {
    x.clearRect(0, 0, c.width, c.height);
    parts = parts.filter(p => p.y < c.height + 40 && p.life-- > 0);
    parts.forEach(p => { p.vy += .25 * devicePixelRatio; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore() });
    raf = parts.length ? requestAnimationFrame(loop) : 0;
  }
  return (n = 120) => {
    const d = devicePixelRatio;
    for (let i = 0; i < n; i++) parts.push({ x: c.width / 2 + (Math.random() - .5) * 200 * d, y: c.height * .35, vx: (Math.random() - .5) * 22 * d, vy: (-Math.random() * 16 - 6) * d, r: 0, vr: (Math.random() - .5) * .4, s: (6 + Math.random() * 8) * d, c: rnd(cols), life: 220 });
    if (!raf) loop();
  };
})();

/* ---------- Overlay ---------- */
function overlay(html, onBind) { $('#overlayPanel').innerHTML = html; $('#overlay').classList.add('on'); onBind && onBind($('#overlayPanel')) }
function closeOverlay() { $('#overlay').classList.remove('on') }
$('#overlay').addEventListener('click', e => { if (e.target.id === 'overlay') closeOverlay() });

/* ---------- Settings pills ---------- */
function renderPills() {
  $('#sipsVal').textContent = S0.factor === .5 ? '½×' : S0.factor + '×';
  $('#spicyPill').classList.toggle('on', S0.spicy);
  $('#spicyPill').textContent = S0.spicy ? '🌶️ 18+ an' : '🌶️ 18+ aus';
}
$('#sipsPill').onclick = () => { S0.factor = S0.factor === .5 ? 1 : S0.factor === 1 ? 2 : S0.factor === 2 ? 3 : .5; store.set('factor', S0.factor); renderPills(); toast('Schluck-Faktor ' + $('#sipsVal').textContent); window.onSettings && onSettings() };
$('#spicyPill').onclick = () => { S0.spicy = !S0.spicy; store.set('spicy', S0.spicy); renderPills(); toast(S0.spicy ? '🌶️ 18+ Fragen sind drin' : '18+ aus – jugendfrei'); window.onSettings && onSettings() };
renderPills();

/* ---------- Countdown ---------- */
function countdown() {
  const party = new Date('2026-12-31T20:00:00'), ny = new Date('2027-01-01T00:00:00'), now = new Date();
  let diff = party - now, lbl = 'bis zur Silvester-Party';
  if (diff <= 0) { diff = ny - now; lbl = 'bis 2027' }
  const el = $('#cd'); if (!el) return;
  if (diff <= 0) { el.innerHTML = '<div><b>🎆</b><small>Prost Neujahr!</small></div>'; return }
  const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24, m = Math.floor(diff / 6e4) % 60, s = Math.floor(diff / 1e3) % 60;
  el.innerHTML = [[d, 'Tage'], [h, 'Std'], [m, 'Min'], [s, 'Sek']].map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><small>${l}</small></div>`).join('') + `<div style="background:none;align-self:center;color:#ddd2ee;font-size:13px;text-align:left">${lbl}</div>`;
}
countdown(); setInterval(countdown, 1000);

/* ---------- Crew (offline players) ---------- */
function renderPlayers() {
  $('#chips').innerHTML = players.map((p, i) => `<span class="chip">${esc(p)}<button data-i="${i}" aria-label="entfernen">✕</button></span>`).join('');
  $('#pcount').textContent = players.length + ' Spieler';
  store.set('players', players);
}
$('#addForm').addEventListener('submit', e => { e.preventDefault(); const v = $('#pname').value.trim(); if (!v) return; if (players.includes(v)) { toast('Gibt’s schon'); return } players.push(v); $('#pname').value = ''; renderPlayers() });
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; players.splice(+b.dataset.i, 1); renderPlayers() });
renderPlayers();

/* ---------- View routing ---------- */
const VIEWS = {};
function show(id) { document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + id)); scrollTo(0, 0) }
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go) });
$('#logoBtn').onclick = () => go('home');
function go(where) {
  if (where === 'home') { location.hash = ''; }
  else if (where === 'offline') location.hash = 'spiele';
  else if (where === 'online') location.hash = 'online';
  else location.hash = where;
}
function route() {
  const h = location.hash.slice(1);
  window.stopOffline && stopOffline();
  if (!h) return show('home');
  if (h === 'spiele') { VIEWS.offlineList(); return show('offline') }
  if (h.startsWith('spiel-')) { if (VIEWS.offlineGame(h.slice(6))) return show('game'); return go('offline') }
  if (h === 'online' || h.startsWith('raum-')) { VIEWS.online(h.startsWith('raum-') ? h.slice(5).toUpperCase() : null); return show('online') }
  show('home');
}
addEventListener('hashchange', route);
addEventListener('DOMContentLoaded', route);
