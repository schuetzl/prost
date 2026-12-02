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
  return (n = 120, fx = .5, fy = .35) => {
    const d = devicePixelRatio;
    for (let i = 0; i < n; i++) parts.push({ x: c.width * fx + (Math.random() - .5) * 200 * d, y: c.height * fy, vx: (Math.random() - .5) * 22 * d, vy: (-Math.random() * 16 - 6) * d, r: 0, vr: (Math.random() - .5) * .4, s: (6 + Math.random() * 8) * d, c: rnd(cols), life: 220 });
    if (!raf) loop();
  };
})();

function fireworks(ms = 6000) {
  const end = Date.now() + ms; const iv = setInterval(() => { conf(70, .15 + Math.random() * .7, .15 + Math.random() * .35); beep(60 + Math.random() * 80, .5, 'sawtooth', .12); if (Date.now() > end) clearInterval(iv) }, 380);
}

/* ---------- Musik: kleiner Party-Beat aus dem Browser ---------- */
const music = (() => {
  let on = false, timer = null, step = 0, next = 0, noise = null; const bpm = 124, spb = 60 / bpm / 4;
  const BASS = [55, 55, 65.41, 49, 43.65, 43.65, 49, 55];
  function env(g, t, v, d) { g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d) }
  function kick(t) { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); env(g, t, .7, .32); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .35) }
  function hat(t, v) { const s = actx.createBufferSource(); s.buffer = noise; const f = actx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = actx.createGain(); env(g, t, v, .05); s.connect(f).connect(g).connect(actx.destination); s.start(t); s.stop(t + .06) }
  function clap(t) { const s = actx.createBufferSource(); s.buffer = noise; const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; const g = actx.createGain(); env(g, t, .25, .15); s.connect(f).connect(g).connect(actx.destination); s.start(t); s.stop(t + .16) }
  function bass(t, fr) { const o = actx.createOscillator(), f = actx.createBiquadFilter(), g = actx.createGain(); o.type = 'sawtooth'; o.frequency.value = fr; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(150, t + .18); env(g, t, .16, .2); o.connect(f).connect(g).connect(actx.destination); o.start(t); o.stop(t + .22) }
  function sched() {
    while (next < actx.currentTime + .12) {
      const b = step % 16, bar = Math.floor(step / 16) % 8;
      if (b % 4 === 0) kick(next); if (b % 4 === 2) { hat(next, .09); bass(next, BASS[bar]) } else if (b % 2 === 1) hat(next, .03);
      if (b === 4 || b === 12) clap(next); if (b === 14 && bar % 2) bass(next, BASS[bar] * 2);
      next += spb; step++;
    }
  }
  return {
    get on() { return on },
    toggle() {
      try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume() } catch (e) { return false }
      if (!noise) { noise = actx.createBuffer(1, actx.sampleRate * .2, actx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++)d[i] = Math.random() * 2 - 1 }
      on = !on; if (on) { next = actx.currentTime + .05; step = 0; timer = setInterval(sched, 25) } else clearInterval(timer); return on;
    }
  };
})();
$('#musicPill').onclick = () => { const on = music.toggle(); $('#musicPill').classList.toggle('on', on); toast(on ? '🎵 Beat läuft – Handy an die Box!' : 'Musik aus') };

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
  if (now >= ny && now - ny < 6e5 && !countdown.fired) { countdown.fired = true; fireworks(15000); overlay(`<div style="text-align:center"><div style="font-size:80px">🎆</div><h2 style="font-size:34px;margin:8px 0">SCHÜTZENFEST – PROST NEUJAHR!</h2><p class="hint" style="font-size:16px">Willkommen in 2027 🥂</p><button class="btn big lime" onclick="closeOverlay()">Prost! 🍾</button></div>`) }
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
  document.body.classList.toggle('istv', location.hash.startsWith('#tv-'));
  const h = location.hash.slice(1);
  window.stopOffline && stopOffline();
  if (!h) return show('home');
  if (h === 'rueckblick') { VIEWS.year(); return show('year') }
  if (h === 'spiele') { VIEWS.offlineList(); return show('offline') }
  if (h.startsWith('spiel-')) { if (VIEWS.offlineGame(h.slice(6))) return show('game'); return go('offline') }
  if (h.startsWith('tv-')) { VIEWS.tv(h.slice(3).toUpperCase()); return show('online') }
  if (h === 'online' || h.startsWith('raum-')) { VIEWS.online(h.startsWith('raum-') ? h.slice(5).toUpperCase() : null); return show('online') }
  show('home');
}
addEventListener('hashchange', route);
addEventListener('DOMContentLoaded', route);

// Disco-Licht (weiches Pulsieren, kein Strobe)
(function () {
  const b = document.getElementById('discoPill'); if (!b) return; let on = false, iv, i = 0; const C = ['#ff3df2', '#3df2ff', '#b6ff3d', '#ffc83d', '#8a5bff'];
  const stop = () => { on = false; clearInterval(iv); document.body.style.boxShadow = ''; b.classList.remove('on') };
  b.onclick = () => {
    if (on) return stop();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return toast('Bewegungen sind in deinem Handy reduziert – Disco-Licht aus');
    if (!confirm('Disco-Licht: sanft wechselnde Farben am Bildschirmrand. Nicht nutzen bei Lichtempfindlichkeit/Epilepsie. Einschalten?')) return;
    on = true; b.classList.add('on'); document.body.style.transition = 'box-shadow .5s';
    iv = setInterval(() => { document.body.style.boxShadow = 'inset 0 0 120px 30px ' + C[i++ % C.length] + '88' }, 600);
  };
})();
