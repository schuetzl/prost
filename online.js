/* ---------- ONLINE: Räume über MQTT (Echtzeit, ohne eigenen Server) ---------- */
(() => {
  const BROKERS = window.PROST_BROKERS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081'];
  const NS = 'prost-ls27/v1/';
  const EMO = ['🍺', '🍷', '🥃', '🍾', '🍹', '😈', '🤠', '👑', '🦄', '🐸', '🐷', '🦊', '🐻', '🔥', '💀', '🤡', '👽', '🦖', '🐙', '🍕'];
  const TEAM = { A: { n: 'Raketen', e: '🚀' }, B: { n: 'Böller', e: '🧨' } };
  const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < n; i++)s += a[Math.floor(Math.random() * a.length)]; return s };
  const COLS = ['#ff3df2', '#3df2ff', '#ffd84d', '#8a5cff', '#2ee6a6', '#ff4d6d', '#ff9f43', '#5b7cff'];
  const safeCol = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '';
  const me = Object.assign({ id: rid(10), col: rnd(COLS), name: '', em: rnd(EMO), team: Math.random() < .5 ? 'A' : 'B', cu: [] }, store.get('me', {}));
  if (!Array.isArray(me.cu)) me.cu = [];
  const saveMe = () => store.set('me', { id: me.id, name: me.name, em: me.em, col: me.col, drv: me.drv, wi: me.wi, team: me.team, cu: me.cu });
  saveMe();

  const N = { cli: null, code: null, base: '', st: null, P: {}, conn: false, myIn: null, key: '', roundSeen: {}, hostGone: 0, status: 'idle', err: '', draw: { r: -1, s: [] } };
  const root = $('#v-online');

  /* ---------- Netz ---------- */
  function tryBroker(url, code, create) {
    return new Promise(res => {
      const base = NS + code + '/'; let done = false, attached = false; const buf = [];
      let c;
      try {
        c = mqtt.connect(url, { clientId: 'pr_' + me.id + '_' + rid(4), clean: true, connectTimeout: 6000, reconnectPeriod: 2500, keepalive: 20, will: { topic: base + 'p/' + me.id, payload: '', retain: true, qos: 1 } });
      } catch (e) { return res(false) }
      const finish = ok => { if (done) return; done = true; clearTimeout(t); if (!ok) { try { c.end(true) } catch (e) { } } else { attached = true; attach(c, code, base, buf) } res(ok) };
      const t = setTimeout(() => finish(false), 9000);
      c.on('message', (tp, m) => {
        if (attached) return handle(tp, m);
        buf.push([tp, m]);
        if (!create && tp === base + 'state' && m.length) finish(true);
      });
      c.on('connect', () => {
        if (done) return;
        c.subscribe([base + 'state', base + 'p/+', base + 'ev'], { qos: 1 }, err => {
          if (err) return finish(false);
          if (create) finish(true); else setTimeout(() => finish(false), 2800);
        });
      });
      c.on('error', () => { if (!done) finish(false) });
    });
  }
  async function connectRoom(code, create) {
    N.status = 'connecting'; N.err = ''; render();
    for (const url of BROKERS) { if (await tryBroker(url, code, create)) return true }
    N.status = 'idle'; N.err = create ? 'Keine Verbindung zum Online-Dienst. WLAN/Daten prüfen und nochmal versuchen.' : 'Raum ' + code + ' nicht gefunden. Code richtig?'; render(); return false;
  }
  function attach(c, code, base, buf) {
    N.cli = c; N.code = code; N.base = base; N.conn = true; N.status = 'in'; N.P = {}; N.st = null;
    buf.forEach(([tp, m]) => handle(tp, m, true));
    c.on('connect', () => { N.conn = true; c.subscribe([base + 'state', base + 'p/+', base + 'ev'], { qos: 1 }); pubMe(); live() });
    c.on('offline', () => { N.conn = false; live() });
    c.on('close', () => { N.conn = false; live() });
    pubMe(); lastWater = Date.now(); keepAwake();
    if (!N.tv && location.hash !== '#raum-' + code) history.replaceState(null, '', '#raum-' + code);
    onChange();
  }
  function handle(tp, m, quiet) {
    const s = m.toString();
    if (tp === N.base + 'state') { if (!s) { N.st = null } else { try { const o = JSON.parse(s); if (!N.st || !o.v || o.v >= (N.st.v || 0) || o.host !== N.st.host) N.st = o } catch (e) { } } }
    else if (tp.startsWith(N.base + 'p/')) { const id = tp.slice((N.base + 'p/').length); if (!s) delete N.P[id]; else { try { const o = JSON.parse(s); if (o && o.id === id) N.P[id] = o } catch (e) { } } }
    else if (tp === N.base + 'ev') { try { onEv(JSON.parse(s)) } catch (e) { } return }
    if (!quiet) onChange();
  }
  function pubMe() { if (!N.cli || N.tv) return; N.cli.publish(N.base + 'p/' + me.id, JSON.stringify({ id: me.id, name: me.name.slice(0, 16), em: me.em, col: me.col, drv: me.drv, wi: me.wi, team: me.team, cu: me.cu.slice(0, 40), wi: String(me.wi || '').slice(0, 80), in: N.myIn, ts: Date.now() }), { retain: true, qos: 1 }) }
  function pubState(st) { if (!N.cli) return; st.v = (N.st && N.st.v || 0) + 1; N.st = st; N.cli.publish(N.base + 'state', JSON.stringify(st), { retain: true, qos: 1 }); onChange() }
  function emit(o) { N.cli && N.cli.publish(N.base + 'ev', JSON.stringify(o), { qos: 0 }) }
  function setInput(v) { if (!N.st) return; N.myIn = { r: N.st.round, v, t: Date.now() }; N.P[me.id] = Object.assign({}, N.P[me.id] || {}, { id: me.id, name: me.name, em: me.em, col: me.col, drv: me.drv, wi: me.wi, team: me.team, in: N.myIn }); pubMe(); live() }
  function leave() {
    if (N.cli) {
      const others = players().filter(p => p.id !== me.id);
      if (isHost()) { if (others.length) { const st = clone(N.st); st.host = others[0].id; pubState(st) } else N.cli.publish(N.base + 'state', '', { retain: true, qos: 1 }) }
      N.cli.publish(N.base + 'p/' + me.id, '', { retain: true, qos: 1 });
      const c = N.cli; setTimeout(() => { try { c.end(true) } catch (e) { } }, 400);
    }
    Object.assign(N, { cli: null, code: null, st: null, P: {}, myIn: null, key: '', status: 'idle' });
  }
  let wl = null; const keepAwake = async () => { try { if (navigator.wakeLock && !document.hidden && N.cli) wl = await navigator.wakeLock.request('screen') } catch (e) { } };
  document.addEventListener('visibilitychange', keepAwake);
  let lastWater = Date.now(); setInterval(() => { if (N.cli && Date.now() - lastWater > 25 * 60000) { lastWater = Date.now(); toast('💧 Wasserpause – trink ein Glas Wasser!'); buzz([60, 40, 60]) } }, 30000);
  addEventListener('pagehide', () => { if (N.cli) N.cli.publish(N.base + 'p/' + me.id, '', { retain: true, qos: 0 }) });
  addEventListener('pageshow', () => { if (N.cli) pubMe() });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && N.cli) pubMe() });

  /* ---------- State-Helfer ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const isHost = () => !!(N.st && N.st.host === me.id);
  function players() { const P = Object.assign({}, N.P); if (N.code && me.name && !N.tv) P[me.id] = Object.assign({}, P[me.id] || {}, { id: me.id, name: me.name, em: me.em, col: me.col, drv: me.drv, wi: me.wi, team: me.team, in: N.myIn }); return Object.values(P).filter(p => p && p.name).sort((a, b) => a.name.localeCompare(b.name)) }
  const pById = id => players().find(p => p.id === id);
  const nm = id => { const p = pById(id); return p ? p.em + (p.drv === true ? '🚗' : '') + ' <span style="color:' + (safeCol(p.col) || 'inherit') + '">' + esc(p.name) + '</span>' : '👻 Weg' };
  function inputs(st = N.st) { const o = {}; players().forEach(p => { if (p.in && p.in.r === st.round) o[p.id] = p.in.v }); return o }
  const obf = (n, r) => btoa(String(n * 7 + 13 + r));
  const deob = (s, r) => (Number(atob(s)) - 13 - r) / 7;
  const enc = (s, salt) => btoa(unescape(encodeURIComponent(salt + '|' + s))).split('').reverse().join('');
  const dec = z => { try { const s = decodeURIComponent(escape(atob(String(z).split('').reverse().join('')))); return s.slice(s.indexOf('|') + 1) } catch (e) { return '' } };
  const hashStr = s => { let h = 1779033703; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19 } return h >>> 0 };
  const srand = seed => { let a = hashStr(String(seed)); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
  const sshuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
  const norm = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
  function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++)c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c } return p[n] }
  const guessOk = (g, w) => { const a = norm(g), b = norm(w); return !!a && (a === b || (b.length > 4 && lev(a, b) <= 1)) };
  /* eigene Insider aller Spieler */
  const cust = k => players().flatMap(p => (Array.isArray(p.cu) ? p.cu : []).filter(c => c && c.k === k && c.t).map(c => String(c.t).slice(0, 200)));
  const rot = st => { const ps = players(); return ps.length ? ps[((st.qn || 1) - 1) % ps.length].id : me.id };
  const adv = (st, ph, dur) => { const s = clone(st); s.round++; s.q.ph = ph; s.t0 = Date.now(); s.dur = dur || 0; return s };
  const others = id => players().filter(p => p.id !== id);
  const allIn = (ids, inp) => ids.length > 0 && ids.every(id => inp[id] !== undefined);
  function pick(st, key, arr) {
    st.used = st.used || {}; let u = st.used[key] || []; if (u.length >= arr.length) u = [];
    let i; do { i = Math.floor(Math.random() * arr.length) } while (u.includes(i) && u.length < arr.length);
    u.push(i); st.used[key] = u.slice(-80); return arr[i];
  }
  function fillWith(t, names, f) {
    return esc(t).replace(/\{p\}/g, '<b>' + esc(names[0] || '?') + '</b>').replace(/\{p2\}/g, '<b>' + esc(names[1] || names[0] || '?') + '</b>').replace(/\{p3\}/g, '<b>' + esc(names[2] || names[0] || '?') + '</b>').replace(/\{(\d)\}/g, (m, n) => '<b>' + sipsTxt(+n, f) + '</b>');
  }
  const someNames = () => shuffle(players().map(p => p.name)).slice(0, 3);

  /* ---------- Helfer für neue Spiele ---------- */
  function mkWho(id, em, name, desc, tag, c, src) {
    const toV = (st, inp) => { const s2 = adv(st, 'v', 100000); s2.q.a = shuffle(Object.entries(inp).filter(([, v]) => typeof v === 'string' && v.trim())).map(([pid, t]) => ({ t: t.slice(0, 140), z: enc(pid, st.round) })); return s2 };
    return {
      em, name, desc, tag, c, dur: 90000, mr: 1,
      make: st => ({ ph: 'w', t: pick(st, id, src()) }),
      q: (st, my) => {
        const q = st.q;
        if (q.ph === 'w') return `<div class="bigcard pop"><div class="k">${esc(name)} · anonym</div><div class="t">${esc(q.t)}</div></div>${timerBar()}` + (typeof my === 'string' ? `<div class="status ok">Abgeschickt ✓ – warte auf die anderen</div>` : `<form id="wf" class="list"><textarea id="wt" maxlength="140" rows="3" placeholder="Deine Antwort … (bleibt geheim)"></textarea><button class="btn big lime">Abschicken</button></form>`);
        const mine = my && typeof my === 'object' ? my : {};
        return `<div class="bigcard pop" style="min-height:100px"><div class="k">Wer hat was geschrieben?</div><div class="t" style="font-size:18px">${esc(q.t)}</div></div>${timerBar()}
          <div class="list">${q.a.map((a, i) => { const own = dec(a.z) === me.id; return `<div class="wrow"><div class="wt">„${esc(a.t)}“</div>${own ? '<span class="pill on">deins</span>' : `<select data-i="${i}"><option value="">wer war’s?</option>${others(me.id).map(p => `<option value="${p.id}" ${mine[i] === p.id ? 'selected' : ''}>${p.em} ${esc(p.name)}</option>`).join('')}</select>`}</div>` }).join('')}</div>`;
      },
      bind: (el, st) => {
        const f = el.querySelector('#wf'); if (f) f.onsubmit = e => { e.preventDefault(); const v = f.querySelector('#wt').value.trim(); if (!v) return toast('Schreib was'); setInput(v.slice(0, 140)); fullRender(true) };
        el.querySelectorAll('select[data-i]').forEach(s => s.onchange = () => { const cur = N.myIn && N.myIn.r === st.round && N.myIn.v && typeof N.myIn.v === 'object' ? Object.assign({}, N.myIn.v) : {}; if (s.value) cur[s.dataset.i] = s.value; else delete cur[s.dataset.i]; setInput(cur); buzz(8) });
      },
      host: (st, inp) => { if (st.q.ph !== 'w') return null; const ps = players(); return ps.length > 1 && ps.every(p => typeof inp[p.id] === 'string') ? toV(st, inp) : null },
      ready: (st, inp) => st.q.ph === 'v' && players().every(p => { const need = st.q.a.filter(a => dec(a.z) !== p.id && pById(dec(a.z))).length; const v = inp[p.id]; return need === 0 || (v && typeof v === 'object' && Object.keys(v).length >= need) }),
      timeout: (st, inp) => st.q.ph === 'w' ? (Object.values(inp).filter(v => typeof v === 'string').length >= 2 ? toV(st, inp) : 'resolve') : 'resolve',
      resolve: (st, inp) => {
        if (st.q.ph === 'w') return { none: true, drink: [] };
        const au = st.q.a.map(a => dec(a.z)), sc = {}, hit = st.q.a.map(() => []);
        players().forEach(p => { sc[p.id] = 0; const v = inp[p.id] && typeof inp[p.id] === 'object' ? inp[p.id] : {}; au.forEach((aid, i) => { if (aid !== p.id && v[i] === aid) { sc[p.id]++; hit[i].push(p.id) } }) });
        const vals = Object.values(sc); const mn = Math.min(...vals), mx = Math.max(...vals);
        const drink = mn === mx ? [] : Object.keys(sc).filter(i => sc[i] === mn).map(i => [i, 2, 'schlecht geraten']);
        const give = [], stat = []; au.forEach((aid, i) => { if (pById(aid) && !hit[i].length && players().length > 2) { give.push([aid, 2]); stat.push(['poker', aid, 1]) } });
        return { au, hit, drink, give, stat, pts: mx > 0 ? Object.keys(sc).filter(i => sc[i] === mx) : [] };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Zu wenig Antworten 🤷</div>` : `<div class="list">${st.q.a.map((a, i) => `<div style="flex-direction:column;align-items:flex-start;gap:4px"><span>„${esc(a.t)}“</span><span class="cnt" style="text-align:left">✍️ ${nm(r.au[i])} · ${r.hit[i].length ? '🎯 ' + r.hit[i].map(id => (pById(id) || {}).em || '').join(' ') : '🫥 keiner hat’s erraten'}</span></div>`).join('')}</div>`
    };
  }
  function bingoCard(st) { const r = srand(st.q.seed + me.id); const items = st.q.fw ? D.fw : [...new Set(deck(D.bingo, D.bingo18, st.cfg.spicy))]; return sshuffle(items, r).slice(0, 16) }
  function bingoMarks(st) { return store.get('bingo_' + st.q.seed, []) }
  const LINES = [...[0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => i * 4 + j)), ...[0, 1, 2, 3].map(j => [0, 1, 2, 3].map(i => i * 4 + j)), [0, 5, 10, 15], [3, 6, 9, 12]];
  function bingoLine(m) { return Array.isArray(m) && LINES.some(l => l.every(i => m.includes(i))) }
  function syncDraw() { if (N.st && N.draw.r !== N.st.round) N.draw = { r: N.st.round, s: [] } }
  function stStyle(x, s, W) { x.strokeStyle = s.c; x.lineWidth = s.w * W / 800; x.lineCap = x.lineJoin = 'round' }
  function drawSeg(x, s, x1, y1, x2, y2, W) { stStyle(x, s, W); x.beginPath(); x.moveTo(x1 * W, y1 * W); x.lineTo(x2 * W, y2 * W); x.stroke() }
  function drawStroke(x, s, W) { if (!s || !Array.isArray(s.p) || s.p.length < 4) return; stStyle(x, s, W); x.beginPath(); x.moveTo(s.p[0] * W, s.p[1] * W); for (let i = 2; i < s.p.length; i += 2)x.lineTo(s.p[i] * W, s.p[i + 1] * W); x.stroke() }
  function drawAll(cv) { if (!cv) return; syncDraw(); const x = cv.getContext('2d'); x.fillStyle = '#15101f'; x.fillRect(0, 0, cv.width, cv.height); N.draw.s.forEach(s => drawStroke(x, s, cv.width)) }


  /* ---------- Text-Phase-Helfer (Schlagfertig, Fake-Fakt) ---------- */
  function wForm(my, ph) { return typeof my === 'string' ? `<div class="status ok">Abgeschickt ✓ – warte auf die anderen</div>` : `<form id="wf" class="list"><textarea id="wt" maxlength="60" rows="2" placeholder="${ph}" autocomplete="off"></textarea><button class="btn big lime">Abschicken</button></form>` }
  function bindW(el) { const f = el.querySelector('#wf'); if (f) f.onsubmit = e => { e.preventDefault(); const v = f.querySelector('#wt').value.trim(); if (!v) return toast('Schreib was'); setInput(v.slice(0, 60)); fullRender(true) } }
  const strIns = inp => Object.entries(inp).filter(([, v]) => typeof v === 'string' && v.trim());
  /* ---------- Online-Spiele ---------- */
  function wwDay(st, inp) {
    const R = JSON.parse(dec(st.q.rl)), wolves = Object.keys(R).filter(i => R[i] === 'w'), seer = Object.keys(R).find(i => R[i] === 's');
    const cand = players().filter(p => R[p.id] !== 'w').map(p => p.id), c = {};
    wolves.forEach(w => { const v = inp[w]; if (cand.includes(v)) c[v] = (c[v] || 0) + 1 });
    const mx = Math.max(0, ...Object.values(c)), top = mx ? Object.keys(c).filter(i => c[i] === mx) : cand, victim = rnd(top.length ? top : cand);
    const s2 = adv(st, 'd', 75000); s2.q.k = victim;
    const t = seer && inp[seer]; if (seer && pById(t) && t !== seer) s2.q.sv = enc(JSON.stringify({ s: seer, t, w: R[t] === 'w' }), st.round);
    return s2;
  }
  const DRV = ['Trink ein Glas Wasser 💧', 'Mach 10 Kniebeugen', 'Sag jemandem ein ehrliches Kompliment', 'Tanz 10 Sekunden', 'Erzähl einen Witz', 'Mach 5 Liegestütze', 'Trink einen Schluck Limo oder Saft', 'Mach ein Gruppenfoto', 'Gib jemandem eine Umarmung', 'Sing 5 Sekunden laut'];
  function driverBox(st, n) { return `<div class="drink" style="background:linear-gradient(135deg,#1f6b9a,#2a8fd0)">🚗 Du fährst – kein Alkohol!<small>Stattdessen: ${DRV[((st.round || 0) * 7 + n) % DRV.length]}</small></div>` }
  const OG = {
    who: {
      em: '👉', name: 'Wer würde eher', desc: 'Alle stimmen geheim ab – jede Stimme ist ein Schluck.', tag: 'Abstimmung', c: '#5b7cff',
      make: st => { const c = cust('who'); return { t: pick(st, 'who' + c.length, deck(D.who.concat(c, c, c), D.who18, st.cfg.spicy)) } },
      q: (st, my) => `<div class="bigcard pop ${D.who18.includes(st.q.t) ? 'spicy' : ''}"><div class="k">Abstimmung · geheim</div><div class="t">${esc(st.q.t)}</div></div>
        <div class="vote">${players().map(p => `<button data-v="${p.id}" class="${my === p.id ? 'on' : ''}"><span style="font-size:22px">${p.em}</span>${esc(p.name)}${p.id === me.id ? ' (du)' : ''}</button>`).join('')}</div>`,
      resolve: (st, inp) => { const c = {}; Object.values(inp).forEach(v => { if (pById(v)) c[v] = (c[v] || 0) + 1 }); return { c, stat: Object.entries(c).map(([id, n]) => ['voted', id, n]), drink: Object.entries(c).map(([id, n]) => [id, n, n + ' Stimme' + (n > 1 ? 'n' : '')]) } },
      res: (st, r) => bars(Object.entries(r.c).sort((a, b) => b[1] - a[1]).map(([id, n]) => [nm(id), n]))
    },
    never: {
      em: '🙊', name: 'Ich hab noch nie', desc: 'Geheim antworten – dann sieht jeder, wer’s schon gemacht hat.', tag: 'Enthüllung', c: '#c8ff3d',
      make: st => { const c = cust('never'); return { t: pick(st, 'never' + c.length, deck(D.never.concat(c, c, c), D.never18, st.cfg.spicy)) } },
      q: (st, my) => `<div class="bigcard pop ${D.never18.includes(st.q.t) ? 'spicy' : ''}"><div class="k">Ehrlich sein!</div><div class="t">${esc(st.q.t)}</div></div>
        <div class="choice"><button class="btn big ${my === true ? 'lime' : 'alt'}" data-v="true">🍺 Hab ich schon</button><button class="btn big ${my === false ? 'lime' : 'alt'}" data-v="false">😇 Noch nie</button></div>`,
      resolve: (st, inp) => { const y = Object.keys(inp).filter(id => inp[id] === true); const drink = y.length === 1 ? [[y[0], 3, 'Einzige/r! 👀']] : y.map(id => [id, 1, 'schon gemacht']); return { y, n: Object.keys(inp).length, drink } },
      res: (st, r) => `<div class="drink" style="background:var(--card2)">${r.y.length} von ${r.n} haben’s schon gemacht ${r.y.length === 0 ? '😇' : r.y.length === r.n ? '🙈' : ''}</div>`
    },
    wyr: {
      em: '⚖️', name: 'Würdest du eher', desc: 'Entscheide dich – die Minderheit trinkt.', tag: 'Mehrheit', c: '#ffc83d',
      make: st => { const x = pick(st, 'wyr', deck(D.wyr, D.wyr18, st.cfg.spicy)); return { a: x[0], b: x[1], sp: D.wyr18.includes(x) } },
      q: (st, my) => `<div class="bigcard pop ${st.q.sp ? 'spicy' : ''}" style="min-height:120px"><div class="k">Würdest du eher …</div><div class="s">Minderheit trinkt ${sipsTxt(2, st.cfg.f)}</div></div>
        <div class="choice one"><button class="btn huge ${my === 'a' ? 'lime' : ''}" data-v="a">${esc(st.q.a)}</button><div class="cnt">oder</div><button class="btn huge blue ${my === 'b' ? 'lime' : ''}" data-v="b">${esc(st.q.b)}</button></div>`,
      resolve: (st, inp) => { const A = Object.keys(inp).filter(i => inp[i] === 'a'), B = Object.keys(inp).filter(i => inp[i] === 'b'); let drink; if (A.length === B.length) drink = [...A, ...B].map(i => [i, 1, 'Gleichstand']); else drink = (A.length < B.length ? A : B).map(i => [i, 2, 'Minderheit']); return { A, B, drink } },
      res: (st, r) => bars([[esc(st.q.a), r.A.length], [esc(st.q.b), r.B.length]]) + `<div class="cnt">${r.A.map(nm).join(', ') || '—'} &nbsp;|&nbsp; ${r.B.map(nm).join(', ') || '—'}</div>`
    },
    quiz: {
      em: '🧠', name: 'Quiz-Duell', desc: 'Team gegen Team. Falsch = trinken, die schnellste richtige Antwort verteilt.', tag: 'Teams · 20 s', c: '#2ff3e0', dur: 20000, team: true,
      make: (st) => { const cq = cust('quiz').map(t => t.split('|').map(x => x.trim()).filter(Boolean)).filter(a => a.length >= 3).map(a => a.slice(0, 5)); const x = cq.length && Math.random() < .4 ? pick(st, 'cquiz' + cq.length, cq) : pick(st, 'quiz', D.quiz); const o = shuffle(x.slice(1)); return { t: x[0], o, own: cq.includes(x), z: obf(o.indexOf(x[1]), st.round) } },
      q: (st, my) => `<div class="bigcard pop" style="min-height:150px"><div class="k">${st.q.own ? '✍️ Insider-Frage' : 'Frage ' + (st.qn || '')}</div><div class="t">${esc(st.q.t)}</div></div>${timerBar()}
        <div class="vote">${st.q.o.map((o, i) => `<button data-v="${i}" class="${my === i ? 'on' : ''}" ${my !== undefined && my !== null ? 'disabled' : ''}>${'ABCD'[i]} · ${esc(o)}</button>`).join('')}</div>`,
      resolve: (st, inp) => {
        const ans = deob(st.q.z, st.round), ps = players(); const ok = ps.filter(p => inp[p.id] === ans).map(p => p.id);
        const drink = ps.filter(p => !ok.includes(p.id)).map(p => [p.id, 2, inp[p.id] === undefined ? 'zu langsam' : 'falsch']);
        const fast = ok.slice().sort((a, b) => pById(a).in.t - pById(b).in.t)[0];
        const share = t => { const m = ps.filter(p => p.team === t); return m.length ? m.filter(p => ok.includes(p.id)).length / m.length : 0 };
        const sA = share('A'), sB = share('B'); const win = sA === sB ? null : sA > sB ? 'A' : 'B';
        return { ans, ok, drink, give: fast ? [[fast, 2]] : [], pts: ok, win };
      },
      res: (st, r) => `<div class="drink" style="background:var(--card2)">Richtig: <b>${esc(st.q.o[r.ans])}</b><small>${r.ok.length ? r.ok.map(nm).join(', ') + ' wussten’s' : 'Keiner wusste es 🤦'}</small></div>` + teamWin(r.win)
    },
    guess: {
      em: '🎯', name: 'Schätz-Duell', desc: 'Zahl schätzen. Wer am nächsten dran ist, verteilt – wer am weitesten daneben liegt, trinkt.', tag: 'Teams · 30 s', c: '#ff2e7e', dur: 30000, team: true,
      make: st => { const x = pick(st, 'guess', D.guess); return { t: x[0], u: x[2], z: obf(x[1], st.round) } },
      q: (st, my) => `<div class="bigcard pop" style="min-height:150px"><div class="k">Schätzen</div><div class="t">${esc(st.q.t)}</div></div>${timerBar()}
        ${my !== undefined ? `<div class="status ok">Deine Schätzung: ${esc(my)} ${esc(st.q.u)} ✓</div>` : `<form class="row" id="gf"><input type="text" inputmode="decimal" id="gi" placeholder="Deine Zahl …" autocomplete="off"><button class="btn lime">OK</button></form>`}`,
      bind: el => { const f = el.querySelector('#gf'); if (f) f.onsubmit = e => { e.preventDefault(); const v = parseFloat(String(el.querySelector('#gi').value).replace(/\./g, '').replace(',', '.')); if (isNaN(v)) return toast('Zahl eingeben'); setInput(v); fullRender(true) } },
      resolve: (st, inp) => {
        const ans = deob(st.q.z, st.round); const L = Object.entries(inp).filter(([, v]) => typeof v === 'number').map(([id, v]) => [id, v, Math.abs(v - ans)]).sort((a, b) => a[2] - b[2]);
        if (!L.length) return { ans, L, drink: [] };
        const best = L[0], worst = L[L.length - 1]; const win = pById(best[0]) ? pById(best[0]).team : null;
        return { ans, L, drink: L.length > 1 ? [[worst[0], 3, 'am weitesten weg']] : [], give: [[best[0], 3]], pts: [best[0]], win };
      },
      res: (st, r) => `<div class="drink" style="background:var(--card2)">Antwort: <b>${fmtN(r.ans)} ${esc(st.q.u)}</b></div><div class="res">${r.L.map(([id, v], i) => `<div class="r"><span>${i === 0 ? '🎯' : i === r.L.length - 1 ? '💀' : ''} ${nm(id)}</span><span class="n">${fmtN(v)}</span></div>`).join('')}</div>` + teamWin(r.win)
    },
    react: {
      em: '⚡', name: 'Reaktions-Duell', desc: 'Warte, bis es grün wird – dann tippen! Wer zu früh tippt oder am langsamsten ist, trinkt.', tag: 'Teams · Speed', c: '#c8ff3d', dur: 16000, team: true,
      make: () => ({ d: 1800 + Math.floor(Math.random() * 3500) }),
      q: (st, my) => my !== undefined ? `<div class="reactpad done">${my < 0 ? '🚫 Zu früh!' : my + ' ms'}</div><div class="waiting dots">Warte auf die anderen</div>` : `<div class="reactpad wait" id="rp">Warte auf GRÜN …</div>`,
      bind: (el, st, my) => {
        const rp = el.querySelector('#rp'); if (!rp || my !== undefined) return; let go = 0, done = false;
        const to = setTimeout(() => { if (done) return; go = performance.now(); rp.className = 'reactpad go'; rp.textContent = 'TIPP!'; buzz(30) }, 900 + st.q.d);
        rp.addEventListener('pointerdown', () => { if (done) return; done = true; clearTimeout(to); if (!go) { boom(); setInput(-1) } else { const ms = Math.round(performance.now() - go); beep(1200, .06); setInput(ms) } fullRender(true) });
        el._clean = () => clearTimeout(to);
      },
      resolve: (st, inp) => {
        const ps = players(); const early = ps.filter(p => inp[p.id] === -1).map(p => p.id);
        const L = ps.filter(p => typeof inp[p.id] === 'number' && inp[p.id] >= 0).map(p => [p.id, inp[p.id]]).sort((a, b) => a[1] - b[1]);
        const miss = ps.filter(p => inp[p.id] === undefined).map(p => p.id);
        const drink = [...early.map(i => [i, 2, 'zu früh']), ...miss.map(i => [i, 2, 'gepennt'])];
        if (L.length > 1) drink.push([L[L.length - 1][0], 2, 'am langsamsten']);
        const avg = t => { const m = L.filter(([id]) => pById(id).team === t); return m.length ? m.reduce((s, x) => s + x[1], 0) / m.length : 1e9 };
        const a = avg('A'), b = avg('B'); const win = a === b ? null : a < b ? 'A' : 'B';
        if (win) ps.filter(p => p.team !== win).forEach(p => { const e = drink.find(d => d[0] === p.id); if (!e) drink.push([p.id, 1, 'Verlierer-Team']) });
        return { L, early, drink, give: L.length ? [[L[0][0], 2]] : [], pts: L.length ? [L[0][0]] : [], win };
      },
      res: (st, r) => `<div class="res">${r.L.map(([id, v], i) => `<div class="r"><span>${i === 0 ? '⚡' : ''} ${nm(id)}</span><span class="n">${v} ms</span></div>`).join('')}${r.early.map(id => `<div class="r"><span>🚫 ${nm(id)}</span><span class="n">zu früh</span></div>`).join('')}</div>` + teamWin(r.win)
    },
    tap: {
      em: '👆', name: 'Tap-Battle', desc: '10 Sekunden so schnell tippen wie möglich. Langsameres Team trinkt.', tag: 'Teams · 10 s', c: '#ff4d4d', dur: 19000, team: true,
      make: () => ({}),
      q: (st, my) => my !== undefined ? `<div class="bigcard"><div class="k">Deine Taps</div><div class="t" style="font-size:60px">${my}</div></div><div class="waiting dots">Warte auf die anderen</div>` :
        `<div class="status" id="tst">Mach dich bereit …</div><button class="tappad" id="tp" style="background:color-mix(in srgb,var(--${me.team}) 60%,#111)">3</button>`,
      bind: (el, st, my) => {
        const tp = el.querySelector('#tp'); if (!tp || my !== undefined) return; let n = 0, live = false, end = false; const ts = [];
        let c = 3; const iv = setInterval(() => { c--; if (c > 0) { tp.textContent = c; beep(600) } else { clearInterval(iv); live = true; tp.textContent = '0'; el.querySelector('#tst').textContent = 'TIPP TIPP TIPP!'; beep(1200, .2); ts.push(setTimeout(() => { live = false; end = true; boom(); setInput(n); fullRender(true) }, 10000)) } }, 900);
        ts.push(iv); beep(600);
        tp.addEventListener('pointerdown', e => { e.preventDefault(); if (!live) return; n++; tp.firstChild ? tp.textContent = n : 0; if (n % 5 === 0) buzz(8) });
        el._clean = () => { clearInterval(iv); ts.forEach(x => clearTimeout(x)) };
      },
      resolve: (st, inp) => {
        const ps = players(); const sum = { A: 0, B: 0 }; ps.forEach(p => sum[p.team] += +inp[p.id] || 0);
        const cnt = t => ps.filter(p => p.team === t).length || 1; const a = sum.A / cnt('A'), b = sum.B / cnt('B');
        const win = a === b ? null : a > b ? 'A' : 'B';
        const L = ps.map(p => [p.id, +inp[p.id] || 0]).sort((x, y) => y[1] - x[1]);
        const drink = win ? ps.filter(p => p.team !== win).map(p => [p.id, 2, 'Verlierer-Team']) : [];
        return { sum, L, win, drink, give: L.length ? [[L[0][0], 2]] : [], pts: L.length ? [L[0][0]] : [] };
      },
      res: (st, r) => `<div class="teamscore"><div class="tA">${TEAM.A.e} ${TEAM.A.n}<b>${r.sum.A}</b></div><div class="tB">${TEAM.B.e} ${TEAM.B.n}<b>${r.sum.B}</b></div></div><div class="res">${r.L.map(([id, v], i) => `<div class="r"><span>${i === 0 ? '🏆' : ''} ${nm(id)}</span><span class="n">${v}</span></div>`).join('')}</div>` + teamWin(r.win)
    },
    bomb: {
      em: '💣', name: 'Heiße Kartoffel', desc: 'Die Bombe springt von Handy zu Handy. Begriff sagen, weiterwerfen!', tag: 'Alle · Chaos', c: '#ff2e7e',
      make: st => { const ps = players(); return { cat: pick(st, 'cat', D.bombCats), h: rnd(ps).id, n: 0, z: obf(Date.now() + 20000 + Math.floor(Math.random() * 30000), st.round) } },
      q: (st) => st.q.h === me.id ? `<div class="bigcard spicy pop"><div class="k">Kategorie</div><div class="t">${esc(st.q.cat)}</div></div><div class="bomb tick">💣</div><button class="btn huge" data-v="pass">Begriff gesagt → werfen!</button>`
        : `<div class="bigcard"><div class="k">Kategorie</div><div class="t">${esc(st.q.cat)}</div></div><div class="bomb">💣</div><div class="status">Die Bombe hat ${nm(st.q.h)}</div>`,
      val: (st, v) => v === 'pass' ? { pass: st.q.n } : v,
      host: (st, inp) => {
        const at = deob(st.q.z, st.round);
        if (Date.now() >= at) return 'resolve';
        const v = inp[st.q.h]; if (v && v.pass === st.q.n) { const others = players().filter(p => p.id !== st.q.h); if (!others.length) return null; const s2 = clone(st); s2.q.h = rnd(others).id; s2.q.n++; return s2 }
        return null;
      },
      noReady: true,
      resolve: (st) => ({ loser: st.q.h, stat: [['boom', st.q.h, 1]], drink: [[st.q.h, 3, 'BOOM 💥']] }),
      res: (st, r) => `<div class="bomb">💥</div><div class="drink">BOOM bei ${nm(r.loser)}!</div>`
    },
    spot: {
      em: '🔦', name: 'Hot Seat', desc: 'Einer kommt dran: Wahrheit oder Pflicht. Die anderen bewerten.', tag: '18+ möglich', c: '#ff2e7e',
      make: st => { const ps = players(); return { h: rnd(ps).id, k: null, t: null, names: [] } },
      q: (st, my) => {
        const q = st.q, hot = q.h === me.id;
        if (!q.k) return hot ? `<div class="bigcard spicy pop"><div class="k">Du sitzt im Hot Seat 🔥</div><div class="t">Wahrheit oder Pflicht?</div><div class="s">Kneifen = ${sipsTxt(3, st.cfg.f)}</div></div><div class="choice"><button class="btn big blue" data-v="w">🗣️ Wahrheit</button><button class="btn big" data-v="p">🔥 Pflicht</button></div>`
          : `<div class="bigcard"><div class="k">Hot Seat</div><div class="t">${nm(q.h)}</div><div class="s dots">wählt gerade</div></div>`;
        const card = `<div class="bigcard spicy pop"><div class="k">${q.k === 'w' ? '🗣️ Wahrheit' : '🔥 Pflicht'} für ${nm(q.h)}</div><div class="t">${fillWith(q.t, q.names, st.cfg.f)}</div></div>`;
        if (hot) return card + `<div class="waiting">Die anderen bewerten dich …</div>`;
        return card + `<div class="choice"><button class="btn big ${my === 'ok' ? 'lime' : 'alt'}" data-v="ok">✅ Erledigt</button><button class="btn big ${my === 'no' ? 'lime' : 'alt'}" data-v="no">🍺 Gekniffen</button></div>`;
      },
      host: (st, inp) => {
        if (st.q.k) return null; const v = inp[st.q.h]; if (v !== 'w' && v !== 'p') return null;
        const s2 = clone(st); s2.q.k = v; s2.q.t = pick(s2, 'spot' + v, v === 'w' ? deck(D.truth, D.truth18, st.cfg.spicy) : deck(D.dare, D.dare18, st.cfg.spicy));
        const hn = pById(st.q.h); s2.q.names = [hn ? hn.name : '?', ...shuffle(players().filter(p => p.id !== st.q.h).map(p => p.name))]; return s2;
      },
      ready: (st, inp) => { if (!st.q.k) return false; const others = players().filter(p => p.id !== st.q.h); return others.length > 0 && others.every(p => inp[p.id] === 'ok' || inp[p.id] === 'no') },
      resolve: (st, inp) => { const others = players().filter(p => p.id !== st.q.h); const no = others.filter(p => inp[p.id] === 'no').length; const failed = no > others.length / 2; return { failed, no, n: others.length, drink: failed ? [[st.q.h, 3, 'gekniffen']] : [], give: failed ? [] : [[st.q.h, 2]] } },
      res: (st, r) => `<div class="drink" style="${r.failed ? '' : 'background:var(--card2)'}">${r.failed ? `Gekniffen! ${nm(st.q.h)} trinkt.` : `Respekt! ${nm(st.q.h)} hat’s durchgezogen.`}<small>${r.no} von ${r.n} sagen „gekniffen“</small></div>`
    },
    poll: {
      em: '📊', name: 'Umfrage', desc: 'Jeder wählt geheim. Wer nicht bei der Mehrheit ist, trinkt.', tag: 'Mehrheit', c: '#ffc83d', num: true,
      make: st => { const x = pick(st, 'poll', D.poll); return { t: x[0], o: x.slice(1) } },
      q: (st, my) => `<div class="bigcard pop" style="min-height:150px"><div class="k">Umfrage · Minderheit trinkt ${sipsTxt(2, st.cfg.f)}</div><div class="t">${esc(st.q.t)}</div></div>
        <div class="vote ${st.q.o.length > 2 ? '' : 'two'}">${st.q.o.map((o, i) => `<button data-v="${i}" class="${my === i ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>`,
      resolve: (st, inp) => {
        const c = st.q.o.map(() => []); Object.entries(inp).forEach(([id, v]) => { if (c[v]) c[v].push(id) });
        const mx = Math.max(...c.map(x => x.length)); const drink = [];
        if (mx > 0) c.forEach(ids => { if (ids.length < mx) ids.forEach(id => drink.push([id, 2, 'Minderheit'])) });
        return { c, drink };
      },
      res: (st, r) => bars(st.q.o.map((o, i) => [esc(o) + `<span class="cnt" style="margin-left:6px">${r.c[i].map(id => (pById(id) || {}).em || '').join('')}</span>`, r.c[i].length]))
    },
    imp: {
      em: '🕵️', name: 'Imposter', desc: 'Alle kennen das Wort – nur einer nicht. Findet ihn!', tag: 'Bluffen · ab 3', c: '#ff4d4d', mr: 1,
      make: st => { const ps = players(); const x = pick(st, 'imp', D.imp); return { ph: 'talk', cat: x[0], w: enc(x[1], st.qn), iz: enc(rnd(ps).id, st.qn), s: rnd(ps).id } },
      showIn: st => st.q.ph === 'v',
      q: (st, my) => {
        const q = st.q, imp = dec(q.iz) === me.id;
        if (q.ph === 'talk') return `<div class="bigcard secret pop" id="sec"><div class="hide"><div class="k">Geheim</div><div class="t">👁️ Gedrückt halten</div><div class="s">Keiner darf mitschauen!</div></div>
          <div class="show">${imp ? `<div class="k">Du bist der</div><div class="t" style="color:var(--red)">IMPOSTER 🤫</div><div class="s">Kategorie: <b>${esc(q.cat)}</b> – bluff dich durch!</div>` : `<div class="k">Dein Wort · ${esc(q.cat)}</div><div class="t">${esc(dec(q.w))}</div><div class="s">Einer von euch kennt es nicht.</div>`}</div></div>
          <div class="list"><div><span>1️⃣ Reihum sagt jeder <b>ein</b> Wort zum Begriff – nicht zu offensichtlich!</span></div><div><span>2️⃣ ${nm(q.s)} fängt an.</span></div><div><span>3️⃣ Dann stimmt ihr ab, wer der Imposter ist.</span></div></div>`;
        return `<div class="bigcard pop" style="min-height:120px"><div class="k">Abstimmung · ${esc(q.cat)}</div><div class="t">Wer ist der Imposter?</div></div>${timerBar()}
          <div class="vote">${others(me.id).map(p => `<button data-v="${p.id}" class="${my === p.id ? 'on' : ''}"><span style="font-size:22px">${p.em}</span>${esc(p.name)}</button>`).join('')}</div>`;
      },
      bind: el => { const s = el.querySelector('#sec'); if (!s) return; const on = e => { e.preventDefault(); s.classList.add('open'); buzz(10) }, off = () => s.classList.remove('open'); s.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => s.addEventListener(t, off)); s.addEventListener('contextmenu', e => e.preventDefault()) },
      hostBtns: st => st.q.ph === 'talk' ? [['🗳️ Abstimmen', () => pubState(adv(N.st, 'v', 45000))]] : [],
      ready: (st, inp) => st.q.ph === 'v' && players().every(p => inp[p.id] !== undefined),
      timeout: st => st.q.ph === 'v' ? 'resolve' : null,
      resolve: (st, inp) => {
        const imp = dec(st.q.iz), word = dec(st.q.w), c = {}; Object.values(inp).forEach(v => { if (pById(v)) c[v] = (c[v] || 0) + 1 });
        const mx = Math.max(0, ...Object.values(c)); const top = Object.keys(c).filter(id => c[id] === mx);
        const caught = mx > 0 && top.length === 1 && top[0] === imp;
        const drink = caught ? [[imp, 3, 'erwischt 🚨']] : players().filter(p => p.id !== imp).map(p => [p.id, 2, 'Imposter entkommen']);
        return { imp, word, c, caught, drink, give: caught ? [] : [[imp, 3]], stat: caught ? [['caught', imp, 1]] : [['poker', imp, 1]], pts: caught ? Object.keys(inp).filter(id => inp[id] === imp) : [imp] };
      },
      res: (st, r) => `<div class="drink" style="${r.caught ? 'background:var(--card2)' : ''}">${r.caught ? '🚨 Erwischt!' : '🫥 Entkommen!'} Imposter war ${nm(r.imp)}<small>Das Wort war: <b>${esc(r.word)}</b></small></div>` + bars(Object.entries(r.c).sort((a, b) => b[1] - a[1]).map(([id, n]) => [nm(id), n]))
    },
    lie: {
      em: '🤥', name: 'Lügendetektor', desc: '2 Wahrheiten, 1 Lüge über dich. Die anderen müssen die Lüge finden.', tag: 'Bluffen', c: '#5b7cff', num: true, mr: 1,
      make: st => ({ ph: 'w', h: rot(st) }),
      dur: 150000,
      showIn: st => st.q.ph === 'v',
      q: (st, my) => {
        const q = st.q, hot = q.h === me.id;
        if (q.ph === 'w') {
          if (!hot) return `<div class="bigcard pop"><div class="k">Lügendetektor</div><div class="t">${nm(q.h)}</div><div class="s dots">denkt sich 2 Wahrheiten und 1 Lüge aus</div></div><div class="hint" style="text-align:center">Bis dahin: Trinkt einen auf ${nm(q.h)} 🍻</div>`;
          if (my) return `<div class="status ok">Abgeschickt ✓</div>`;
          return `<div class="bigcard spicy pop" style="min-height:120px"><div class="k">Du bist dran 🔦</div><div class="t">2 Wahrheiten + 1 Lüge über dich</div><div class="s">Tippe 🤥 bei der Lüge an</div></div>
            <form id="lf" class="list">${[0, 1, 2].map(i => `<div class="lrow"><input type="text" maxlength="110" id="l${i}" placeholder="Aussage ${i + 1} …" autocomplete="off"><button type="button" class="liebtn ${i === 2 ? 'on' : ''}" data-l="${i}">🤥</button></div>`).join('')}
            <button class="btn big lime">Abschicken</button></form>`;
        }
        const ans = q.s.map((t, i) => hot ? `<div class="lstate">${'ABC'[i]} · ${esc(t)}</div>` : `<button data-v="${i}" class="${my === i ? 'on' : ''}">${'ABC'[i]} · ${esc(t)}</button>`).join('');
        return `<div class="bigcard pop" style="min-height:110px"><div class="k">Was ist gelogen?</div><div class="t">${nm(q.h)}</div></div>${timerBar()}<div class="vote one">${ans}</div>${hot ? '<div class="waiting">Pokerface! Die anderen raten …</div>' : ''}`;
      },
      bind: el => {
        const f = el.querySelector('#lf'); if (!f) return; let l = 2;
        f.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { l = +b.dataset.l; f.querySelectorAll('[data-l]').forEach(x => x.classList.toggle('on', x === b)); buzz(10) });
        f.onsubmit = e => { e.preventDefault(); const s = [0, 1, 2].map(i => f.querySelector('#l' + i).value.trim()); if (s.some(x => !x)) return toast('Alle 3 ausfüllen'); setInput({ s, l }); fullRender(true) };
      },
      host: (st, inp) => {
        if (st.q.ph !== 'w') return null; const v = inp[st.q.h]; if (!v || !Array.isArray(v.s)) return null;
        const s2 = adv(st, 'v', 50000); const o = shuffle([0, 1, 2]); s2.q.s = o.map(i => String(v.s[i]).slice(0, 110)); s2.q.z = enc(o.indexOf(v.l), st.qn); return s2;
      },
      ready: (st, inp) => st.q.ph === 'v' && allIn(others(st.q.h).map(p => p.id), inp),
      timeout: () => 'resolve',
      resolve: (st, inp) => {
        if (st.q.ph === 'w') return { none: true, drink: [[st.q.h, 3, 'nix geschrieben']] };
        const ans = +dec(st.q.z), os = others(st.q.h); const wrong = os.filter(p => inp[p.id] !== ans).map(p => p.id);
        const drink = wrong.map(id => [id, 2, inp[id] === undefined ? 'nicht geraten' : 'reingefallen']); let give = [], stat = [];
        if (os.length && wrong.length > os.length / 2) { give = [[st.q.h, 3]]; stat = [['poker', st.q.h, 1]] } else if (!wrong.length) { drink.push([st.q.h, 2, 'durchschaut']); stat = [['caught', st.q.h, 1]] }
        return { ans, wrong, drink, give, stat, pts: os.filter(p => inp[p.id] === ans).map(p => p.id) };
      },
      res: (st, r) => r.none ? `<div class="drink">${nm(st.q.h)} hat nix geschrieben 😴</div>` : `<div class="list">${st.q.s.map((t, i) => `<div style="${i === r.ans ? 'background:color-mix(in srgb,var(--pink) 30%,var(--card))' : ''}">${i === r.ans ? '🤥' : '✅'} ${esc(t)}</div>`).join('')}</div><div class="cnt">${r.wrong.length ? r.wrong.map(nm).join(', ') + ' sind reingefallen' : 'Alle haben’s durchschaut 🔍'}</div>`
    },
    draw: {
      em: '🎨', name: 'Montagsmaler', desc: 'Einer malt am Handy, alle anderen raten auf ihrem.', tag: 'Malen · 80 s', c: '#2ff3e0', dur: 80000, mr: 2, noReady: true,
      make: st => ({ d: rot(st), w: enc(pick(st, 'draw', D.draw), st.qn) }),
      q: (st, my) => {
        const dr = st.q.d === me.id, w = dec(st.q.w);
        return (dr ? `<div class="bigcard spicy pop" style="min-height:90px;padding:16px"><div class="k">Mal das – nicht schreiben!</div><div class="t">${esc(w)}</div></div>`
          : `<div class="bigcard pop" style="min-height:80px;padding:14px"><div class="k">${nm(st.q.d)} malt</div><div class="t" style="font-size:22px">${'_ '.repeat(w.length).trim()}</div></div>`) +
          `${timerBar()}<canvas class="canvas" id="cv" width="800" height="800"></canvas>` +
          (dr ? `<div class="row" id="pal" style="justify-content:center">${['#ffffff', '#ff2e7e', '#c8ff3d', '#2ff3e0', '#ffc83d', '#5b7cff', '#111111'].map((c, i) => `<button class="sw ${i ? '' : 'on'}" data-c="${c}" style="background:${c}"></button>`).join('')}<button class="pill" id="clr">🗑️ Neu</button></div>`
            : `<form class="row" id="gf"><input type="text" id="gi" placeholder="Was ist das?" autocomplete="off" maxlength="40"><button class="btn lime">Raten</button></form>`);
      },
      bind: (el, st) => {
        const cv = el.querySelector('#cv'); if (!cv) return; const x = cv.getContext('2d'); x.lineCap = x.lineJoin = 'round';
        drawAll(cv);
        if (st.q.d !== me.id) { const f = el.querySelector('#gf'); f.onsubmit = e => { e.preventDefault(); const i = f.querySelector('#gi'); const v = i.value.trim(); if (!v) return; setInput(v); i.value = ''; buzz(10) }; return }
        let col = '#ffffff', cur = null, last = 0;
        el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { col = b.dataset.c; el.querySelectorAll('[data-c]').forEach(z => z.classList.toggle('on', z === b)) });
        el.querySelector('#clr').onclick = () => { N.draw.s = []; drawAll(cv); emit({ k: 'drc', r: st.round, from: me.id }) };
        const pt = e => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(3), +((e.clientY - r.top) / r.height).toFixed(3)] };
        const flush = () => { if (!cur || cur.p.length < 4) return; const s = { c: cur.c, w: cur.w, p: cur.p.slice() }; N.draw.s.push(s); emit({ k: 'dr', r: st.round, from: me.id, s }); cur.p = cur.p.slice(-2) };
        cv.addEventListener('pointerdown', e => { e.preventDefault(); cv.setPointerCapture(e.pointerId); cur = { c: col, w: col === '#111111' ? 40 : 10, p: pt(e) }; last = Date.now() });
        cv.addEventListener('pointermove', e => { if (!cur) return; const p = pt(e); const n = cur.p.length; drawSeg(x, cur, cur.p[n - 2], cur.p[n - 1], p[0], p[1], cv.width); cur.p.push(p[0], p[1]); if (Date.now() - last > 70) { flush(); last = Date.now() } });
        const up = () => { if (!cur) return; if (cur.p.length === 2) cur.p.push(cur.p[0] + .001, cur.p[1]); flush(); cur = null };
        cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      },
      live: (st, inp) => { const w = dec(st.q.w); const g = others(st.q.d).filter(p => typeof inp[p.id] === 'string'); return g.length ? `<section class="box" style="padding:12px 14px"><div class="row" style="gap:6px">${g.map(p => `<span class="pill ${guessOk(inp[p.id], w) ? 'on' : ''}">${p.em} ${guessOk(inp[p.id], w) ? '✅ hat’s!' : esc(inp[p.id])}</span>`).join('')}</div></section>` : '' },
      host: (st, inp) => { const w = dec(st.q.w); return others(st.q.d).some(p => guessOk(inp[p.id], w)) ? 'resolve' : null },
      resolve: (st, inp) => {
        const w = dec(st.q.w); const ok = others(st.q.d).filter(p => guessOk(inp[p.id], w)).map(p => p.id);
        return ok.length ? { w, ok, drink: others(st.q.d).filter(p => !ok.includes(p.id)).map(p => [p.id, 1, 'nicht erraten']), give: [[st.q.d, 2], ...ok.map(id => [id, 2])], pts: [st.q.d, ...ok] } : { w, ok, drink: [[st.q.d, 2, 'keiner hat’s erkannt']] };
      },
      resBind: el => drawAll(el.querySelector('#cv')),
      res: (st, r) => `<canvas class="canvas" id="cv" width="800" height="800"></canvas><div class="drink" style="background:var(--card2)">Es war: <b>${esc(r.w)}</b><small>${r.ok.length ? r.ok.map(nm).join(', ') + ' hat’s erraten 🎯' : 'Keiner hat’s erkannt 🤦'}</small></div>`
    },
    whowas: mkWho('whowas', '🫣', 'Wer war’s?', 'Alle antworten anonym – dann ratet ihr, wer was geschrieben hat.', 'Enthüllung', '#ff2e7e', () => D.whowas),
    vors: mkWho('vors', '🎯', 'Vorsätze-Roulette', 'Jeder schreibt anonym einen Vorsatz für 2027 – wer war’s?', 'Silvester', '#ffc83d', () => D.vors),
    auk: {
      em: '🔨', name: 'Auktion', desc: 'Biete mit deinen Münzen und schick eine Aufgabe an jemanden deiner Wahl.', tag: 'Taktik', c: '#ffc83d', dur: 45000, mr: 2,
      make: st => { st.bank = st.qn === 1 || !st.bank ? {} : st.bank; players().forEach(p => st.bank[p.id] = st.qn === 1 ? 10 : (st.bank[p.id] ?? 10) + 3); return { t: pick(st, 'auk', deck(D.auc, D.auc18, st.cfg.spicy)) } },
      q: (st, my) => {
        const bank = (st.bank || {})[me.id] ?? 10;
        return `<div class="bigcard pop ${D.auc18.includes(st.q.t) ? 'spicy' : ''}" style="min-height:150px"><div class="k">Zu versteigern</div><div class="t">${esc(st.q.t)}</div><div class="s">Höchstes Gebot gewinnt und wählt das Opfer</div></div>${timerBar()}
          <div class="row" style="justify-content:center"><span class="pill on">🪙 Dein Guthaben: <b>${bank}</b></span></div>` +
          (my ? `<div class="status ok">Gebot: ${my.b} 🪙 → ${nm(my.to)} ✓</div>` : `<form id="af" class="list"><div class="lrow"><input type="number" id="ab" min="0" max="${bank}" value="0" inputmode="numeric"><span class="cnt">🪙 bieten</span></div>
          <div class="vote">${others(me.id).map(p => `<button type="button" data-to="${p.id}"><span style="font-size:20px">${p.em}</span>${esc(p.name)}</button>`).join('')}</div><button class="btn big lime">Gebot abgeben</button></form>`);
      },
      bind: (el, st) => {
        const f = el.querySelector('#af'); if (!f) return; let to = null; const bank = (st.bank || {})[me.id] ?? 10;
        f.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { to = b.dataset.to; f.querySelectorAll('[data-to]').forEach(x => x.classList.toggle('on', x === b)) });
        f.onsubmit = e => { e.preventDefault(); const b = Math.floor(+f.querySelector('#ab').value || 0); if (b < 0 || b > bank) return toast('Max. ' + bank + ' 🪙'); if (b > 0 && !to) return toast('Wähl ein Opfer'); setInput({ b, to: to || (others(me.id)[0] || {}).id }); fullRender(true) };
      },
      resolve: (st, inp) => {
        const L = players().filter(p => inp[p.id] && inp[p.id].b > 0 && inp[p.id].b <= ((st.bank || {})[p.id] ?? 10)).map(p => [p.id, inp[p.id].b, p.in.t, inp[p.id].to]).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
        if (!L.length) return { none: true, drink: players().map(p => [p.id, 1, 'keiner hat geboten']) };
        const [w, b, , to] = L[0]; st.bank[w] -= b; const vic = pById(to) ? to : rnd(others(w)).id;
        return { w, b, vic, L: L.map(x => [x[0], x[1]]), drink: [], stat: [['victim', vic, 1]] };
      },
      res: (st, r) => r.none ? `<div class="drink">Keiner hat geboten – alle trinken!</div>` : `<div class="drink" style="background:var(--card2)">🔨 ${nm(r.w)} kauft für ${r.b} 🪙<small>Opfer: ${nm(r.vic)}</small></div><div class="bigcard" style="min-height:0;padding:16px"><div class="t" style="font-size:18px">${esc(st.q.t)}</div><div class="s">Oder ${sipsTxt(4, st.cfg.f)} trinken.</div></div><div class="res">${r.L.map(([id, b]) => `<div class="r"><span>${nm(id)}</span><span class="n">${b} 🪙</span></div>`).join('')}</div>`
    },
    bingo: {
      em: '🎱', name: 'Party-Bingo', desc: 'Jeder hat seine Bingo-Karte für den Abend. Reihe voll = verteilen!', tag: 'Läuft nebenbei', c: '#c8ff3d', noReady: true, mr: 1,
      make: () => ({ seed: rid(6) }),
      q: (st) => { const c = bingoCard(st), m = bingoMarks(st); return `<div class="hint" style="text-align:center;margin:0">Antippen, wenn’s passiert. Volle Reihe/Spalte/Diagonale = BINGO!</div><div class="bingo">${c.map((t, i) => `<button data-b="${i}" class="${m.includes(i) ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>` },
      bind: (el, st) => {
        el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
          const i = +b.dataset.b; let m = bingoMarks(st); m = m.includes(i) ? m.filter(x => x !== i) : m.concat(i); store.set('bingo_' + st.q.seed, m); b.classList.toggle('on'); buzz(12);
          const won = bingoLine(m); if (won) { fanfare(); conf(140); toast('BINGO! 🎉') } setInput({ m, b: won });
        });
      },
      live: (st, inp) => `<section class="box" style="padding:12px 14px"><div class="row" style="gap:6px">${players().map(p => { const v = inp[p.id]; return `<span class="pill ${v && v.b ? 'on' : ''}">${p.em} ${esc(p.name)} ${v ? v.m.length : 0}/16</span>` }).join('')}</div></section>`,
      host: (st, inp) => players().some(p => inp[p.id] && inp[p.id].b && bingoLine(inp[p.id].m)) ? 'resolve' : null,
      resolve: (st, inp) => {
        const W = players().filter(p => inp[p.id] && inp[p.id].b && bingoLine(inp[p.id].m)).sort((a, b) => a.in.t - b.in.t);
        if (!W.length) return { none: true, drink: [] };
        return { w: W[0].id, drink: others(W[0].id).map(p => [p.id, 1, 'kein Bingo']), give: [[W[0].id, 5]], pts: [W[0].id] };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Kein Bingo diesmal</div>` : `<div class="drink">🎱 BINGO für ${nm(r.w)}!</div>`
    },
    ww: {
      em: '🐺', name: 'Werwolf', desc: 'Eine Nacht, ein Opfer, eine Abstimmung. Findet den Werwolf!', tag: 'Bluffen · ab 4', c: '#9b5bff', mr: 1,
      make: st => {
        const ps = players(); if (ps.length < 4) return { ph: 'few' };
        const ids = shuffle(ps.map(p => p.id)), nw = ps.length >= 7 ? 2 : 1, roles = {};
        ids.forEach((id, i) => roles[id] = i < nw ? 'w' : i === nw ? 's' : 'd');
        return { ph: 'talk', rl: enc(JSON.stringify(roles), st.qn), s: rnd(ps).id };
      },
      showIn: st => st.q.ph === 'n' || st.q.ph === 'd',
      q: (st, my) => {
        const q = st.q; if (q.ph === 'few') return `<div class="bigcard pop"><div class="k">Werwolf</div><div class="t">Mindestens 4 Spieler nötig 🐺</div></div>`;
        const R = JSON.parse(dec(q.rl)), r = R[me.id] || 'd', wolves = Object.keys(R).filter(i => R[i] === 'w'), dead = q.k;
        const rtxt = r === 'w' ? `<div class="k">Du bist ein</div><div class="t" style="color:var(--red)">WERWOLF 🐺</div><div class="s">${wolves.length > 1 ? 'Dein Rudel: ' + wolves.filter(i => i !== me.id).map(nm).join(', ') : 'Du bist allein im Wald.'}</div>` : r === 's' ? `<div class="k">Du bist die</div><div class="t" style="color:var(--cyan)">SEHERIN 🔮</div><div class="s">Jede Nacht prüfst du einen Mitspieler.</div>` : `<div class="k">Du bist ein</div><div class="t">DORFBEWOHNER 🧑‍🌾</div><div class="s">Finde den Werwolf!</div>`;
        if (q.ph === 'talk') return `<div class="bigcard secret pop" id="sec"><div class="hide"><div class="k">Geheim</div><div class="t">👁️ Gedrückt halten</div><div class="s">Deine Rolle – keiner darf mitschauen!</div></div><div class="show">${rtxt}</div></div>
          <div class="list"><div><span>1️⃣ Alle haben ihre Rolle gesehen? Dann drückt der Host auf <b>Nacht</b>.</span></div><div><span>2️⃣ Nachts wählen Wölfe ein Opfer, die Seherin prüft jemanden.</span></div><div><span>3️⃣ Morgens diskutiert ihr – und stimmt ab, wer verbannt wird.</span></div></div>`;
        if (q.ph === 'n') {
          const pickBtns = list => `<div class="vote">${list.map(p => `<button data-v="${p.id}" class="${my === p.id ? 'on' : ''}"><span style="font-size:22px">${p.em}</span>${esc(p.name)}</button>`).join('')}</div>`;
          if (r === 'w') return `<div class="bigcard pop" style="min-height:110px"><div class="k">🌙 Nacht · Wölfe</div><div class="t">Wen fresst ihr?</div></div>${timerBar()}${pickBtns(players().filter(p => R[p.id] !== 'w'))}`;
          if (r === 's') return `<div class="bigcard pop" style="min-height:110px"><div class="k">🌙 Nacht · Seherin</div><div class="t">Wen prüfst du?</div></div>${timerBar()}${pickBtns(others(me.id))}`;
          return `<div class="bigcard pop" style="min-height:110px"><div class="k">🌙 Nacht</div><div class="t">Augen zu … 😴</div></div>${timerBar()}<button class="btn big ${my === 'z' ? 'lime' : ''}" data-v="z">${my === 'z' ? 'Schlafe ✓' : '😴 Ich schlafe'}</button>`;
        }
        const sv = q.sv ? JSON.parse(dec(q.sv)) : null;
        const seer = sv && sv.s === me.id ? `<div class="list"><div><span>🔮 ${nm(sv.t)} ist <b>${sv.w ? 'ein WERWOLF 🐺' : 'KEIN Werwolf'}</b></span></div></div>` : '';
        const alive = players().filter(p => p.id !== dead && p.id !== me.id);
        return `<div class="bigcard pop" style="min-height:120px"><div class="k">☀️ Der Morgen</div><div class="t">${nm(dead)} wurde gefressen 💀</div></div>${timerBar()}${seer}` +
          (me.id === dead ? `<div class="status ok">Du bist raus 💀 – schau zu & flüstere nichts!</div>` : `<div class="hint" style="margin:8px 0">Diskutiert, dann: Wer wird verbannt?</div><div class="vote">${alive.map(p => `<button data-v="${p.id}" class="${my === p.id ? 'on' : ''}"><span style="font-size:22px">${p.em}</span>${esc(p.name)}</button>`).join('')}</div>`);
      },
      bind: el => { const s = el.querySelector('#sec'); if (!s) return; const on = e => { e.preventDefault(); s.classList.add('open'); buzz(10) }, off = () => s.classList.remove('open'); s.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => s.addEventListener(t, off)); s.addEventListener('contextmenu', e => e.preventDefault()) },
      hostBtns: st => st.q.ph === 'talk' ? [['🌙 Nacht beginnt', () => pubState(adv(N.st, 'n', 60000))]] : st.q.ph === 'n' ? [['☀️ Morgen (überspringen)', () => { const s2 = wwDay(N.st, inputs(N.st)); pubState(s2) }]] : [],
      host: (st, inp) => { const q = st.q; if (q.ph === 'few') return 'resolve'; if (q.ph !== 'n') return null; return players().every(p => inp[p.id] !== undefined) ? wwDay(st, inp) : null },
      ready: (st, inp) => st.q.ph === 'd' && players().filter(p => p.id !== st.q.k).every(p => inp[p.id] !== undefined),
      timeout: (st, inp) => st.q.ph === 'n' ? wwDay(st, inp) : st.q.ph === 'd' ? 'resolve' : null,
      resolve: (st, inp) => {
        const q = st.q; if (q.ph !== 'd') return { none: true, drink: [] };
        const R = JSON.parse(dec(q.rl)), c = {};
        players().filter(p => p.id !== q.k).forEach(p => { const v = inp[p.id]; if (pById(v) && v !== q.k && v !== p.id) c[v] = (c[v] || 0) + 1 });
        const mx = Math.max(0, ...Object.values(c)), top = Object.keys(c).filter(i => c[i] === mx), out = mx > 0 && top.length === 1 ? top[0] : null;
        const wolves = Object.keys(R).filter(i => R[i] === 'w'), vw = !!out && R[out] === 'w', vill = players().filter(p => R[p.id] !== 'w').map(p => p.id);
        return { c, out, vw, wolves, drink: vw ? wolves.map(i => [i, 3, 'Wolf erwischt 🐺']) : vill.map(i => [i, 2, 'Wolf entkommen']), give: vw ? [] : wolves.map(i => [i, 3]), stat: wolves.map(i => [vw ? 'caught' : 'poker', i, 1]), pts: vw ? vill : wolves };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Zu wenige Spieler 🤷</div>` : `<div class="bigcard pop ${r.vw ? '' : 'spicy'}"><div class="k">${r.vw ? '🏘️ Das Dorf gewinnt' : '🐺 Die Wölfe gewinnen'}</div><div class="t">${r.out ? nm(r.out) + ' wurde verbannt' : 'Niemand wurde verbannt'}</div><div class="s">Wolf: ${r.wolves.map(nm).join(', ')} · Opfer: ${nm(st.q.k)}</div></div>`
    },
    wbi: {
      em: '🤔', name: 'Wer bin ich?', desc: 'Jeder hat eine Figur auf der Stirn – alle sehen sie, nur du nicht. Frag Ja/Nein!', tag: 'Raten · ab 2', c: '#2ee6a6', dur: 240000, mr: 1,
      make: st => { const ps = players(), m = {}; shuffle(D.wbi).slice(0, ps.length).forEach((w, i) => m[ps[i].id] = w); return { m: enc(JSON.stringify(m), st.qn) } },
      showIn: () => true,
      q: (st, my) => {
        const M = JSON.parse(dec(st.q.m)), mine = M[me.id], done = typeof my === 'number', up = my === 'up';
        return `<div class="bigcard pop" style="min-height:120px"><div class="k">Du bist …</div><div class="t">${done ? esc(mine) + ' ✅' : up ? esc(mine) + ' 🏳️' : '❓❓❓'}</div></div>${timerBar()}
          <div class="list">${others(me.id).filter(p => M[p.id]).map(p => `<div><span>${p.em} ${esc(p.name)}</span><b>${esc(M[p.id])}</b></div>`).join('')}</div>
          ${done || up || !mine ? `<div class="status ok">${done ? 'Gelöst ✓ – hilf den anderen!' : 'Warte auf die anderen'}</div>` : `<form id="gf" class="list"><input type="text" id="gt" placeholder="Dein Tipp …" autocomplete="off"><button class="btn big lime">Raten</button></form><button class="btn alt" data-v="up">🏳️ Aufgeben</button>`}
          <div class="hint" style="margin-top:8px">Reihum Ja/Nein-Fragen stellen – die anderen antworten laut.</div>`;
      },
      bind: (el, st) => { const f = el.querySelector('#gf'); if (!f) return; const M = JSON.parse(dec(st.q.m)); f.onsubmit = e => { e.preventDefault(); const v = f.querySelector('#gt').value; if (guessOk(v, M[me.id] || '')) { setInput(Date.now()); fanfare(); conf(70); fullRender(true) } else { toast('Nein ❌'); buzz(40); f.querySelector('#gt').value = '' } } },
      resolve: (st, inp) => {
        const M = JSON.parse(dec(st.q.m)), sol = players().filter(p => typeof inp[p.id] === 'number').sort((a, b) => inp[a.id] - inp[b.id]).map(p => p.id), fail = players().filter(p => !sol.includes(p.id)).map(p => p.id);
        return { M, sol, drink: fail.map(i => [i, 2, 'nicht erraten']), give: sol.length ? [[sol[0], 3]] : [], pts: sol.slice(0, 1) };
      },
      res: (st, r) => `<div class="list">${Object.entries(r.M).map(([id, w]) => `<div><span>${nm(id)}</span><span class="cnt" style="margin-left:auto">${r.sol.includes(id) ? '✅ ' + (r.sol.indexOf(id) + 1) + '.' : '❌'}</span><b>${esc(w)}</b></div>`).join('')}</div>`
    },
    bet: {
      em: '🎰', name: 'Wettbüro', desc: 'Setz Schlücke auf den Ausgang. Richtig = verteilen, falsch = trinken.', tag: 'Glück', c: '#ffb020', dur: 30000, mr: 2,
      make: st => { const x = pick(st, 'bet', D.bet); return { t: x[0], o: x.slice(1) } },
      val: (st, v) => ({ o: +v, s: N.betS || 1 }),
      q: (st, my) => {
        const q = st.q, cur = my && typeof my === 'object' ? my : null, s = cur ? cur.s : (N.betS || 1);
        return `<div class="bigcard pop"><div class="k">Wettbüro · Einsatz wählen, dann tippen</div><div class="t">${esc(q.t)}</div></div>${timerBar()}
          <div class="row" id="stakes" style="justify-content:center;gap:8px;margin:10px 0">${[1, 2, 3, 5].map(n => `<button type="button" class="btn alt ${s === n ? 'on' : ''}" data-s="${n}">${n} 🍺</button>`).join('')}</div>
          <div class="vote ${q.o.length > 2 ? '' : 'two'}">${q.o.map((o, i) => `<button data-v="${i}" class="${cur && cur.o === i ? 'on' : ''}">${esc(o[0])}<small class="cnt" style="display:block">gewinnt ×${o[2]}</small></button>`).join('')}</div>`;
      },
      bind: (el, st) => el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { N.betS = +b.dataset.s; el.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); buzz(8); const m = N.myIn && N.myIn.r === st.round && N.myIn.v; if (m && typeof m === 'object') setInput({ o: m.o, s: N.betS }) }),
      resolve: (st, inp) => {
        const o = st.q.o; let r = Math.random() * o.reduce((s, a) => s + a[1], 0), w = o.length - 1; for (let i = 0; i < o.length; i++) { if (r < o[i][1]) { w = i; break } r -= o[i][1] }
        const bets = players().filter(p => inp[p.id] && typeof inp[p.id] === 'object' && o[inp[p.id].o]).map(p => ({ id: p.id, o: inp[p.id].o, s: Math.min(5, Math.max(1, inp[p.id].s | 0)) }));
        const win = bets.filter(b => b.o === w), lose = bets.filter(b => b.o !== w);
        return { w, bets, drink: lose.map(b => [b.id, b.s, 'falsch gewettet']), give: win.map(b => [b.id, Math.min(30, b.s * o[w][2])]), pts: win.map(b => b.id) };
      },
      res: (st, r) => `<div class="bigcard pop"><div class="k">Es fällt …</div><div class="t">${esc(st.q.o[r.w][0])}</div></div><div class="list">${r.bets.length ? r.bets.map(b => `<div><span>${nm(b.id)}</span><span class="cnt" style="margin-left:auto">${esc(st.q.o[b.o][0])}</span><b>${b.o === r.w ? '✅' : '❌'} ${b.s}</b></div>`).join('') : '<div>Keiner hat gewettet 🤷</div>'}</div>`
    },
    mil: {
      em: '💰', name: 'Wer wird Trinkionär?', desc: 'Alle spielen gleichzeitig: Jeder klettert seine eigene Leiter hoch. Falsch = trinken & zurück zur Sicherheitsstufe.', tag: 'Quiz · alle spielen', c: '#ffd84d', dur: 30000, num: true,
      make: st => {
        if ((st.qn || 1) <= 1) st.ml = {};
        const tier = st.qn <= 4 ? 0 : st.qn <= 9 ? 1 : st.qn <= 13 ? 2 : 3;
        const cq = cust('quiz').map(t => t.split('|').map(x => x.trim()).filter(Boolean)).filter(a => a.length >= 3).map(a => a.slice(0, 5));
        const x = cq.length && tier < 3 && Math.random() < .3 ? pick(st, 'cmil' + cq.length, cq) : pick(st, 'mil' + tier, D.mil[tier]);
        const o = shuffle(x.slice(1));
        return { t: x[0], o, tr: tier, own: cq.includes(x), z: obf(o.indexOf(x[1]), st.round) };
      },
      showIn: () => true,
      q: (st, my) => {
        const q = st.q, L = (st.ml && st.ml[me.id]) || 0, safe = Math.floor(L / 3) * 3;
        if (!N.jk || N.jk.g !== st.games) N.jk = { g: st.games, f: 1, p: 1, t: 1 };
        const hid = N.jkx && N.jkx.r === st.round ? N.jkx.h : [], extra = [N.jkp, N.jkt].filter(e => e && e.r === st.round).map(e => `<div class="status ok" style="margin-top:8px;text-align:left">${e.h}</div>`).join('');
        const done = typeof my === 'number';
        const ladder = Array.from({ length: 15 }, (_, i) => `<i style="flex:1;height:8px;border-radius:4px;background:${i < L ? 'var(--gold)' : 'rgba(255,255,255,.12)'};${(i + 1) % 3 === 0 ? 'outline:1px solid var(--cyan)' : ''}"></i>`).join('');
        return `<div class="row" style="gap:3px;margin-bottom:8px">${ladder}</div>
          <div class="bigcard pop" style="min-height:130px"><div class="k">${q.own ? '✍️ Insider-Frage' : 'Frage ' + (st.qn || '')} · Stufe ${L + 1} von 15 · sicher ab ${safe}</div><div class="t">${esc(q.t)}</div></div>${timerBar()}
          <div class="vote">${q.o.map((o, i) => `<button data-v="${i}" class="${my === i ? 'on' : ''}" ${hid.includes(i) ? 'disabled style="opacity:.25"' : ''}>${'ABCD'[i]} · ${esc(o)}</button>`).join('')}</div>
          <div class="row" id="jk" style="justify-content:center;gap:8px;margin-top:12px">
            <button class="btn alt" data-j="f" ${N.jk.f ? '' : 'disabled'}>✂️ 50:50</button><button class="btn alt" data-j="p" ${N.jk.p ? '' : 'disabled'}>👥 Publikum</button><button class="btn alt" data-j="t" ${N.jk.t ? '' : 'disabled'}>📞 Telefon</button></div>${extra}
          ${done ? '<div class="status ok" style="margin-top:8px">Antwort steht ✓ – du kannst noch ändern</div>' : ''}`;
      },
      bind: (el, st) => el.querySelectorAll('[data-j]').forEach(b => b.onclick = () => {
        const k = b.dataset.j; if (!N.jk[k]) return; N.jk[k] = 0; buzz(20);
        const cor = deob(st.q.z, st.round), rg = srand(st.q.z + me.id + k), acc = [.85, .7, .55, .4][st.q.tr || 0];
        if (k === 'f') { N.jkx = { r: st.round, h: sshuffle([0, 1, 2, 3].filter(i => i !== cor), rg).slice(0, 2) } }
        if (k === 'p') { const w = [0, 0, 0, 0]; for (let i = 0; i < 40; i++) { const a = rg() < acc ? cor : Math.floor(rg() * 4); w[a]++ } N.jkp = { r: st.round, h: '👥 Publikum: ' + w.map((n, i) => 'ABCD'[i] + ' ' + Math.round(n * 2.5) + ' %').join(' · ') } }
        if (k === 't') { const fr = others(me.id); const nmF = fr.length ? rnd(fr).name : 'Dein Opa'; const g = rg() < acc ? cor : rnd([0, 1, 2, 3].filter(i => i !== cor)); N.jkt = { r: st.round, h: '📞 ' + esc(nmF) + ' sagt: „Ich bin mir ' + Math.round(55 + rg() * 40) + ' % sicher – ich würde ' + 'ABCD'[g] + ' nehmen.“' } }
        fullRender(true);
      }),
      resolve: (st, inp) => {
        const cor = deob(st.q.z, st.round); st.ml = st.ml || {};
        const rows = [], drink = [], pts = [], give = []; let top = null;
        players().forEach(p => {
          const L = st.ml[p.id] || 0, a = inp[p.id], ok = a === cor; let n;
          if (ok) { n = L + 1; pts.push(p.id) } else { const safe = Math.floor(L / 3) * 3; n = safe; drink.push([p.id, L < 3 ? 1 : L < 6 ? 2 : L < 9 ? 3 : L < 12 ? 4 : 5, a === undefined ? 'keine Antwort' : L > safe ? 'falsch · zurück auf Stufe ' + safe : 'falsch']) }
          st.ml[p.id] = n; rows.push({ id: p.id, a, ok, from: L, to: n }); if (n >= 15 && !top) top = p.id;
        });
        const fast = players().filter(p => inp[p.id] === cor).sort((a, b) => ((a.in && a.in.t) || 0) - ((b.in && b.in.t) || 0))[0];
        if (fast) give.push([fast.id, 1]);
        if (top) { give.push([top, 5]); players().filter(p => p.id !== top).forEach(p => drink.push([p.id, 3, 'jemand anderes ist Trinkionär'])); st.ml = {} }
        return { cor, rows, drink, give, pts, top };
      },
      res: (st, r) => `${r.top ? `<div class="drink" style="background:linear-gradient(135deg,var(--gold),#ff9f43);color:#241a00">👑 ${nm(r.top)} ist TRINKIONÄR!</div>` : ''}
        <div class="bigcard pop" style="min-height:90px"><div class="k">Richtig war</div><div class="t">${'ABCD'[r.cor]} · ${esc(st.q.o[r.cor])}</div></div>
        <div class="list">${r.rows.map(x => `<div><span>${nm(x.id)}</span><span class="cnt" style="margin-left:auto">${x.a === undefined ? '–' : 'ABCD'[x.a]} ${x.ok ? '✅' : '❌'}</span><b>${x.from}→${x.to}</b></div>`).join('')}</div>`
    },
    kill: {
      em: '🗡️', name: 'Mörder-Spiel', desc: 'Jeder hat heimlich ein Opfer und ein Wort. Bring dein Opfer dazu, dein Wort zu sagen!', tag: 'Schleichen · ab 3', c: '#ff4d4d', dur: 900000, mr: 1,
      make: st => {
        const ps = players(); if (ps.length < 3) return { few: 1 };
        const ids = shuffle(ps.map(p => p.id)), map = {}; ids.forEach((id, i) => map[id] = { t: ids[(i + 1) % ids.length], w: rnd(D.killw) });
        return { rg: enc(JSON.stringify(map), st.qn), d: [], kc: {}, lg: [] };
      },
      live: () => '',
      q: (st, my) => {
        const q = st.q; if (q.few) return `<div class="bigcard pop"><div class="k">Mörder-Spiel</div><div class="t">Mindestens 3 Spieler nötig 🗡️</div></div>`;
        const map = JSON.parse(dec(q.rg)), mine = map[me.id], alive = players().filter(p => map[p.id]);
        const board = `<div class="list">${players().map(p => `<div><span>${map[p.id] ? '🟢' : '☠️'} ${p.em} ${esc(p.name)}</span><b>${(q.kc && q.kc[p.id]) || 0} 🗡️</b></div>`).join('')}</div>`;
        const log = (q.lg || []).length ? `<div class="hint" style="margin:8px 0">${q.lg.map(l => esc(l)).join('<br>')}</div>` : '';
        if (!mine) return `<div class="bigcard pop"><div class="k">Du bist raus</div><div class="t">☠️ Erledigt!</div></div>${board}${log}`;
        return `<div class="bigcard secret pop" id="sec"><div class="hide"><div class="k">Geheim</div><div class="t">👁️ Gedrückt halten</div><div class="s">Dein Opfer & dein Wort</div></div>
          <div class="show"><div class="k">Dein Opfer</div><div class="t">${nm(mine.t)}</div><div class="s">Bring ihn/sie dazu, <b>„${esc(mine.w)}“</b> zu sagen – ohne dass es auffällt!</div></div></div>
          <button class="btn big" id="kdone">🎯 Mein Opfer hat’s gesagt!</button>${board}${log}
          <div class="hint">Wer ${alive.length} Leute übrig lässt … nur einer bleibt. Ehrlich bleiben!</div>`;
      },
      bind: (el, st) => {
        const s = el.querySelector('#sec'); if (s) { const on = e => { e.preventDefault(); s.classList.add('open'); buzz(10) }, off = () => s.classList.remove('open'); s.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => s.addEventListener(t, off)); s.addEventListener('contextmenu', e => e.preventDefault()) }
        const b = el.querySelector('#kdone'); if (b) b.onclick = () => { const map = JSON.parse(dec(st.q.rg)), m = map[me.id]; if (!m || !confirm('Hat ' + ((pById(m.t) || {}).name || 'dein Opfer') + ' wirklich „' + m.w + '“ gesagt?')) return; setInput({ k: m.t }); toast('Gemeldet 🗡️'); buzz([40, 30, 40]) };
      },
      host: (st, inp) => {
        const q = st.q; if (q.few) return 'resolve'; if (q.over) return null;
        const map = JSON.parse(dec(q.rg));
        for (const p of players()) {
          const v = inp[p.id]; if (!v || typeof v !== 'object' || !v.k) continue;
          if (!map[p.id] || map[p.id].t !== v.k || !map[v.k]) continue;
          const nt = map[v.k].t; delete map[v.k]; map[p.id] = { t: nt === p.id ? p.id : nt, w: rnd(D.killw) };
          const rest = Math.max(10000, st.dur - (Date.now() - st.t0)), s2 = adv(st, 'p', rest);
          s2.q.rg = enc(JSON.stringify(map), st.qn); s2.q.d = (q.d || []).concat(v.k); s2.q.kc = Object.assign({}, q.kc); s2.q.kc[p.id] = (s2.q.kc[p.id] || 0) + 1;
          s2.q.lg = (q.lg || []).concat((st.names && st.names[p.id] || p.name) + ' 🗡️ ' + ((pById(v.k) || {}).name || '?')).slice(-4);
          if (Object.keys(map).length <= 1) s2.q.over = 1;
          return s2;
        }
        return null;
      },
      ready: st => !!st.q.over,
      timeout: () => 'resolve',
      resolve: st => {
        const q = st.q; if (q.few) return { none: true, drink: [] };
        const map = JSON.parse(dec(q.rg)), alive = Object.keys(map), kc = q.kc || {};
        const dead = players().filter(p => !map[p.id]).map(p => p.id);
        return { alive, kc, drink: dead.map(i => [i, 2, 'erledigt ☠️']), give: alive.map(i => [i, 3]), pts: alive, stat: Object.entries(kc).map(([i, n]) => ['poker', i, n]) };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Zu wenige Spieler 🤷</div>` : `<div class="bigcard pop"><div class="k">${r.alive.length > 1 ? 'Zeit abgelaufen – Überlebende' : 'Letzter Überlebender'}</div><div class="t">${r.alive.map(nm).join(', ')}</div></div><div class="list">${Object.entries(r.kc).sort((a, b) => b[1] - a[1]).map(([i, n]) => `<div><span>${nm(i)}</span><b>${n} 🗡️</b></div>`).join('') || '<div>Keine Treffer</div>'}</div>`
    },
    act: {
      em: '🎭', name: 'Activity', desc: 'Einer spielt etwas vor, alle anderen raten laut. Wer es errät, verteilt.', tag: 'Pantomime · ab 2', c: '#ff8a3d', dur: 80000, mr: 1,
      make: st => { const ps = players(); return { h: rnd(ps).id, w: enc(pick(st, 'act', D.act), st.qn), m: rnd(['🤐 Pantomime – kein Ton!', '🗣️ Erklären – ohne das Wort selbst', '🎶 Summen oder Geräusche']) } },
      showIn: () => false,
      q: (st, my) => {
        const q = st.q;
        if (q.h === me.id) return `<div class="bigcard secret pop" id="sec"><div class="hide"><div class="k">Du bist dran</div><div class="t">👁️ Gedrückt halten</div><div class="s">${esc(q.m)}</div></div><div class="show"><div class="k">${esc(q.m)}</div><div class="t">${esc(dec(q.w))}</div></div></div>${timerBar()}
          <div class="hint" style="margin:8px 0">Wenn jemand es errät, tippe ihn an:</div><div class="vote">${others(me.id).map(p => `<button data-v="${p.id}" class="${my === p.id ? 'on' : ''}"><span style="font-size:22px">${p.em}</span>${esc(p.name)}</button>`).join('')}<button data-v="none" class="${my === 'none' ? 'on' : ''}">🤷 Keiner</button></div>`;
        return `<div class="bigcard pop"><div class="k">${esc(q.m)}</div><div class="t">${nm(q.h)} spielt vor!</div></div>${timerBar()}<div class="status ok">Rate laut – ${nm(q.h)} tippt den Gewinner an.</div>`;
      },
      bind: el => { const s = el.querySelector('#sec'); if (!s) return; const on = e => { e.preventDefault(); s.classList.add('open'); buzz(10) }, off = () => s.classList.remove('open'); s.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => s.addEventListener(t, off)); s.addEventListener('contextmenu', e => e.preventDefault()) },
      ready: (st, inp) => inp[st.q.h] !== undefined,
      timeout: () => 'resolve',
      resolve: (st, inp) => {
        const h = st.q.h, w = inp[h], word = dec(st.q.w);
        if (pById(w) && w !== h) return { h, w, word, give: [[w, 2], [h, 2]], pts: [w, h], drink: [] };
        return { h, word, drink: [[h, 2, 'keiner hat’s erraten']], give: [] };
      },
      res: (st, r) => `<div class="bigcard pop"><div class="k">Gesucht war</div><div class="t">${esc(r.word)}</div></div><div class="drink" style="background:var(--card2)">${r.w ? '✅ ' + nm(r.w) + ' hat’s erraten!' : '❌ Keiner hat’s erraten'}</div>`
    },
    twl: {
      em: '🤥', name: 'Zwei Wahrheiten, eine Lüge', desc: 'Eine Person schreibt 3 Sätze über sich – zwei stimmen, einer nicht. Findet die Lüge!', tag: 'Bluffen', c: '#ff5fa8', dur: 100000, mr: 1,
      make: () => ({ ph: 'w', h: rnd(players()).id }),
      showIn: st => st.q.ph === 'v',
      q: (st, my) => {
        const q = st.q;
        if (q.ph === 'w') return q.h === me.id ? (typeof my === 'object' && my ? `<div class="status ok">Abgeschickt ✓</div>` : `<div class="bigcard pop" style="min-height:90px"><div class="k">Du bist dran</div><div class="t" style="font-size:20px">Schreib 3 Sätze über dich – einer ist gelogen</div></div>${timerBar()}
            <form id="tf" class="list"><input type="text" maxlength="90" id="s0" placeholder="Satz 1" autocomplete="off"><input type="text" maxlength="90" id="s1" placeholder="Satz 2" autocomplete="off"><input type="text" maxlength="90" id="s2" placeholder="Satz 3" autocomplete="off">
            <select id="tl"><option value="">Welcher Satz ist die Lüge?</option><option value="0">Satz 1</option><option value="1">Satz 2</option><option value="2">Satz 3</option></select><button class="btn big lime">Abschicken</button></form>`)
          : `<div class="bigcard pop"><div class="k">Gleich geht’s los</div><div class="t">${nm(q.h)} denkt sich 2 Wahrheiten und 1 Lüge aus ✍️</div></div>${timerBar()}`;
        return `<div class="bigcard pop" style="min-height:90px"><div class="k">Welcher Satz von ${nm(q.h)} ist gelogen?</div></div>${timerBar()}` + (q.h === me.id ? `<div class="list">${q.a.map(a => `<div><span>${esc(a)}</span></div>`).join('')}</div><div class="status ok">Du bist raus – lehn dich zurück 😏</div>` : `<div class="vote">${q.a.map((a, i) => `<button data-v="${i}" class="${my === i ? 'on' : ''}">${esc(a)}</button>`).join('')}</div>`);
      },
      bind: (el, st) => { const f = el.querySelector('#tf'); if (f) f.onsubmit = e => { e.preventDefault(); const s = [0, 1, 2].map(i => f.querySelector('#s' + i).value.trim()), l = f.querySelector('#tl').value; if (s.some(x => !x) || l === '') return toast('3 Sätze + Lüge wählen'); setInput({ s, l: +l }); fullRender(true) } },
      host: (st, inp) => {
        const q = st.q; if (q.ph !== 'w') return null; const v = inp[q.h];
        if (!v || typeof v !== 'object' || !Array.isArray(v.s)) return null;
        const ord = shuffle([0, 1, 2]), s2 = adv(st, 'v', 45000); s2.q.a = ord.map(i => String(v.s[i]).slice(0, 90)); s2.q.z = obf(ord.indexOf(v.l), s2.round); return s2;
      },
      ready: (st, inp) => st.q.ph === 'v' && players().filter(p => p.id !== st.q.h).every(p => inp[p.id] !== undefined),
      timeout: () => 'resolve',
      resolve: (st, inp) => {
        const q = st.q; if (q.ph !== 'v') return { none: true, drink: [] };
        const lie = deob(q.z, st.round), vs = players().filter(p => p.id !== q.h), ok = vs.filter(p => inp[p.id] === lie).map(p => p.id), bad = vs.filter(p => inp[p.id] !== lie).map(p => p.id);
        return { lie, ok, bad, drink: [...bad.map(i => [i, 2, 'reingefallen']), ...(bad.length ? [] : [[q.h, 2, 'zu durchschaubar']])], give: bad.length ? [[q.h, Math.min(6, bad.length * 2)]] : [], pts: ok };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Keine Sätze geschrieben 🤷</div>` : `<div class="list">${st.q.a.map((a, i) => `<div style="${i === r.lie ? 'border-color:var(--red)' : ''}"><span>${i === r.lie ? '🤥 Lüge' : '✅ Wahr'}: ${esc(a)}</span></div>`).join('')}</div>`
    },
    maj: {
      em: '🔢', name: 'Mehrheit gewinnt', desc: 'Wähle eine Zahl von 1 bis 10. Wer allein ist, verteilt – wer mit anderen kollidiert, trinkt.', tag: 'Glück & Psycho', c: '#7a8cff', dur: 15000, num: true, mr: 3,
      make: () => ({}),
      q: (st, my) => `<div class="bigcard pop" style="min-height:90px"><div class="k">Zahl von 1 bis 10 · allein = verteilen, doppelt = trinken</div></div>${timerBar()}<div class="vote" style="grid-template-columns:repeat(5,1fr)">${Array.from({ length: 10 }, (_, i) => `<button data-v="${i + 1}" class="${my === i + 1 ? 'on' : ''}">${i + 1}</button>`).join('')}</div>`,
      resolve: (st, inp) => {
        const c = {}; Object.values(inp).forEach(v => { if (typeof v === 'number') c[v] = (c[v] || 0) + 1 });
        const solo = Object.keys(inp).filter(id => c[inp[id]] === 1), dup = Object.keys(inp).filter(id => c[inp[id]] > 1);
        return { c, inp, drink: dup.map(i => [i, 2, 'Zahl doppelt']), give: solo.map(i => [i, 2]), pts: solo };
      },
      res: (st, r) => `<div class="list">${Object.entries(r.inp).map(([id, v]) => `<div><span>${nm(id)}</span><b>${v}</b></div>`).join('')}</div>`
    },
    chain: {
      em: '⛓️', name: 'Kategorien-Kette', desc: 'Reihum Begriffe zur Kategorie – jeder hat nur wenige Sekunden. Wer hängt, trinkt.', tag: 'Tempo', c: '#35d0ff', dur: 8000, mr: 1,
      make: st => { const ids = shuffle(players().map(p => p.id)); return { c: pick(st, 'chain', D.cats), o: ids, h: ids[0], n: 0 } },
      showIn: () => false, live: () => '',
      q: (st, my) => {
        const q = st.q, mine = q.h === me.id;
        return `<div class="bigcard pop"><div class="k">Kategorie · ${q.n} geschafft</div><div class="t">${esc(q.c)}</div></div>${timerBar()}` + (mine ? `<button class="btn huge lime" id="cok">✅ Gesagt!</button><div class="hint">Du bist dran – sag einen Begriff laut und tipp dann!</div>` : `<div class="status ok">${nm(q.h)} ist dran … </div><button class="btn alt" data-v="bad">🚫 Doppelt / falsch!</button>`);
      },
      bind: (el, st) => { const b = el.querySelector('#cok'); if (b) b.onclick = () => { setInput('ok'); buzz(15); beep(900, .05); b.disabled = true } },
      host: (st, inp) => {
        const q = st.q; if (inp[q.h] === 'ok') { const s2 = adv(st, 't', Math.max(3500, 8000 - q.n * 300)); s2.q.n = q.n + 1; s2.q.h = q.o[(q.o.indexOf(q.h) + 1) % q.o.length]; return s2 }
        if (players().some(p => p.id !== q.h && inp[p.id] === 'bad')) return 'resolve'; return null;
      },
      ready: () => false,
      timeout: () => 'resolve',
      resolve: st => { const q = st.q; return { h: q.h, n: q.n, drink: [[q.h, 3, 'hängt bei „' + q.c + '“']], give: q.n >= 10 ? q.o.filter(i => i !== q.h).map(i => [i, 1]) : [] } },
      res: (st, r) => `<div class="bigcard pop"><div class="k">Die Kette riss bei</div><div class="t">${nm(r.h)}</div><div class="s">${r.n} Begriffe geschafft</div></div>`
    },
    duel: {
      em: '🥊', name: 'Duell & Wetten', desc: 'Zwei Spieler messen ihre Reaktion, alle anderen wetten, wer schneller ist.', tag: 'Duell · ab 2', c: '#ff3d7f', mr: 1,
      make: () => { const ps = shuffle(players()); return { ph: 'b', a: ps[0].id, b: (ps[1] || ps[0]).id, d: 1800 + Math.floor(Math.random() * 3500) } },
      showIn: st => st.q.ph === 'b',
      q: (st, my) => {
        const q = st.q, duel = q.a === me.id || q.b === me.id;
        if (q.ph === 'b') return `<div class="bigcard pop"><div class="k">🥊 Duell</div><div class="t">${nm(q.a)} <span style="color:var(--pink)">vs</span> ${nm(q.b)}</div></div>${timerBar()}` + (duel ? `<div class="status ok">Mach dich bereit – gleich wird es grün!</div>` : `<div class="hint" style="margin:8px 0">Wer ist schneller? Tipp auf deinen Favoriten:</div><div class="vote"><button data-v="${q.a}" class="${my === q.a ? 'on' : ''}">${nm(q.a)}</button><button data-v="${q.b}" class="${my === q.b ? 'on' : ''}">${nm(q.b)}</button></div>`);
        if (!duel) return `<div class="bigcard pop"><div class="k">🥊 Duell läuft</div><div class="t">${nm(q.a)} vs ${nm(q.b)}</div></div><div class="status ok">👀 Sieh genau hin!</div>`;
        return my !== undefined ? `<div class="reactpad done">${my < 0 ? '🚫 Zu früh!' : my + ' ms'}</div><div class="waiting dots">Warte auf den Gegner</div>` : `<div class="reactpad wait" id="rp">Warte auf GRÜN …</div>`;
      },
      bind: (el, st, my) => {
        const rp = el.querySelector('#rp'); if (!rp || my !== undefined) return; let go = 0, done = false;
        const to = setTimeout(() => { if (done) return; go = performance.now(); rp.className = 'reactpad go'; rp.textContent = 'TIPP!'; buzz(30) }, 900 + st.q.d);
        rp.addEventListener('pointerdown', () => { if (done) return; done = true; clearTimeout(to); if (!go) { boom(); setInput(-1) } else { const ms = Math.round(performance.now() - go); beep(1200, .06); setInput(ms) } fullRender(true) });
        el._clean = () => clearTimeout(to);
      },
      host: (st, inp) => {
        const q = st.q; if (q.ph !== 'b') return null; const bettors = players().filter(p => p.id !== q.a && p.id !== q.b);
        if (!bettors.every(p => inp[p.id] !== undefined) && Date.now() < st.t0 + 15000) return null;
        const s2 = adv(st, 'g', 22000); s2.q.bt = {}; bettors.forEach(p => { if (inp[p.id] === q.a || inp[p.id] === q.b) s2.q.bt[p.id] = inp[p.id] }); return s2;
      },
      ready: (st, inp) => st.q.ph === 'g' && inp[st.q.a] !== undefined && (st.q.a === st.q.b || inp[st.q.b] !== undefined),
      timeout: () => 'resolve',
      resolve: (st, inp) => {
        const q = st.q; if (q.ph !== 'g') return { none: true, drink: [] };
        const sc = id => typeof inp[id] === 'number' && inp[id] >= 0 ? inp[id] : 1e9, A = sc(q.a), B = sc(q.b);
        const w = q.a === q.b ? q.a : A === B ? null : A < B ? q.a : q.b, l = w ? (w === q.a ? q.b : q.a) : null;
        const bt = q.bt || {}, right = Object.keys(bt).filter(i => bt[i] === w), wrong = Object.keys(bt).filter(i => bt[i] !== w);
        return { w, l, A: inp[q.a], B: inp[q.b], bt, drink: [...(l && l !== w ? [[l, 3, 'Duell verloren']] : []), ...(w ? wrong.map(i => [i, 2, 'falsch gewettet']) : [])], give: [...(w ? [[w, 3]] : []), ...right.map(i => [i, 2])], pts: w ? [w] : [] };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Duell abgebrochen 🤷</div>` : `<div class="bigcard pop"><div class="k">Sieger</div><div class="t">${r.w ? nm(r.w) : 'Unentschieden'}</div><div class="s">${nm(st.q.a)} ${typeof r.A === 'number' ? (r.A < 0 ? '🚫 zu früh' : r.A + ' ms') : '–'} · ${nm(st.q.b)} ${typeof r.B === 'number' ? (r.B < 0 ? '🚫 zu früh' : r.B + ' ms') : '–'}</div></div>`
    },
    kenn: {
      em: '🧩', name: 'Wer kennt mich?', desc: 'Eine Person wählt geheim eine Antwort – alle anderen raten, was sie gewählt hat.', tag: 'Kennenlernen', c: '#a56bff', dur: 40000, mr: 1,
      make: st => { const x = pick(st, 'kenn', D.kenn); return { ph: 'w', h: rnd(players()).id, t: x[0], o: x.slice(1) } },
      showIn: st => st.q.ph === 'v',
      q: (st, my) => {
        const q = st.q, head = k => `<div class="bigcard pop"><div class="k">${k}</div><div class="t" style="font-size:22px">${esc(q.t)}</div></div>${timerBar()}`;
        if (q.ph === 'w') return q.h === me.id ? head('Du bist dran – wähl ehrlich') + `<div class="vote">${q.o.map((o, i) => `<button data-v="${i}" class="${my === i ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>` : head(nm(q.h) + ' wählt gerade …');
        return q.h === me.id ? head('Die anderen raten gerade …') : head('Was hat ' + nm(q.h) + ' gewählt?') + `<div class="vote">${q.o.map((o, i) => `<button data-v="${i}" class="${my === i ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>`;
      },
      host: (st, inp) => { const q = st.q; if (q.ph !== 'w' || typeof inp[q.h] !== 'number') return null; const s2 = adv(st, 'v', 30000); s2.q.z = obf(inp[q.h], s2.round); return s2 },
      ready: (st, inp) => st.q.ph === 'v' && players().filter(p => p.id !== st.q.h).every(p => inp[p.id] !== undefined),
      timeout: () => 'resolve',
      resolve: (st, inp) => {
        const q = st.q; if (q.ph !== 'v') return { none: true, drink: [] };
        const c = deob(q.z, st.round), vs = players().filter(p => p.id !== q.h), ok = vs.filter(p => inp[p.id] === c).map(p => p.id), bad = vs.filter(p => inp[p.id] !== c).map(p => p.id);
        return { c, ok, bad, drink: [...bad.map(i => [i, 1, 'kennt ' + ((pById(q.h) || {}).name || '?') + ' nicht']), ...(ok.length ? [] : [])], give: ok.length ? [] : [[q.h, 3]], pts: ok };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Keine Antwort 🤷</div>` : `<div class="bigcard pop"><div class="k">${nm(st.q.h)} wählte</div><div class="t">${esc(st.q.o[r.c])}</div><div class="s">${r.ok.length ? 'Richtig: ' + r.ok.map(nm).join(', ') : 'Keiner hat’s erraten 😏'}</div></div>`
    },
    hot: {
      em: '🔥', name: 'Heißer Stuhl', desc: 'Eine Person sitzt in der Mitte. Alle schreiben anonym Fragen – sie sucht eine aus oder trinkt.', tag: 'Fragen · ab 2', c: '#ff6b3d', dur: 90000, mr: 1,
      make: () => ({ ph: 'w', h: rnd(players()).id }),
      showIn: st => st.q.ph === 'w',
      q: (st, my) => {
        const q = st.q;
        if (q.ph === 'w') return q.h === me.id ? `<div class="bigcard pop"><div class="k">Du sitzt auf dem heißen Stuhl 🔥</div><div class="t">Alle schreiben dir gerade Fragen …</div></div>${timerBar()}` : `<div class="bigcard pop"><div class="k">Heißer Stuhl · anonym</div><div class="t" style="font-size:22px">Stell ${nm(q.h)} eine Frage!</div></div>${timerBar()}` + wForm(my, 'Deine Frage (bleibt geheim) …');
        return `<div class="bigcard pop" style="min-height:90px"><div class="k">${q.h === me.id ? 'Such dir eine Frage aus' : nm(q.h) + ' sucht aus'}</div></div>${timerBar()}` + (q.h === me.id ? `<div class="vote">${q.a.map((a, i) => `<button data-v="${i}" class="${my === i ? 'on' : ''}">${esc(a.t)}</button>`).join('')}<button data-v="pass" class="${my === 'pass' ? 'on' : ''}">🚫 Passen (trink ${sipsTxt(3, st.cfg.f)})</button></div>` : `<div class="list">${q.a.map(a => `<div><span>${esc(a.t)}</span></div>`).join('')}</div>`);
      },
      bind: el => bindW(el),
      host: (st, inp) => {
        const q = st.q; if (q.ph !== 'w') return null; const o = others(q.h);
        if (!(o.length && o.every(p => typeof inp[p.id] === 'string'))) return null;
        const s2 = adv(st, 'a', 60000); s2.q.a = shuffle(o.map(p => ({ t: String(inp[p.id]).slice(0, 80), z: enc(p.id, st.round) }))); return s2;
      },
      ready: (st, inp) => st.q.ph === 'a' && inp[st.q.h] !== undefined,
      timeout: (st, inp) => { if (st.q.ph === 'w') { const v = others(st.q.h).filter(p => typeof inp[p.id] === 'string'); if (!v.length) return 'resolve'; const s2 = adv(st, 'a', 60000); s2.q.a = shuffle(v.map(p => ({ t: String(inp[p.id]).slice(0, 80), z: enc(p.id, st.round) }))); return s2 } return 'resolve' },
      resolve: (st, inp) => {
        const q = st.q; if (q.ph !== 'a') return { none: true, drink: [] };
        const v = inp[q.h]; if (typeof v === 'number' && q.a[v]) { const au = dec(q.a[v].z); return { h: q.h, t: q.a[v].t, au, drink: [], give: pById(au) ? [[au, 2]] : [] } }
        return { h: q.h, pass: true, drink: [[q.h, 3, 'gepasst']], give: [] };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Keine Fragen 🤷</div>` : r.pass ? `<div class="bigcard pop"><div class="k">Heißer Stuhl</div><div class="t">${nm(r.h)} passt 🚫</div></div>` : `<div class="bigcard pop"><div class="k">${nm(r.h)} antwortet auf</div><div class="t" style="font-size:22px">„${esc(r.t)}“</div><div class="s">Gefragt hat: ${nm(r.au)}</div></div>`
    },
    nyecd: {
      em: '⏱️', name: 'Countdown-Modus', desc: 'Läuft bis Mitternacht: jede Minute eine Aufgabe, um 0 Uhr Feuerwerk.', tag: 'Silvester', c: '#ffc83d', noReady: true, noRes: true,
      make: st => ({ t: pick(st, 'cd', deck(D.cd.concat(D.nye), D.mix18, st.cfg.spicy)), names: someNames() }),
      q: st => `<div class="nyclock" id="nyc">--:--:--</div><div class="bigcard pop ${D.mix18.includes(st.q.t) ? 'spicy' : ''}"><div class="k">Aufgabe ${st.qn || ''} · neue jede Minute</div><div class="t">${fillWith(st.q.t, st.q.names, st.cfg.f)}</div></div>${timerBar()}`,
      bind: el => { const c = el.querySelector('#nyc'); const tick = () => { const now = new Date(); if (now.getMonth() === 0 && now.getDate() === 1 && now.getHours() < 3) { c.textContent = '🎆 PROST ' + now.getFullYear() + '!'; c.classList.add('ny'); return } const d = new Date(now.getFullYear() + 1, 0, 1) - now; const h = Math.floor(d / 36e5), m = Math.floor(d / 6e4) % 60, s = Math.floor(d / 1e3) % 60; c.textContent = (h >= 24 ? Math.floor(h / 24) + 'd ' : '') + [h % 24, m, s].map(v => String(v).padStart(2, '0')).join(':') }; tick(); const iv = setInterval(tick, 500); el._clean = () => clearInterval(iv) },
      dur: 60000,
      host: st => Date.now() > st.t0 + 60000 ? (() => { const s = clone(st); s.round++; s.qn++; s.t0 = Date.now(); s.q = OG.nyecd.make(s); return s })() : null,
      resolve: () => ({ drink: [] })
    },
    quip: {
      em: '😂', name: 'Schlagfertig', desc: 'Alle ergänzen denselben Satz – die lustigste Antwort gewinnt.', tag: 'Quiplash-Stil', c: '#ff2e7e', num: true, dur: 75000, mr: 2,
      make: st => ({ ph: 'w', t: pick(st, 'quip', deck(D.quip, D.quip18, st.cfg.spicy)) }),
      showIn: st => true,
      q: (st, my) => {
        const q = st.q, sp = D.quip18.includes(q.t);
        if (q.ph === 'w') return `<div class="bigcard pop ${sp ? 'spicy' : ''}"><div class="k">Ergänze – anonym</div><div class="t">${esc(q.t)}</div></div>${timerBar()}${wForm(my, 'Deine lustigste Antwort …')}`;
        return `<div class="bigcard pop" style="min-height:100px"><div class="k">Was ist am lustigsten?</div><div class="t" style="font-size:18px">${esc(q.t)}</div></div>${timerBar()}
          <div class="vote one">${q.a.map((a, i) => { const own = dec(a.z) === me.id; return `<button data-v="${i}" class="${my === i ? 'on' : ''}" ${own ? 'disabled' : ''}>„${esc(a.t)}“${own ? ' (deins)' : ''}</button>` }).join('')}</div>`;
      },
      bind: bindW,
      host: (st, inp) => { if (st.q.ph !== 'w') return null; const ps = players(); if (ps.length < 2 || !ps.every(p => typeof inp[p.id] === 'string')) return null; return OG.quip.toV(st, inp) },
      toV: (st, inp) => { const s2 = adv(st, 'v', 45000); s2.q.a = shuffle(strIns(inp)).map(([id, t]) => ({ t: t.slice(0, 60), z: enc(id, st.round) })); return s2 },
      ready: (st, inp) => st.q.ph === 'v' && players().every(p => typeof inp[p.id] === 'number' || st.q.a.every(a => dec(a.z) === p.id)),
      timeout: (st, inp) => st.q.ph === 'w' ? (strIns(inp).length >= 2 ? OG.quip.toV(st, inp) : 'resolve') : 'resolve',
      resolve: (st, inp) => {
        if (st.q.ph === 'w') return { none: true, drink: [] };
        const cnt = st.q.a.map(() => 0); Object.entries(inp).forEach(([id, v]) => { if (typeof v === 'number' && cnt[v] !== undefined && dec(st.q.a[v].z) !== id) cnt[v]++ });
        const au = st.q.a.map(a => dec(a.z)), mx = Math.max(...cnt), mn = Math.min(...cnt);
        const win = au.filter((_, i) => mx > 0 && cnt[i] === mx), drink = mx > mn && au.length > 2 ? au.filter((_, i) => cnt[i] === mn).map(id => [id, 2, 'am wenigsten lustig']) : [];
        return { au, cnt, win, drink, give: win.map(id => [id, 3]), pts: win, stat: win.map(id => ['funny', id, 1]) };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Zu wenig Antworten 🤷</div>` : `<div class="list">${st.q.a.map((a, i) => `<div style="flex-direction:column;align-items:flex-start;gap:3px;${r.win.includes(r.au[i]) ? 'background:color-mix(in srgb,var(--pink) 28%,var(--card))' : ''}"><span>${r.win.includes(r.au[i]) ? '👑 ' : ''}„${esc(a.t)}“</span><span class="cnt" style="text-align:left">✍️ ${nm(r.au[i])} · ${r.cnt[i]} Stimme${r.cnt[i] === 1 ? '' : 'n'}</span></div>`).join('')}</div>`
    },
    fib: {
      em: '🧐', name: 'Fake-Fakt', desc: 'Erfinde eine falsche Antwort, die echt klingt – und finde die richtige.', tag: 'Fibbage-Stil', c: '#5b7cff', num: true, dur: 60000, mr: 2,
      make: st => { const x = pick(st, 'fib', D.fib); return { ph: 'w', t: x[0], r: enc(x[1], st.qn) } },
      showIn: st => true,
      q: (st, my) => {
        const q = st.q;
        if (q.ph === 'w') return `<div class="bigcard pop"><div class="k">Schreib eine glaubhafte Fake-Antwort</div><div class="t">${esc(q.t)}</div></div>${timerBar()}${wForm(my, 'Falsche, aber echt klingende Antwort …')}`;
        return `<div class="bigcard pop" style="min-height:100px"><div class="k">Was stimmt wirklich?</div><div class="t" style="font-size:18px">${esc(q.t)}</div></div>${timerBar()}
          <div class="vote one">${q.a.map((a, i) => { const own = dec(a.z) === me.id; return `<button data-v="${i}" class="${my === i ? 'on' : ''}" ${own ? 'disabled' : ''}>${esc(a.t)}${own ? ' (deine Fake-Antwort)' : ''}</button>` }).join('')}</div>`;
      },
      bind: bindW,
      host: (st, inp) => { if (st.q.ph !== 'w') return null; const ps = players(); if (ps.length < 2 || !ps.every(p => typeof inp[p.id] === 'string')) return null; return OG.fib.toV(st, inp) },
      toV: (st, inp) => {
        const real = dec(st.q.r), seen = [norm(real)], a = [{ t: real, z: enc('-', st.round) }];
        shuffle(strIns(inp)).forEach(([id, t]) => { const n = norm(t); if (!n || seen.includes(n) || guessOk(t, real)) return; seen.push(n); a.push({ t: t.slice(0, 60), z: enc(id, st.round) }) });
        if (a.length < 2) return 'resolve'; const s2 = adv(st, 'v', 45000); s2.q.a = shuffle(a); return s2;
      },
      ready: (st, inp) => st.q.ph === 'v' && players().every(p => typeof inp[p.id] === 'number'),
      timeout: (st, inp) => st.q.ph === 'w' ? (strIns(inp).length >= 1 ? OG.fib.toV(st, inp) : 'resolve') : 'resolve',
      resolve: (st, inp) => {
        if (st.q.ph === 'w') return { none: true, real: dec(st.q.r), drink: [] };
        const drink = [], give = [], pts = [], stat = []; const real = st.q.a.findIndex(a => dec(a.z) === '-');
        players().forEach(p => { const v = inp[p.id]; if (typeof v !== 'number' || !st.q.a[v]) { drink.push([p.id, 1, 'nicht abgestimmt']); return } const au = dec(st.q.a[v].z); if (au === '-') pts.push(p.id); else { drink.push([p.id, 2, 'auf Fake reingefallen']); if (pById(au)) { give.push([au, 2]); stat.push(['poker', au, 1]) } } });
        return { real, drink, give, pts, stat, picks: Object.fromEntries(players().map(p => [p.id, inp[p.id]])) };
      },
      res: (st, r) => r.none ? `<div class="drink" style="background:var(--card2)">Richtig wäre: <b>${esc(r.real)}</b></div>` : `<div class="list">${st.q.a.map((a, i) => { const au = dec(a.z), who = players().filter(p => r.picks[p.id] === i).map(p => p.em).join(' '); return `<div style="flex-direction:column;align-items:flex-start;gap:3px;${au === '-' ? 'background:color-mix(in srgb,var(--lime) 22%,var(--card))' : ''}"><span>${au === '-' ? '✅ ' : '🎭 '}${esc(a.t)}</span><span class="cnt" style="text-align:left">${au === '-' ? 'Das war richtig' : 'Fake von ' + nm(au)} · ${who || 'keiner'}</span></div>` }).join('')}</div>`
    },
    abc: {
      em: '🔤', name: 'Buchstaben-Battle', desc: 'Ein Buchstabe, 3 Kategorien. Gleiche Wörter zählen weniger – und kosten Schlucke.', tag: 'Tempo · 45 s', c: '#2ff3e0', dur: 45000, mr: 2,
      make: st => ({ l: rnd('ABDEFGHKLMNPRSTW'.split('')), c: shuffle(D.cats).slice(0, 3) }),
      q: (st, my) => `<div class="bigcard pop" style="min-height:130px"><div class="k">Alle Wörter mit</div><div class="t" style="font-size:64px;color:var(--lime)">${esc(st.q.l)}</div></div>${timerBar()}` +
        (Array.isArray(my) ? `<div class="status ok">Abgeschickt ✓</div>` : `<form id="af2" class="list">${st.q.c.map((c, i) => `<input type="text" id="a${i}" placeholder="${esc(c)} mit ${esc(st.q.l)}" maxlength="24" autocomplete="off">`).join('')}<button class="btn big lime">Fertig</button></form>`),
      bind: (el, st) => { const f = el.querySelector('#af2'); if (f) f.onsubmit = e => { e.preventDefault(); setInput([0, 1, 2].map(i => f.querySelector('#a' + i).value.trim().slice(0, 24))); fullRender(true) } },
      resolve: (st, inp) => {
        const l = norm(st.q.l), sc = {}, dup = {}; players().forEach(p => { sc[p.id] = 0; dup[p.id] = 0 });
        const words = st.q.c.map((_, i) => { const m = {}; players().forEach(p => { const v = Array.isArray(inp[p.id]) ? inp[p.id][i] : ''; const n = norm(v); if (n.length >= 2 && n[0] === l) (m[n] = m[n] || []).push(p.id) }); return m });
        words.forEach(m => Object.values(m).forEach(ids => ids.forEach(id => { sc[id] += ids.length === 1 ? 2 : 1; if (ids.length > 1) dup[id]++ })));
        const v = Object.values(sc), mx = Math.max(...v), mn = Math.min(...v); const drink = [];
        players().forEach(p => { if (dup[p.id]) drink.push([p.id, dup[p.id], 'doppelte Wörter']); else if (mx > mn && sc[p.id] === mn) drink.push([p.id, 2, 'zu wenig Punkte']) });
        const top = mx > 0 ? Object.keys(sc).filter(i => sc[i] === mx) : [];
        return { sc, inp: Object.fromEntries(players().map(p => [p.id, Array.isArray(inp[p.id]) ? inp[p.id] : []])), drink, give: top.map(i => [i, 3]), pts: top };
      },
      res: (st, r) => `<div class="res">${Object.entries(r.sc).sort((a, b) => b[1] - a[1]).map(([id, n]) => `<div class="r" style="flex-wrap:wrap"><span>${nm(id)}</span><span class="n">${n}</span><span class="cnt" style="width:100%;text-align:left">${(r.inp[id] || []).map(x => esc(x || '–')).join(' · ')}</span></div>`).join('')}</div>`
    },
    cards: {
      em: '🔥', name: 'Party-Mix', desc: 'Gemeinsame Karten mit euren Namen auf allen Handys.', tag: 'Locker', c: '#ffc83d', noReady: true, noRes: true,
      make: st => { const c = cust('mix'); return { t: pick(st, 'mix' + c.length, deck(D.mix.concat(D.nye, c, c, c), D.mix18, st.cfg.spicy)), names: someNames() } },
      q: st => `<div class="bigcard pop ${D.mix18.includes(st.q.t) ? 'spicy' : ''}"><div class="k">Karte ${st.qn || ''}</div><div class="t">${fillWith(st.q.t, st.q.names, st.cfg.f)}</div></div>`,
      resolve: () => ({ drink: [] })
    }
  };
  OG.fwb = Object.assign({}, OG.bingo, { em: '🎆', name: 'Feuerwerk-Bingo', desc: 'Karten mit Dingen, die man beim Feuerwerk sieht. Reihe voll = verteilen!', tag: 'Silvester', c: '#ffb020', make: () => ({ seed: rid(6), fw: 1 }) });
  const GROUPS = [['🗳️ Abstimmen & Enthüllen', ['who', 'never', 'wyr', 'poll', 'whowas', 'maj', 'kenn']], ['⚔️ Teams & Duelle', ['quiz', 'mil', 'guess', 'react', 'duel', 'tap', 'abc', 'chain']], ['🃏 Bluffen & Taktik', ['imp', 'ww', 'kill', 'lie', 'twl', 'fib', 'quip', 'draw', 'auk', 'wbi', 'act', 'hot']], ['🌪️ Chaos', ['bomb', 'spot', 'bingo', 'cards', 'bet']], ['🎆 Silvester', ['nyecd', 'vors', 'fwb']]];
  const MARATHON = ['who', 'never', 'wyr', 'poll', 'quiz', 'guess', 'react', 'tap', 'bomb', 'spot', 'imp', 'lie', 'draw', 'whowas', 'auk', 'quip', 'fib', 'abc', 'wbi', 'bet', 'maj', 'kenn', 'duel', 'chain', 'twl', 'act'];
  const AUTO_MS = 12000;

  function bars(rows) { const mx = Math.max(1, ...rows.map(r => r[1])); return `<div class="res">${rows.map(([l, n]) => `<div class="r"><div class="fill" style="transform:scaleX(${n / mx})"></div><span>${l}</span><span class="n">${n}</span></div>`).join('') || '<div class="cnt">Keine Stimmen</div>'}</div>` }
  function teamWin(w) { return w ? `<div class="teamscore"><div class="t${w}">${TEAM[w].e} Team ${TEAM[w].n} holt den Punkt!</div></div>` : '' }
  const fmtN = n => Number(n).toLocaleString('de-AT', { maximumFractionDigits: 2 });
  function timerBar() { return `<div class="timer"><i id="tbar"></i></div>` }

  /* ---------- Host ---------- */
  function startGame(gid, marathon) {
    const st = clone(N.st); st.phase = 'game'; st.game = gid; st.cfg = { f: S0.factor, spicy: S0.spicy }; st.qn = 0; st.tp = st.tp || { A: 0, B: 0 }; st.pts = st.pts || {}; st.sips = st.sips || {};
    if (marathon) { st.marathon = true; st.auto = true } else if (marathon === false) st.marathon = false;
    st.games = (st.games || 0) + 1; nextRound(st);
  }
  function autoNext() {
    const st = clone(N.st), g = OG[st.game];
    if (st.marathon && st.qn >= (g.mr || 3)) { const opts = MARATHON.filter(x => x !== st.game && !(OG[x].team && players().length < 2)); st.game = rnd(opts); st.qn = 0; st.games = (st.games || 0) + 1 }
    nextRound(st);
  }
  function nextRound(st) {
    st = st || clone(N.st); const g = OG[st.game];
    st.round = (st.round || 0) + 1; st.qn = (st.qn || 0) + 1; st.stage = 'q'; st.res = null; st.t0 = Date.now(); st.dur = g.dur || 0;
    st.q = g.make(st); pubState(st);
  }
  function resolveRound() {
    const st = clone(N.st), g = OG[st.game]; if (st.stage !== 'q') return;
    const r = g.resolve(st, inputs(st)) || {}; st.sips = st.sips || {}; st.pts = st.pts || {}; st.tp = st.tp || { A: 0, B: 0 };
    (r.drink || []).forEach(([id, n]) => st.sips[id] = (st.sips[id] || 0) + sipN(n, st.cfg.f));
    st.stat = st.stat || {}; (r.stat || []).forEach(([k, id, n]) => { st.stat[k] = st.stat[k] || {}; st.stat[k][id] = (st.stat[k][id] || 0) + (n || 1) });
    st.names = st.names || {}; players().forEach(p => st.names[p.id] = p.em + ' ' + p.name); st.tr = Date.now();
    (r.pts || []).forEach(id => st.pts[id] = (st.pts[id] || 0) + 1);
    if (r.win) st.tp[r.win] = (st.tp[r.win] || 0) + 1;
    st.res = r; st.stage = 'res'; pubState(st);
  }
  function hostTick() {
    if (!isHost() || !N.st || N.st.phase !== 'game') return;
    const st = N.st, g = OG[st.game]; if (!g) return;
    if (st.stage === 'res') { if (st.auto && Date.now() > (st.tr || 0) + AUTO_MS) autoNext(); return }
    if (st.stage !== 'q') return; const inp = inputs(st);
    if (g.host) { const h = g.host(st, inp); if (h === 'resolve') return resolveRound(); if (h) return pubState(h) }
    if (!g.noReady || g.ready) { const ps = players(); const ready = g.ready ? g.ready(st, inp) : ps.length > 0 && ps.every(p => inp[p.id] !== undefined); if (ready) return resolveRound() }
    if (st.dur && Date.now() > st.t0 + st.dur + 1500) { if (g.timeout) { const h = g.timeout(st, inp); if (h === 'resolve') return resolveRound(); if (h) return pubState(h) } else if (g.noRes) { if (!g.host) nextRound() } else resolveRound() }
    if (g.noRes && st.auto && !g.host && Date.now() > st.t0 + AUTO_MS) nextRound();
  }
  setInterval(() => {
    hostTick();
    // Host weg? Nach 12 s übernimmt der Spieler mit der kleinsten ID
    if (N.st && N.cli && N.conn) {
      if (!N.P[N.st.host] && N.st.host !== me.id) {
        if (!N.hostGone) N.hostGone = Date.now();
        else if (Date.now() - N.hostGone > 12000) { const ids = players().map(p => p.id).sort(); if (ids[0] === me.id) { const st = clone(N.st); st.host = me.id; if (st.phase === 'game') st.t0 = Date.now(); pubState(st); toast('Du bist jetzt Host 👑'); N.hostGone = 0 } }
      } else N.hostGone = 0;
    }
    // Timer-Balken
    const tb = document.getElementById('tbar');
    if (tb && N.st && N.st.dur) { const s0 = N.roundSeen[N.st.round] || Date.now(); const r = Math.min(1, (Date.now() - s0) / N.st.dur); tb.style.transform = `scaleX(${1 - r})` }
    const ac = document.getElementById('autoc'); if (ac && N.st && N.st.tr) { const left = Math.max(0, Math.ceil((N.st.tr + AUTO_MS - Date.now()) / 1000)); ac.textContent = left ? `⏩ Weiter in ${left} s` : '⏩ gleich …' }
  }, 400);

  /* ---------- Events (Prost-Emojis, Teams) ---------- */
  function onEv(o) {
    if (!o) return;
    if (o.k === 'emo' && typeof o.e === 'string' && o.e.length < 9) floatEmo(o.e);
    if (o.k === 'dr' && o.from !== me.id && N.st && o.r === N.st.round && o.s && Array.isArray(o.s.p) && o.s.p.length <= 600) { syncDraw(); N.draw.s.push(o.s); const cv = document.getElementById('cv'); if (cv) drawStroke(cv.getContext('2d'), o.s, cv.width) }
    if (o.k === 'drc' && o.from !== me.id && N.st && o.r === N.st.round) { syncDraw(); N.draw.s = []; drawAll(document.getElementById('cv')) }
    if (o.k === 'kick' && o.id === me.id && N.st && o.from === N.st.host) { leave(); location.hash = 'online'; setTimeout(() => toast('Du wurdest aus dem Raum geworfen 👢'), 300) }
    if (o.k === 'teams' && o.map && o.map[me.id] && (o.map[me.id] === 'A' || o.map[me.id] === 'B')) { me.team = o.map[me.id]; saveMe(); pubMe(); onChange() }
  }
  function floatEmo(e) {
    const s = document.createElement('div'); s.textContent = e; s.style.cssText = `position:fixed;left:${10 + Math.random() * 80}vw;bottom:-40px;font-size:42px;z-index:70;pointer-events:none;transition:transform 2.4s ease-out,opacity 2.4s`;
    document.body.appendChild(s); requestAnimationFrame(() => { s.style.transform = `translateY(-${60 + Math.random() * 30}vh) rotate(${(Math.random() - .5) * 60}deg)`; s.style.opacity = '0' }); setTimeout(() => s.remove(), 2500);
  }

  /* ---------- Rendering ---------- */
  function onChange() {
    if (N.st && N.st.round && !N.roundSeen[N.st.round]) {
      N.roundSeen[N.st.round] = Date.now();
      if (N.myIn && N.myIn.r !== N.st.round) N.myIn = null;
    }
    if (N.st && N.st.phase === 'game' && N.st.stage === 'res' && N.lastResRound !== N.st.round) { N.lastResRound = N.st.round; const r = N.st.res || {}; if ((r.drink || []).some(d => d[0] === me.id)) { buzz([80, 60, 80]); beep(220, .3, 'sawtooth') } else { fanfare() } if (r.win === me.team || (r.give || []).some(g => g[0] === me.id)) conf(90) }
    wishCheck();
    hostTick();
    if (location.hash.startsWith('#raum-') || location.hash.startsWith('#tv-') || location.hash === '#online') render();
  }
  function wishCheck() {
    const st = N.st; if (!st || !st.wish || N.wishSeen === st.wish || N.tv) return;
    N.wishSeen = st.wish; if (Date.now() - st.wish > 90000) return;
    const w = players().filter(p => p.wi && String(p.wi).trim());
    overlay(`<h2 style="margin:0 0 10px">🎆 Eure Wünsche für 2027</h2><div class="list">${w.map(p => `<div><span>${nm(p.id)}</span><b style="max-width:60%;text-align:right">${esc(String(p.wi).slice(0, 80))}</b></div>`).join('') || '<div>Keine Wünsche eingetragen 🤷</div>'}</div><button class="btn big" style="margin-top:12px" onclick="closeOverlay()">Prost! 🥂</button>`);
    try { fireworks(6000); fanfare() } catch (e) { }
  }
  setInterval(() => {
    const st = N.st; if (!st || N.tv) return; const d = new Date();
    if (isHost() && !st.wishDone && d.getMonth() === 0 && d.getDate() === 1 && d.getHours() === 0 && d.getMinutes() < 10) { const s = clone(st); s.wish = Date.now(); s.wishDone = 1; pubState(s) }
    const h = st.home; if (!h || !h.t) return; const [hh, mm] = h.t.split(':').map(Number); const diff = ((d.getHours() * 60 + d.getMinutes()) - (hh * 60 + mm) + 1440) % 1440;
    const key = 'home_' + N.code + h.t; if (diff < 60 && Date.now() - store.get(key, 0) > 12 * 3600000) {
      store.set(key, Date.now()); buzz([100, 60, 100]);
      overlay(`<h2 style="margin:0 0 10px">🚕 Heimweg-Check</h2><div class="list"><div><span>Wer fährt, wer schläft wo? Klärt es jetzt!</span></div><div><span>💧 Alle ein Glas Wasser trinken</span></div><div><span>📵 Handys, Schlüssel, Jacken da?</span></div>${h.tx ? `<div><span>🚕 Taxi</span><a class="pill on" href="tel:${esc(h.tx)}">${esc(h.tx)}</a></div>` : ''}<div><span>🚆 Fahrplan</span><a class="pill" target="_blank" rel="noopener" href="https://www.oebb.at">ÖBB</a></div><div><span>🚨 Notruf</span><a class="pill" href="tel:112">112</a></div></div><button class="btn big" style="margin-top:12px" onclick="closeOverlay()">Alles klar</button>`);
    }
  }, 20000);
  function stKey() { const s = N.st; if (!s) return 'none' + N.status; const q = s.q || {}; return [N.status, s.phase, s.game, s.round, s.stage, q.h, q.n, q.k, q.ph, s.host === me.id, s.auto].join('|') }
  const TVHIDE = ['imp', 'ww', 'wbi', 'bingo', 'cards', 'draw', 'spot', 'bomb', 'react', 'tap', 'lie'];
  function tvRender() {
    const st = N.st;
    if (N.status !== 'in') { root.innerHTML = `<div class="tv"><div class="bigcard pop"><div class="k">📺 TV-Modus</div><div class="t">${N.status === 'connecting' ? 'Verbinde …' : esc(N.err || 'Nicht verbunden')}</div></div></div>`; N.key = ''; return }
    const inp = st && st.phase === 'game' ? inputs(st) : {};
    const sig = [stKey(), players().map(p => p.id + p.name + p.em).join(), JSON.stringify(st && st.sips || {}), Object.keys(inp).join(), (st && st.wish) ? Math.floor(Date.now() / 15000) + '' + st.wish : ''].join('#');
    if (sig === N.tvSig) return; N.tvSig = sig; N.key = stKey();
    let main = '', side = '';
    if (!st) main = `<div class="bigcard pop"><div class="k">Raum ${esc(N.code)}</div><div class="t">Raum wurde geschlossen</div></div>`;
    else if (st.wish && Date.now() - st.wish < 90000) {
      const w = players().filter(p => p.wi && String(p.wi).trim());
      main = `<div class="bigcard pop"><div class="k">🎆 Prost Neujahr!</div><div class="t">Eure Wünsche für 2027</div></div><div class="list">${w.map(p => `<div><span>${nm(p.id)}</span><b style="max-width:65%;text-align:right;font-size:1.1em">${esc(String(p.wi).slice(0, 80))}</b></div>`).join('') || '<div>Keine Wünsche eingetragen</div>'}</div>`;
    } else if (st.phase === 'end') {
      const A = awards(st);
      main = `<div class="bigcard pop"><div class="k">🏆 Der Abend</div><div class="t">${A.games} Spiele · ${A.total} Schlucke</div></div><div class="awards">${A.L.map(a => `<div class="aw"><div class="e">${a.em}</div><div><small>${a.t}</small><b>${esc(a.who)}</b><span>${esc(a.n)}</span></div></div>`).join('')}</div>`;
    } else if (st.phase !== 'game') {
      main = `<div class="bigcard pop"><div class="k">Mitspielen auf dem Handy</div><div class="t" style="font-size:clamp(20px,2.4vw,34px)">${esc(location.host + location.pathname)}</div><div class="s">Online → Code eingeben</div></div>
        <div class="codebox"><div class="cnt">Raum-Code</div><div class="c" style="font-size:clamp(80px,14vw,200px)">${esc(N.code)}</div></div>
        <div class="tvppl">${players().map(p => `<span class="pill on">${p.em} ${esc(p.name)}</span>`).join('') || '<div class="cnt">Noch keiner da …</div>'}</div>`;
    } else {
      const g = OG[st.game]; if (!g) return;
      const head = `<div class="ghead"><div class="em">${g.em}</div><div><h2>${g.name}</h2><p>Runde ${st.qn || 1}</p></div></div>`;
      if (st.stage === 'q') {
        let body = ''; const t = document.createElement('div');
        if (!TVHIDE.includes(st.game)) { try { t.innerHTML = g.q(st, undefined); t.querySelectorAll('textarea,input,form,.list,select,canvas,.hint,.status,#sec,.secret').forEach(x => x.remove()); t.querySelectorAll('button').forEach(b => b.style.pointerEvents = 'none'); body = t.innerHTML } catch (e) { body = '' } }
        if (!body.trim()) body = `<div class="bigcard pop"><div class="k">${g.name}</div><div class="t">🤫 Schaut auf eure Handys!</div></div>${timerBar()}`;
        const ps = players();
        body += `<div class="tvppl">${ps.map(p => `<span class="pill ${inp[p.id] !== undefined ? 'on' : ''}">${p.em} ${esc(p.name)} ${inp[p.id] !== undefined ? '✓' : '…'}</span>`).join('')}</div>`;
        main = head + body;
      } else {
        const r = st.res || {};
        main = head + `<div class="pop">${g.res ? g.res(st, r) : ''}</div>` + ((r.drink || []).length ? `<div class="list">${r.drink.map(([id, n, why]) => `<div><span>${nm(id)}</span><span class="cnt" style="margin-left:auto">${esc(why || '')}</span><b>🍺 ${sipN(n, st.cfg.f)}</b></div>`).join('')}</div>` : '') + ((r.give || []).length ? `<div class="list">${r.give.map(([id, n]) => `<div><span>${nm(id)}</span><span class="cnt" style="margin-left:auto">verteilt</span><b>🎁 ${sipN(n, st.cfg.f)}</b></div>`).join('')}</div>` : '');
      }
      side = leaderboard(st);
    }
    root.innerHTML = `<div class="tv"><div class="row" style="justify-content:space-between;margin-bottom:12px"><span class="pill">📺 TV · Raum <b style="color:var(--lime);font-family:Unbounded">${esc(N.code)}</b></span><button class="pill" id="tvx">✕</button></div><div class="tvmain"><div id="tvc">${main}</div><div>${side}</div></div></div>`;
    root.querySelector('#tvx').onclick = () => { leave(); N.tv = false; location.hash = 'online' };
  }
  function render() {
    if (N.tv) return tvRender();
    if (N.status !== 'in') { root.innerHTML = setupView(); bindSetup(); N.key = ''; return }
    if (!N.st) { root.innerHTML = `<button class="back" id="lv">← Raum verlassen</button><section class="box"><h2>Raum ${esc(N.code)} wurde geschlossen</h2><p class="hint">Der Host hat den Raum beendet.</p></section>`; root.querySelector('#lv').onclick = () => { leave(); go('online'); render() }; return }
    const k = stKey(); if (k !== N.key) fullRender(); else live();
  }
  function fullRender(force) {
    const old = root.querySelector('#og'); if (old && old._clean) old._clean();
    N.key = stKey(); const st = N.st;
    root.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><button class="back" id="lv" style="margin:0">← Verlassen</button>
      <div class="row" style="gap:6px"><span class="pill"><span class="conn" id="cdot"></span> Raum <b style="color:var(--lime);font-family:Unbounded">${esc(N.code)}</b></span><button class="pill" id="share">🔗</button><button class="pill" id="tvb">📺</button></div></div>
      <div id="og"></div><div id="olive" style="margin-top:14px"></div>
      <div class="row" style="justify-content:center;margin-top:14px;gap:8px">${['🍻', '🔥', '😂', '💀', '🥴', '❤️'].map(e => `<button class="pill" data-emo="${e}" style="font-size:20px">${e}</button>`).join('')}</div>`;
    root.querySelector('#lv').onclick = () => { leave(); location.hash = 'online' };
    root.querySelector('#share').onclick = share;
    root.querySelector('#tvb').onclick = () => { const u = location.origin + location.pathname + '#tv-' + N.code; try { navigator.clipboard.writeText(u) } catch (e) { } toast('📺 TV-Link kopiert – am Fernseher öffnen'); };
    root.querySelectorAll('[data-emo]').forEach(b => b.onclick = () => { emit({ k: 'emo', e: b.dataset.emo }); buzz(10) });
    const og = root.querySelector('#og');
    if (st.phase === 'end') endView(og); else if (st.phase !== 'game') lobbyView(og); else gameView(og);
    live();
  }
  function live() {
    const d = document.getElementById('cdot'); if (d) d.classList.toggle('on', N.conn);
    const ol = document.getElementById('olive'); if (!ol || !N.st) return; const st = N.st;
    if (st.phase === 'game' && st.stage === 'q') {
      const g = OG[st.game]; const inp = inputs(st);
      if (g && g.live) ol.innerHTML = g.live(st, inp);
      else if (g && (g.showIn ? g.showIn(st) : !g.noReady)) { const ps = players(); ol.innerHTML = `<section class="box" style="padding:12px 14px"><div class="row" style="gap:6px">${ps.map(p => `<span class="pill ${inp[p.id] !== undefined ? 'on' : ''}">${p.em} ${esc(p.name)} ${inp[p.id] !== undefined ? '✓' : '…'}</span>`).join('')}</div></section>`; }
      else ol.innerHTML = '';
    } else if (st.phase === 'game') ol.innerHTML = (st.auto ? '<div class="waiting" id="autoc">⏩</div>' : '') + leaderboard(st);
    else ol.innerHTML = '';
    if (st.phase !== 'game') { const t = document.getElementById('teams'); if (t) t.innerHTML = teamsHTML() }
    const cn = document.getElementById('cuN'); if (cn) cn.textContent = players().reduce((n, p) => n + (Array.isArray(p.cu) ? p.cu.length : 0), 0) + ' im Raum';
    hostBar();
  }
  function hostBar() {
    const hb = document.getElementById('hostbar'); if (!hb || !N.st) return; const st = N.st;
    if (!isHost()) { hb.innerHTML = st.phase === 'game' ? `<div class="waiting">👑 ${nm(st.host)} steuert das Spiel</div>` : ''; return }
    if (st.phase !== 'game') { hb.innerHTML = ''; return }
    const g = OG[st.game]; const xb = st.stage === 'q' && g.hostBtns ? g.hostBtns(st) : [];
    const auto = `<button class="btn alt ${st.auto ? 'on' : ''}" id="hAuto" style="flex:none">${st.auto ? '⏩ Auto an' : '⏸ Auto aus'}</button>`;
    if (st.stage === 'q') hb.innerHTML = xb.map((b, i) => `<button class="btn big lime" data-xb="${i}">${b[0]}</button>`).join('') + (g.noRes ? `<button class="btn big ${xb.length ? 'alt' : 'lime'}" id="hNext">Nächste Karte →</button>` : `<button class="btn alt" id="hRes">Auflösen</button>`) + auto + `<button class="btn alt" id="hEnd" style="flex:none">🏠</button>`;
    else hb.innerHTML = `<button class="btn big lime" id="hNext">${st.marathon ? '🎲 Weiter' : 'Nächste Runde →'}</button>${auto}<button class="btn alt" id="hEnd" style="flex:none">🏠</button>`;
    hb.querySelectorAll('[data-xb]').forEach(b => b.onclick = () => xb[+b.dataset.xb][1]());
    hb.querySelector('#hAuto').onclick = () => { const s = clone(N.st); s.auto = !s.auto; if (!s.auto) s.marathon = false; s.tr = Date.now(); pubState(s); toast(s.auto ? 'Auto-Weiter an ⏩' : 'Auto-Weiter aus') };
    const n = hb.querySelector('#hNext'); if (n) n.onclick = () => st.stage === 'res' ? autoNext() : nextRound();
    const r = hb.querySelector('#hRes'); if (r) r.onclick = resolveRound;
    hb.querySelector('#hEnd').onclick = () => { const s = clone(N.st); s.phase = 'lobby'; s.game = null; s.stage = null; s.marathon = false; s.auto = false; pubState(s) };
  }
  function leaderboard(st) {
    const ps = players(); const rows = ps.map(p => [p, st.sips && st.sips[p.id] || 0, st.pts && st.pts[p.id] || 0]).sort((a, b) => b[1] - a[1]);
    const g = OG[st.game];
    return `<section class="box"><div class="secttl"><h2 style="font-size:16px">🥃 Schluck-Konto</h2>${g && g.team ? `<div class="row" style="gap:6px"><span class="pill" style="color:var(--A)">${TEAM.A.e} ${st.tp && st.tp.A || 0}</span><span class="pill" style="color:var(--B)">${TEAM.B.e} ${st.tp && st.tp.B || 0}</span></div>` : ''}</div>
      <div class="lb">${rows.map(([p, s, pt], i) => `<div><span>${i === 0 && s ? '🏆' : ''}${p.em}</span><span style="color:${safeCol(p.col) || 'inherit'}">${esc(p.name)}</span>${p.id === me.id ? ' <span class="me" style="color:var(--lime);font-size:11px">DU</span>' : ''}${pt ? `<span class="cnt">⭐${pt}</span>` : ''}<b>${s}</b></div>`).join('')}</div></section>`;
  }
  function teamsHTML() {
    const ps = players();
    return ['A', 'B'].map(t => `<div class="team ${t}"><h3><span>${TEAM[t].e} ${TEAM[t].n}</span><span>${ps.filter(p => p.team === t).length}</span></h3>${ps.filter(p => p.team === t).map(p => `<div class="pp"><span class="av">${p.em}</span>${esc(p.name)}${p.id === me.id ? '<span class="me">du</span>' : ''}${N.st && p.id === N.st.host ? ' 👑' : ''}${isHost() && p.id !== me.id ? `<button class="kick" data-kick="${p.id}" title="rauswerfen">✕</button>` : ''}</div>`).join('') || '<div class="cnt">leer</div>'}</div>`).join('');
  }
  function lobbyView(og) {
    const host = isHost(); const allCu = players().reduce((n, p) => n + (Array.isArray(p.cu) ? p.cu.length : 0), 0);
    const CUK = { who: ['👉 Wer würde eher', 'Wer würde eher … (z. B. Insider über euch)'], never: ['🙊 Ich hab noch nie', 'Ich hab noch nie …'], mix: ['🔥 Aufgabe', 'z. B. {p} muss … oder trinkt {2}'], quiz: ['🧠 Quizfrage', 'Frage | richtig | falsch | falsch | falsch'] };
    og.innerHTML = `<section class="box"><div class="codebox"><div class="cnt">Raum-Code</div><div class="c">${esc(N.code)}</div><button class="btn alt" id="share2">🔗 Link schicken</button></div></section>
      <section class="box"><div class="secttl"><h2>Teams</h2><button class="btn alt" id="sw">${TEAM[me.team === 'A' ? 'B' : 'A'].e} Team wechseln</button></div><div class="ppl" id="teams">${teamsHTML()}</div>
      ${host ? '<button class="btn alt" id="mixT" style="margin-top:10px;width:100%">🔀 Teams fair mischen</button>' : ''}</section>
      ${host ? `<section class="box"><div class="choice"><button class="btn big" id="mara">🎢 Party-Marathon</button><button class="btn big gold" id="rndG">🎲 Zufallsspiel</button></div><div class="hint">Marathon: Spiele wechseln automatisch, Runden laufen von selbst weiter. Du kannst trotzdem jederzeit eingreifen.</div></section>` : ''}
      <section class="box"><div class="secttl"><h2>${host ? 'Spiel wählen' : 'Spiele'}</h2>${host ? '<span class="pill">👑 du bist Host</span>' : ''}</div>
      ${host ? '' : `<div class="hint" style="margin:-4px 0 10px">👑 ${nm(N.st.host)} wählt das Spiel.</div>`}
      ${GROUPS.map(([t, ids]) => `<h3 class="grp">${t}</h3><div class="grid">${ids.map(id => { const g = OG[id]; return `<button class="game" style="--c:${g.c}" data-g="${id}" ${host ? '' : 'disabled'}><div class="em">${g.em}</div><h3>${g.name}</h3><p>${g.desc}</p><div class="tag">${g.tag}</div></button>` }).join('')}</div>`).join('')}
      ${host ? `<div class="hint">Einstellungen oben (🌶️ 18+ / 🥃 Faktor) gelten für den Raum, wenn du ein Spiel startest.</div>` : ''}</section>
      <section class="box"><div class="secttl"><h2>🎉 Party-Extras</h2></div>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn alt ${me.drv ? 'on' : ''}" id="drv">🚗 ${me.drv ? 'Ich fahre ✓' : 'Ich fahre heute'}</button></div>
        <div class="hint" style="margin:12px 0 6px">🎆 Dein Wunsch fürs neue Jahr – erscheint um 0:00 bei allen und auf dem Fernseher</div>
        <div class="row"><input type="text" id="wish" maxlength="80" value="${esc(me.wi || '')}" placeholder="Mein Wunsch für 2027 …" autocomplete="off"></div>
        ${host ? '<button class="btn alt" id="wishNow" style="margin-top:8px">🎆 Wünsche jetzt zeigen</button>' : ''}
        <div class="hint" style="margin:14px 0 6px">🎵 Playlists (öffnet Spotify)</div>
        <div class="row" style="gap:6px;flex-wrap:wrap"><a class="pill" target="_blank" rel="noopener" href="https://open.spotify.com/search/Vorgl%C3%BChen%20Party">🔥 Vorglühen</a><a class="pill" target="_blank" rel="noopener" href="https://open.spotify.com/search/Party%20Hits%20Deutsch">🪩 Party</a><a class="pill" target="_blank" rel="noopener" href="https://open.spotify.com/search/Chill%20Lounge">🛋️ Chill</a></div>
        ${host ? `<div class="hint" style="margin:14px 0 6px">🚕 Heimweg-Check – erinnert alle: Wer fährt? Wer schläft wo?</div><div class="row" style="gap:6px"><input type="time" id="homeT" value="${esc((N.st.home || {}).t || '03:00')}" style="flex:none;width:110px"><input type="text" id="homeTx" placeholder="Taxi-Nummer (optional)" maxlength="24" value="${esc((N.st.home || {}).tx || '')}"><button class="btn alt" id="homeSave" style="flex:none">OK</button></div>` : N.st.home ? `<div class="hint" style="margin-top:12px">🚕 Heimweg-Check um ${esc(N.st.home.t)} Uhr</div>` : ''}</section>
      <section class="box"><div class="secttl"><h2>✍️ Eure Insider</h2><span class="pill" id="cuN">${allCu} im Raum</span></div>
        <div class="hint" style="margin:-4px 0 10px">Eigene Fragen & Insider – tauchen dann in den Spielen auf. Jeder kann was beitragen.</div>
        <form id="cuF" class="list"><select id="cuK">${Object.entries(CUK).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
        <div class="row"><input type="text" id="cuT" maxlength="200" placeholder="${esc(CUK.who[1])}" autocomplete="off"><button class="btn">+</button></div></form>
        <div class="chips" id="cuL">${me.cu.map((c, i) => `<span class="chip"><small>${(CUK[c.k] || ['?'])[0].split(' ')[0]}</small> ${esc(c.t.length > 46 ? c.t.slice(0, 44) + '…' : c.t)}<button data-cu="${i}">✕</button></span>`).join('')}</div></section>
      ${N.st.sips && Object.keys(N.st.sips).length ? leaderboard(N.st) + (host ? '<button class="btn big" id="endB" style="margin-bottom:14px">🏁 Abend beenden & Awards zeigen</button>' : '') : ''}`;
    og.querySelector('#share2').onclick = share;
    og.querySelector('#drv').onclick = e => { me.drv = !me.drv; saveMe(); pubMe(); onChange(); fullRender(true) };
    og.querySelector('#wish').oninput = e => { me.wi = e.target.value.slice(0, 80); saveMe(); pubMe() };
    const wn = og.querySelector('#wishNow'); if (wn) wn.onclick = () => { const s = clone(N.st); s.wish = Date.now(); pubState(s) };
    const hs = og.querySelector('#homeSave'); if (hs) hs.onclick = () => { const t = og.querySelector('#homeT').value || '03:00', tx = og.querySelector('#homeTx').value.replace(/[^0-9+ \/-]/g, '').slice(0, 24); const s = clone(N.st); s.home = { t, tx }; pubState(s); toast('🚕 Heimweg-Check um ' + t + ' gespeichert') };
    og.querySelector('#sw').onclick = () => { me.team = me.team === 'A' ? 'B' : 'A'; saveMe(); pubMe(); onChange(); live() };
    og.querySelector('#teams').onclick = e => { const b = e.target.closest('[data-kick]'); if (!b || !isHost()) return; const p = pById(b.dataset.kick); if (!p || !confirm(p.name + ' aus dem Raum werfen?')) return; emit({ k: 'kick', id: p.id, from: me.id }); N.cli.publish(N.base + 'p/' + p.id, '', { retain: true, qos: 1 }); delete N.P[p.id]; onChange() };
    const mt = og.querySelector('#mixT'); if (mt) mt.onclick = () => { const ps = shuffle(players()); const map = {}; ps.forEach((p, i) => map[p.id] = i % 2 ? 'B' : 'A'); emit({ k: 'teams', map }); toast('Teams gemischt 🔀') };
    if (host) {
      og.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { if (players().length < 2) toast('Tipp: Mit mehr Leuten macht’s mehr Spaß!'); startGame(b.dataset.g, false) });
      og.querySelector('#mara').onclick = () => startGame(rnd(MARATHON), true);
      og.querySelector('#rndG').onclick = () => startGame(rnd(MARATHON), false);
      const eb = og.querySelector('#endB'); if (eb) eb.onclick = () => { const s = clone(N.st); s.phase = 'end'; s.names = s.names || {}; players().forEach(p => s.names[p.id] = p.em + ' ' + p.name); pubState(s); fireworks(4000) };
    }
    const k = og.querySelector('#cuK'), t = og.querySelector('#cuT');
    k.onchange = () => { t.placeholder = CUK[k.value][1]; t.focus() };
    og.querySelector('#cuF').onsubmit = e => {
      e.preventDefault(); let v = t.value.trim(); if (!v) return; const kk = k.value;
      if (kk === 'quiz' && v.split('|').filter(x => x.trim()).length < 3) return toast('Format: Frage | richtig | falsch');
      if (kk === 'who' && !/^wer würde/i.test(v)) v = 'Wer würde eher ' + v.replace(/^[a-zäöü]/, c => c);
      if (kk === 'never' && !/^ich hab/i.test(v)) v = 'Ich hab noch nie ' + v;
      if (kk === 'who' && !/\?$/.test(v)) v += '?'; if (kk === 'never' && !/[.!?]$/.test(v)) v += '.';
      if (me.cu.length >= 40) return toast('Max. 40 Insider'); me.cu.push({ k: kk, t: v.slice(0, 200) }); saveMe(); pubMe(); t.value = ''; toast('Insider gespeichert ✍️'); N.key = ''; fullRender();
    };
    og.querySelector('#cuL').onclick = e => { const b = e.target.closest('[data-cu]'); if (!b) return; me.cu.splice(+b.dataset.cu, 1); saveMe(); pubMe(); N.key = ''; fullRender() };
  }
  /* ---------- Abend-Ende: Awards ---------- */
  function awards(st) {
    const nmS = id => st.names && st.names[id] || nm(id); const ids = Object.keys(st.names || {});
    const top = (o, lo) => { const e = Object.entries(o || {}).filter(([id]) => ids.includes(id)); if (!e.length) return null; e.sort((a, b) => lo ? a[1] - b[1] : b[1] - a[1]); if (!lo && !e[0][1]) return null; return [e[0][0], e[0][1]] };
    const sipsAll = {}; ids.forEach(id => sipsAll[id] = (st.sips || {})[id] || 0);
    const S = st.stat || {}; const L = [];
    const add = (em, t, x, unit) => { if (x) L.push({ em, t, who: nmS(x[0]), n: x[1] + ' ' + (x[1] === 1 ? unit[0] : unit[1]) }) };
    add('🍺', 'Säufer des Abends', top(sipsAll), ['Schluck', 'Schlucke']); if (ids.length > 1) add('😇', 'Heiligenschein', top(sipsAll, true), ['Schluck', 'Schlucke']);
    add('🧠', 'Superhirn', top(st.pts), ['Punkt', 'Punkte']); add('👉', 'Meistgewählt', top(S.voted), ['Stimme', 'Stimmen']); add('🤡', 'Comedian', top(S.funny), ['Sieg', 'Siege']); add('🕵️', 'Pokerface', top(S.poker), ['mal geblufft', 'mal geblufft']);
    add('🚨', 'Schlechtester Lügner', top(S.caught), ['mal erwischt', 'mal erwischt']); add('💥', 'Bombenmagnet', top(S.boom), ['Explosion', 'Explosionen']); add('🎯', 'Lieblingsopfer', top(S.victim), ['Aufgabe', 'Aufgaben']);
    const tp = st.tp || {}; if ((tp.A || 0) !== (tp.B || 0)) { const w = tp.A > tp.B ? 'A' : 'B'; L.push({ em: TEAM[w].e, t: 'Sieger-Team', who: 'Team ' + TEAM[w].n, n: (tp[w] || 0) + ':' + (tp[w === 'A' ? 'B' : 'A'] || 0) }) }
    const total = Object.values(sipsAll).reduce((a, b) => a + b, 0);
    return { L, total, games: st.games || 0, rank: Object.entries(sipsAll).sort((a, b) => b[1] - a[1]).map(([id, n]) => [nmS(id), n]) };
  }
  function endView(og) {
    const st = N.st, A = awards(st), host = isHost();
    og.innerHTML = `<div class="hero" style="padding:22px;margin-bottom:14px"><div class="emo" style="font-size:90px">🏆</div><h1 style="font-size:clamp(34px,9vw,56px)">DER<span>ABEND.</span></h1><p>${A.games} Spiele · ${A.total} Schlucke insgesamt</p></div>
      <div class="awards">${A.L.map((a, i) => `<div class="aw pop" style="animation-delay:${i * .12}s"><div class="e">${a.em}</div><div><small>${a.t}</small><b>${esc(a.who)}</b><span>${esc(a.n)}</span></div></div>`).join('') || '<div class="cnt">Noch nicht genug gespielt 😅</div>'}</div>
      <section class="box" style="margin-top:14px"><div class="secttl"><h2 style="font-size:16px">🥃 Endstand</h2></div><div class="lb">${A.rank.map(([n, v], i) => `<div><span>${['🥇', '🥈', '🥉'][i] || ''}</span>${esc(n)}<b>${v}</b></div>`).join('')}</div></section>
      <button class="btn big lime" id="shot">📸 Als Bild teilen</button>
      ${host ? `<div class="choice" style="margin-top:10px"><button class="btn alt" id="back">🏠 Weiterspielen</button><button class="btn alt" id="reset">🔄 Neuer Abend (Konto auf 0)</button></div>` : ''}`;
    og.querySelector('#shot').onclick = () => shareImg(A);
    if (host) {
      og.querySelector('#back').onclick = () => { const s = clone(N.st); s.phase = 'lobby'; pubState(s) };
      og.querySelector('#reset').onclick = () => { if (!confirm('Alle Schlucke & Punkte auf 0 setzen?')) return; const s = clone(N.st); Object.assign(s, { phase: 'lobby', sips: {}, pts: {}, tp: { A: 0, B: 0 }, stat: {}, games: 0, names: {} }); pubState(s) };
    }
    if (N.lastEnd !== st.v) { N.lastEnd = st.v; conf(160); fanfare(); try { const h = store.get('hist', []) || []; const w = A.rank[0]; h.push({ t: Date.now(), g: A.games, s: A.total, w: w ? w[0].replace(/<[^>]*>/g, '') : '' }); store.set('hist', h.slice(-30));
      const lg = store.get('league', {}) || {}; Object.keys(st.names || {}).forEach(id => { const nn = String(st.names[id]).replace(/^\S+\s/, ''); const e = lg[nn] = lg[nn] || { s: 0, n: 0, d: 0 }; e.s += (st.sips || {})[id] || 0; e.n++; if ((id === me.id && me.drv) || (N.P[id] && N.P[id].drv === true)) e.d++ }); store.set('league', lg) } catch (e) { } }
  }
  async function shareImg(A) {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1080, 1350); g.addColorStop(0, '#3b1650'); g.addColorStop(.55, '#120e1a'); g.addColorStop(1, '#13203f'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = '#c8ff3d'; x.font = '900 84px Unbounded, sans-serif'; x.fillText('SCHÜTZENFEST', 70, 180);
    x.fillStyle = '#fbf7ff'; x.font = '600 40px "Space Grotesk", sans-serif'; const d = new Date(); x.fillText(`Der Abend · ${d.toLocaleDateString('de-AT')} · ${A.total} Schlucke`, 74, 250);
    let y = 340; A.L.slice(0, 8).forEach(a => {
      x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect ? x.roundRect(60, y - 70, 960, 110, 28) : x.rect(60, y - 70, 960, 110); x.fill();
      x.font = '64px sans-serif'; x.fillStyle = '#fff'; x.fillText(a.em, 90, y + 10);
      x.font = '600 28px "Space Grotesk", sans-serif'; x.fillStyle = '#a497b8'; x.fillText(a.t.toUpperCase(), 190, y - 22);
      x.font = '800 40px Unbounded, sans-serif'; x.fillStyle = '#fbf7ff'; x.fillText(a.who.slice(0, 22), 190, y + 26);
      x.font = '700 30px "Space Grotesk", sans-serif'; x.fillStyle = '#ffc83d'; x.textAlign = 'right'; x.fillText(a.n, 990, y + 22); x.textAlign = 'left'; y += 125;
    });
    x.fillStyle = '#a497b8'; x.font = '500 30px "Space Grotesk", sans-serif'; x.fillText('schuetzl.github.io/prost', 70, 1300);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); const file = new File([blob], 'prost-abend.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Schützenfest – Der Abend' }); return } } catch (e) { return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'prost-abend.png'; a.click(); toast('Bild gespeichert 📸');
  }
  function gameView(og) {
    const st = N.st, g = OG[st.game]; if (!g) { og.innerHTML = '<div class="cnt">Unbekanntes Spiel</div>'; return }
    const my = N.myIn && N.myIn.r === st.round ? N.myIn.v : undefined;
    const head = `<div class="ghead"><div class="em">${g.em}</div><div><h2>${g.name}</h2><p>${st.qn === 1 ? esc(g.desc) + '<br>' : ''}Runde ${st.qn || 1}${g.team ? ` · ${TEAM[me.team].e} du bist Team ${TEAM[me.team].n}` : ''}</p></div></div>`;
    let body = '';
    if (st.stage === 'q') body = g.q(st, my && typeof my === 'object' && 'pass' in my ? undefined : my);
    else {
      const r = st.res || {};
      const mine = (r.drink || []).filter(d => d[0] === me.id).reduce((s, d) => s + sipN(d[1], st.cfg.f), 0);
      const give = (r.give || []).filter(d => d[0] === me.id).reduce((s, d) => s + sipN(d[1], st.cfg.f), 0);
      body = `<div class="pop">${g.res ? g.res(st, r) : ''}</div>
        ${mine && me.drv ? driverBox(st, mine) : mine ? `<div class="drink">🍺 Du trinkst ${mine} ${mine === 1 ? 'Schluck' : 'Schlucke'}<small>${esc((r.drink.find(d => d[0] === me.id) || [])[2] || '')}</small></div>` : give ? '' : `<div class="drink" style="background:linear-gradient(135deg,#1f6b3a,#2a8f55)">😎 Du bist safe</div>`}
        ${give ? `<div class="drink" style="background:linear-gradient(135deg,var(--blue),var(--cyan));color:#061">🎁 Du verteilst ${give} Schlucke</div>` : ''}
        ${(r.drink || []).length ? `<div class="list">${r.drink.map(([id, n, why]) => `<div><span>${nm(id)}</span><span class="cnt" style="margin-left:auto">${esc(why || '')}</span><b>${sipN(n, st.cfg.f)}</b></div>`).join('')}</div>` : ''}`;
    }
    og.innerHTML = head + `<div class="stage" id="gst">${body}</div><div class="hostbar" id="hostbar" style="margin-top:12px"></div>`;
    const gs = og.querySelector('#gst');
    gs.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
      let v = b.dataset.v; if (v === 'true') v = true; else if (v === 'false') v = false; else if (/^\d+$/.test(v) && (st.game === 'quiz' || g.num)) v = +v;
      if (g.val) v = g.val(st, v); setInput(v); buzz(15); beep(900, .04);
      gs.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b));
      if (st.game === 'quiz' || st.game === 'bomb' || st.game === 'lie') gs.querySelectorAll('[data-v]').forEach(x => x.disabled = true);
      if (st.game === 'never' || st.game === 'wyr' || st.game === 'spot') gs.querySelectorAll('[data-v]').forEach(x => { x.classList.toggle('lime', x === b); x.classList.toggle('alt', x !== b && st.game !== 'wyr') });
    });
    if (st.stage === 'q' && g.bind) g.bind(gs, st, my);
    if (st.stage === 'res' && g.resBind) g.resBind(gs, st);
    og._clean = gs._clean;
    if (st.game === 'bomb' && st.stage === 'q') { let c = 0; const iv = setInterval(() => { if (!document.contains(gs)) return clearInterval(iv); beep(st.q.h === me.id ? 1300 : 700, .04, 'square', .04); if (st.q.h === me.id && c++ % 2 === 0) buzz(15) }, 450); const prev = og._clean; og._clean = () => { clearInterval(iv); prev && prev() } }
    if (st.stage === 'q' && st.q && st.q.h === me.id && (st.game === 'bomb' || st.game === 'spot')) buzz([60, 40, 60]);
  }

  /* ---------- Setup ---------- */
  function setupView() {
    const pre = (location.hash.match(/^#raum-([A-Za-z]{4})/) || [])[1] || '';
    return `<button class="back" data-go="home">← Start</button>
      <div class="hero" style="padding:22px"><div class="emo" style="font-size:90px">📲</div><h1 style="font-size:clamp(34px,9vw,56px)">ONLINE<span>SPIELEN.</span></h1><p>Einer erstellt den Raum, alle anderen treten mit dem Code bei. Jeder spielt am eigenen Handy.</p></div>
      <section class="box"><div class="secttl"><h2>Du</h2></div>
        <div class="row"><input type="text" id="myName" maxlength="16" placeholder="Dein Name" value="${esc(me.name)}" autocomplete="off"></div>
        <div class="emopick" id="emo">${EMO.map(e => `<button class="${e === me.em ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div>
        <div class="row" id="colp" style="gap:8px;margin-top:10px">${COLS.map(c => `<button type="button" data-c="${c}" style="width:34px;height:34px;border-radius:50%;background:${c};border:3px solid ${c === me.col ? '#fff' : 'transparent'};box-shadow:0 0 10px ${c}"></button>`).join('')}</div></section>
      ${(store.get('hist', []) || []).length ? `<section class="box"><div class="secttl"><h2>📜 Eure Abende</h2></div><div class="list">${store.get('hist', []).slice().reverse().slice(0, 8).map(h => `<div><span>${new Date(h.t).toLocaleDateString('de-AT')}</span><span class="cnt" style="margin-left:auto">${h.g} Spiele · ${h.s} Schlucke</span><b>🏆 ${esc(h.w || '–')}</b></div>`).join('')}</div></section>` : ''}
      <section class="box"><div class="secttl"><h2>Beitreten</h2></div>
        <form class="row" id="joinF"><input type="text" class="code" id="code" maxlength="4" placeholder="CODE" value="${esc(pre)}" autocomplete="off" autocapitalize="characters"><button class="btn lime big" style="width:auto;flex:none">Los</button></form></section>
      <button class="btn huge" id="create">👑 Neuen Raum erstellen</button>
      ${N.status === 'connecting' ? '<div class="waiting dots" style="margin-top:14px">Verbinde</div>' : ''}
      ${N.err ? `<div class="status bad" style="margin-top:14px">${esc(N.err)}</div>` : ''}
      <div class="foot">Kein Account nötig. Am besten alle im selben WLAN, mobile Daten gehen aber auch.<br>Handy-Display an lassen, sonst fliegst du kurz raus (kommst aber automatisch zurück).</div>`;
  }
  function bindSetup() {
    const nameOk = () => { const v = root.querySelector('#myName').value.trim(); if (!v) { toast('Gib zuerst deinen Namen ein'); root.querySelector('#myName').focus(); return false } me.name = v.slice(0, 16); saveMe(); return true };
    root.querySelector('#myName').oninput = e => { me.name = e.target.value.trim().slice(0, 16); saveMe() };
    root.querySelector('#emo').onclick = e => { const b = e.target.closest('button'); if (!b) return; me.em = b.dataset.e; saveMe(); root.querySelectorAll('#emo button').forEach(x => x.classList.toggle('on', x === b)) };
    root.querySelector('#colp').onclick = e => { const b = e.target.closest('button'); if (!b) return; me.col = b.dataset.c; saveMe(); root.querySelectorAll('#colp button').forEach(x => x.style.borderColor = x === b ? '#fff' : 'transparent') };
    root.querySelector('#joinF').onsubmit = async e => { e.preventDefault(); if (!nameOk()) return; const c = root.querySelector('#code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) return toast('Code hat 4 Buchstaben'); if (N.status === 'connecting') return; await connectRoom(c, false) };
    root.querySelector('#create').onclick = async () => {
      if (!nameOk() || N.status === 'connecting') return; const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; const code = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
      if (await connectRoom(code, true)) { pubState({ host: me.id, phase: 'lobby', round: 0, created: Date.now(), sips: {}, pts: {}, tp: { A: 0, B: 0 } }); toast('Raum ' + code + ' erstellt 🎉') }
    };
  }
  async function share() {
    const url = location.origin + location.pathname + '#raum-' + N.code;
    const text = `Komm zum Schützenfest 🎯🍻 Code: ${N.code}`;
    try { if (navigator.share) { await navigator.share({ title: 'Schützenfest', text, url }); return } } catch (e) { return }
    try { await navigator.clipboard.writeText(text + ' ' + url); toast('Link kopiert – ab in die Gruppe!') } catch (e) { toast('Code: ' + N.code) }
  }

  VIEWS.year = () => {
    const el = document.getElementById('v-year'); const hist = store.get('hist', []) || [], lg = store.get('league', {}) || {};
    const rows = Object.entries(lg).map(([k, e]) => ({ k, s: e.s, n: e.n, d: e.d })).sort((a, b) => b.s - a.s);
    const titles = []; if (rows[0] && rows[0].s > 0) titles.push(['🍺 Stammtrinker', rows[0].k]);
    const low = rows.filter(r => r.k !== (rows[0] || {}).k).sort((a, b) => a.s / Math.max(1, a.n) - b.s / Math.max(1, b.n))[0]; if (low) titles.push(['😇 Engel', low.k]);
    const dr = rows.slice().sort((a, b) => b.d - a.d)[0]; if (dr && dr.d > 0) titles.push(['🚗 Dauer-Fahrer', dr.k]);
    const gu = rows.slice().sort((a, b) => b.n - a.n)[0]; if (gu && gu.n > 0) titles.push(['🛋️ Dauergast', gu.k]);
    const tot = hist.reduce((a, h) => a + (h.s || 0), 0);
    el.innerHTML = `<button class="back" data-go="home">← Start</button><div class="secttl"><h2>📊 Eure Abende</h2></div>
      <div class="bigcard"><div class="k">Auf diesem Handy gespeichert</div><div class="t">${hist.length} Abende · ${tot} Schlucke</div></div>
      ${titles.length ? `<section class="box"><div class="secttl"><h2 style="font-size:16px">Titel</h2></div><div class="list">${titles.map(([t, n]) => `<div><span>${t}</span><b>${esc(n)}</b></div>`).join('')}</div></section>` : '<div class="hint">Noch keine Abende. Spielt eine Runde online und beendet den Abend (Endstand).</div>'}
      ${rows.length ? `<section class="box"><div class="secttl"><h2 style="font-size:16px">Rangliste (alle Abende)</h2></div><div class="lb">${rows.map((r, i) => `<div><span>${['🥇', '🥈', '🥉'][i] || ''}</span>${esc(r.k)} <small>(${r.n}×)</small><b>${r.s}</b></div>`).join('')}</div></section>` : ''}
      ${hist.length ? `<section class="box"><div class="secttl"><h2 style="font-size:16px">Abende</h2></div><div class="list">${hist.slice().reverse().map(h => `<div><span>${new Date(h.t).toLocaleDateString('de-AT')}</span><b>${h.g} Spiele · ${h.s} 🥃${h.w ? ' · ' + esc(h.w) : ''}</b></div>`).join('')}</div></section>` : ''}
      <button class="btn big lime" id="yimg">📸 Als Bild teilen</button><div class="hint" style="margin-top:10px">Daten bleiben nur auf diesem Handy.</div>`;
    const yi = el.querySelector('#yimg'); if (yi) yi.onclick = () => {
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 1080, 1350); g.addColorStop(0, '#12081f'); g.addColorStop(1, '#2a0a3a'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
      x.fillStyle = '#3df2ff'; x.font = '800 70px sans-serif'; x.fillText('SCHÜTZENFEST', 70, 130); x.fillStyle = '#fff'; x.font = '600 40px sans-serif'; x.fillText(hist.length + ' Abende · ' + tot + ' Schlucke', 70, 200);
      let y = 320; titles.forEach(([t, n]) => { x.fillStyle = '#ff3df2'; x.font = '700 48px sans-serif'; x.fillText(t, 70, y); x.fillStyle = '#fff'; x.font = '600 48px sans-serif'; x.textAlign = 'right'; x.fillText(n.slice(0, 16), 1010, y); x.textAlign = 'left'; y += 90 });
      y += 40; rows.slice(0, 6).forEach((r, i) => { x.fillStyle = '#fff'; x.font = '500 40px sans-serif'; x.fillText((i + 1) + '. ' + r.k.slice(0, 18), 70, y); x.textAlign = 'right'; x.fillText(r.s + ' 🥃', 1010, y); x.textAlign = 'left'; y += 70 });
      x.fillStyle = '#8a7fa0'; x.font = '500 32px sans-serif'; x.fillText('schuetzl.github.io/prost', 70, 1290);
      c.toBlob(async b => { const f = new File([b], 'schuetzenfest.png', { type: 'image/png' }); try { if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f] }) } catch (e) { return } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'schuetzenfest.png'; a.click() });
    };
  };
  VIEWS.tv = code => {
    if (N.status === 'in' && N.code !== code) leave();
    N.tv = true; N.tvSig = ''; render();
    if (N.status === 'idle') connectRoom(code, false);
  };
  VIEWS.online = (code) => {
    if (N.tv) { leave(); N.tv = false }
    if (N.status === 'in') { if (code && code !== N.code) { leave() } else { N.key = ''; render(); return } }
    render();
    if (code && me.name && N.status === 'idle') connectRoom(code, false);
  };
  window.onSettings = () => { };
})();
