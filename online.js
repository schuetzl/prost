/* ---------- ONLINE: Räume über MQTT (Echtzeit, ohne eigenen Server) ---------- */
(() => {
  const BROKERS = window.PROST_BROKERS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081'];
  const NS = 'prost-ls27/v1/';
  const EMO = ['🍺', '🍷', '🥃', '🍾', '🍹', '😈', '🤠', '👑', '🦄', '🐸', '🐷', '🦊', '🐻', '🔥', '💀', '🤡', '👽', '🦖', '🐙', '🍕'];
  const TEAM = { A: { n: 'Raketen', e: '🚀' }, B: { n: 'Böller', e: '🧨' } };
  const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < n; i++)s += a[Math.floor(Math.random() * a.length)]; return s };
  const me = Object.assign({ id: rid(10), name: '', em: rnd(EMO), team: Math.random() < .5 ? 'A' : 'B' }, store.get('me', {}));
  const saveMe = () => store.set('me', { id: me.id, name: me.name, em: me.em, team: me.team });
  saveMe();

  const N = { cli: null, code: null, base: '', st: null, P: {}, conn: false, myIn: null, key: '', roundSeen: {}, hostGone: 0, status: 'idle', err: '' };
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
    pubMe();
    if (location.hash !== '#raum-' + code) history.replaceState(null, '', '#raum-' + code);
    onChange();
  }
  function handle(tp, m, quiet) {
    const s = m.toString();
    if (tp === N.base + 'state') { if (!s) { N.st = null } else { try { const o = JSON.parse(s); if (!N.st || !o.v || o.v >= (N.st.v || 0) || o.host !== N.st.host) N.st = o } catch (e) { } } }
    else if (tp.startsWith(N.base + 'p/')) { const id = tp.slice((N.base + 'p/').length); if (!s) delete N.P[id]; else { try { const o = JSON.parse(s); if (o && o.id === id) N.P[id] = o } catch (e) { } } }
    else if (tp === N.base + 'ev') { try { onEv(JSON.parse(s)) } catch (e) { } return }
    if (!quiet) onChange();
  }
  function pubMe() { if (!N.cli) return; N.cli.publish(N.base + 'p/' + me.id, JSON.stringify({ id: me.id, name: me.name.slice(0, 16), em: me.em, team: me.team, in: N.myIn, ts: Date.now() }), { retain: true, qos: 1 }) }
  function pubState(st) { if (!N.cli) return; st.v = (N.st && N.st.v || 0) + 1; N.st = st; N.cli.publish(N.base + 'state', JSON.stringify(st), { retain: true, qos: 1 }); onChange() }
  function emit(o) { N.cli && N.cli.publish(N.base + 'ev', JSON.stringify(o), { qos: 0 }) }
  function setInput(v) { if (!N.st) return; N.myIn = { r: N.st.round, v, t: Date.now() }; N.P[me.id] = Object.assign({}, N.P[me.id] || {}, { id: me.id, name: me.name, em: me.em, team: me.team, in: N.myIn }); pubMe(); live() }
  function leave() {
    if (N.cli) {
      const others = players().filter(p => p.id !== me.id);
      if (isHost()) { if (others.length) { const st = clone(N.st); st.host = others[0].id; pubState(st) } else N.cli.publish(N.base + 'state', '', { retain: true, qos: 1 }) }
      N.cli.publish(N.base + 'p/' + me.id, '', { retain: true, qos: 1 });
      const c = N.cli; setTimeout(() => { try { c.end(true) } catch (e) { } }, 400);
    }
    Object.assign(N, { cli: null, code: null, st: null, P: {}, myIn: null, key: '', status: 'idle' });
  }
  addEventListener('pagehide', () => { if (N.cli) N.cli.publish(N.base + 'p/' + me.id, '', { retain: true, qos: 0 }) });
  addEventListener('pageshow', () => { if (N.cli) pubMe() });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && N.cli) pubMe() });

  /* ---------- State-Helfer ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const isHost = () => !!(N.st && N.st.host === me.id);
  function players() { const P = Object.assign({}, N.P); if (N.code && me.name) P[me.id] = Object.assign({}, P[me.id] || {}, { id: me.id, name: me.name, em: me.em, team: me.team, in: N.myIn }); return Object.values(P).filter(p => p && p.name).sort((a, b) => a.name.localeCompare(b.name)) }
  const pById = id => players().find(p => p.id === id);
  const nm = id => { const p = pById(id); return p ? p.em + ' ' + esc(p.name) : '👻 Weg' };
  function inputs(st = N.st) { const o = {}; players().forEach(p => { if (p.in && p.in.r === st.round) o[p.id] = p.in.v }); return o }
  const obf = (n, r) => btoa(String(n * 7 + 13 + r));
  const deob = (s, r) => (Number(atob(s)) - 13 - r) / 7;
  function pick(st, key, arr) {
    st.used = st.used || {}; let u = st.used[key] || []; if (u.length >= arr.length) u = [];
    let i; do { i = Math.floor(Math.random() * arr.length) } while (u.includes(i) && u.length < arr.length);
    u.push(i); st.used[key] = u.slice(-80); return arr[i];
  }
  function fillWith(t, names, f) {
    return esc(t).replace(/\{p\}/g, '<b>' + esc(names[0] || '?') + '</b>').replace(/\{p2\}/g, '<b>' + esc(names[1] || names[0] || '?') + '</b>').replace(/\{p3\}/g, '<b>' + esc(names[2] || names[0] || '?') + '</b>').replace(/\{(\d)\}/g, (m, n) => '<b>' + sipsTxt(+n, f) + '</b>');
  }
  const someNames = () => shuffle(players().map(p => p.name)).slice(0, 3);

  /* ---------- Online-Spiele ---------- */
  const OG = {
    who: {
      em: '👉', name: 'Wer würde eher', desc: 'Alle stimmen geheim ab – jede Stimme ist ein Schluck.', tag: 'Abstimmung', c: '#5b7cff',
      make: st => ({ t: pick(st, 'who', deck(D.who, D.who18, st.cfg.spicy)) }),
      q: (st, my) => `<div class="bigcard pop ${D.who18.includes(st.q.t) ? 'spicy' : ''}"><div class="k">Abstimmung · geheim</div><div class="t">${esc(st.q.t)}</div></div>
        <div class="vote">${players().map(p => `<button data-v="${p.id}" class="${my === p.id ? 'on' : ''}"><span style="font-size:22px">${p.em}</span>${esc(p.name)}${p.id === me.id ? ' (du)' : ''}</button>`).join('')}</div>`,
      resolve: (st, inp) => { const c = {}; Object.values(inp).forEach(v => { if (pById(v)) c[v] = (c[v] || 0) + 1 }); return { c, drink: Object.entries(c).map(([id, n]) => [id, n, n + ' Stimme' + (n > 1 ? 'n' : '')]) } },
      res: (st, r) => bars(Object.entries(r.c).sort((a, b) => b[1] - a[1]).map(([id, n]) => [nm(id), n]))
    },
    never: {
      em: '🙊', name: 'Ich hab noch nie', desc: 'Geheim antworten – dann sieht jeder, wer’s schon gemacht hat.', tag: 'Enthüllung', c: '#c8ff3d',
      make: st => ({ t: pick(st, 'never', deck(D.never, D.never18, st.cfg.spicy)) }),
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
      em: '🧠', name: 'Quiz-Duell', desc: 'Team gegen Team. Falsch = trinken, schnellste richtige Antwort verteilt.', tag: 'Teams · 20 s', c: '#2ff3e0', dur: 20000, team: true,
      make: (st) => { const x = pick(st, 'quiz', D.quiz); const o = shuffle(x.slice(1)); return { t: x[0], o, z: obf(o.indexOf(x[1]), st.round) } },
      q: (st, my) => `<div class="bigcard pop" style="min-height:150px"><div class="k">Frage ${st.qn || ''}</div><div class="t">${esc(st.q.t)}</div></div>${timerBar()}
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
      em: '🎯', name: 'Schätz-Duell', desc: 'Zahl schätzen. Am nächsten verteilt, am weitesten weg trinkt.', tag: 'Teams · 30 s', c: '#ff2e7e', dur: 30000, team: true,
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
      em: '⚡', name: 'Reaktions-Duell', desc: 'Warten bis grün – dann tippen! Zu früh oder Langsamster trinkt.', tag: 'Teams · Speed', c: '#c8ff3d', dur: 16000, team: true,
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
      resolve: (st) => ({ loser: st.q.h, drink: [[st.q.h, 3, 'BOOM 💥']] }),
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
    cards: {
      em: '🔥', name: 'Party-Mix', desc: 'Gemeinsame Karten mit euren Namen auf allen Handys.', tag: 'Locker', c: '#ffc83d', noReady: true, noRes: true,
      make: st => ({ t: pick(st, 'mix', deck(D.mix.concat(D.nye), D.mix18, st.cfg.spicy)), names: someNames() }),
      q: st => `<div class="bigcard pop ${D.mix18.includes(st.q.t) ? 'spicy' : ''}"><div class="k">Karte ${st.qn || ''}</div><div class="t">${fillWith(st.q.t, st.q.names, st.cfg.f)}</div></div>`,
      resolve: () => ({ drink: [] })
    }
  };
  const ORDER = ['who', 'never', 'wyr', 'quiz', 'guess', 'react', 'tap', 'bomb', 'spot', 'cards'];

  function bars(rows) { const mx = Math.max(1, ...rows.map(r => r[1])); return `<div class="res">${rows.map(([l, n]) => `<div class="r"><div class="fill" style="transform:scaleX(${n / mx})"></div><span>${l}</span><span class="n">${n}</span></div>`).join('') || '<div class="cnt">Keine Stimmen</div>'}</div>` }
  function teamWin(w) { return w ? `<div class="teamscore"><div class="t${w}">${TEAM[w].e} Team ${TEAM[w].n} holt den Punkt!</div></div>` : '' }
  const fmtN = n => Number(n).toLocaleString('de-AT', { maximumFractionDigits: 2 });
  function timerBar() { return `<div class="timer"><i id="tbar"></i></div>` }

  /* ---------- Host ---------- */
  function startGame(gid) {
    const st = clone(N.st); st.phase = 'game'; st.game = gid; st.cfg = { f: S0.factor, spicy: S0.spicy }; st.qn = 0; st.tp = st.tp || { A: 0, B: 0 }; st.pts = st.pts || {}; st.sips = st.sips || {};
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
    (r.pts || []).forEach(id => st.pts[id] = (st.pts[id] || 0) + 1);
    if (r.win) st.tp[r.win] = (st.tp[r.win] || 0) + 1;
    st.res = r; st.stage = 'res'; pubState(st);
  }
  function hostTick() {
    if (!isHost() || !N.st || N.st.phase !== 'game' || N.st.stage !== 'q') return;
    const st = N.st, g = OG[st.game]; if (!g) return; const inp = inputs(st);
    if (g.host) { const h = g.host(st, inp); if (h === 'resolve') return resolveRound(); if (h) return pubState(h) }
    if (g.noReady && !g.ready) { }
    else { const ps = players(); const ready = g.ready ? g.ready(st, inp) : ps.length > 0 && ps.every(p => inp[p.id] !== undefined); if (ready) return resolveRound() }
    if (st.dur && Date.now() > st.t0 + st.dur + 1500) resolveRound();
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
  }, 400);

  /* ---------- Events (Prost-Emojis, Teams) ---------- */
  function onEv(o) {
    if (!o) return;
    if (o.k === 'emo' && typeof o.e === 'string' && o.e.length < 9) floatEmo(o.e);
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
    hostTick();
    if (location.hash.startsWith('#raum-') || location.hash === '#online') render();
  }
  function stKey() { const s = N.st; if (!s) return 'none' + N.status; const q = s.q || {}; return [N.status, s.phase, s.game, s.round, s.stage, q.h, q.n, q.k, s.host === me.id].join('|') }
  function render() {
    if (N.status !== 'in') { root.innerHTML = setupView(); bindSetup(); N.key = ''; return }
    if (!N.st) { root.innerHTML = `<button class="back" id="lv">← Raum verlassen</button><section class="box"><h2>Raum ${esc(N.code)} wurde geschlossen</h2><p class="hint">Der Host hat den Raum beendet.</p></section>`; root.querySelector('#lv').onclick = () => { leave(); go('online'); render() }; return }
    const k = stKey(); if (k !== N.key) fullRender(); else live();
  }
  function fullRender(force) {
    const old = root.querySelector('#og'); if (old && old._clean) old._clean();
    N.key = stKey(); const st = N.st;
    root.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><button class="back" id="lv" style="margin:0">← Verlassen</button>
      <div class="row" style="gap:6px"><span class="pill"><span class="conn" id="cdot"></span> Raum <b style="color:var(--lime);font-family:Unbounded">${esc(N.code)}</b></span><button class="pill" id="share">🔗</button></div></div>
      <div id="og"></div><div id="olive" style="margin-top:14px"></div>
      <div class="row" style="justify-content:center;margin-top:14px;gap:8px">${['🍻', '🔥', '😂', '💀', '🥴', '❤️'].map(e => `<button class="pill" data-emo="${e}" style="font-size:20px">${e}</button>`).join('')}</div>`;
    root.querySelector('#lv').onclick = () => { leave(); location.hash = 'online' };
    root.querySelector('#share').onclick = share;
    root.querySelectorAll('[data-emo]').forEach(b => b.onclick = () => { emit({ k: 'emo', e: b.dataset.emo }); buzz(10) });
    const og = root.querySelector('#og');
    if (st.phase !== 'game') lobbyView(og); else gameView(og);
    live();
  }
  function live() {
    const d = document.getElementById('cdot'); if (d) d.classList.toggle('on', N.conn);
    const ol = document.getElementById('olive'); if (!ol || !N.st) return; const st = N.st;
    if (st.phase === 'game' && st.stage === 'q') {
      const g = OG[st.game]; if (g && !g.noReady) { const inp = inputs(st); const ps = players(); ol.innerHTML = `<section class="box" style="padding:12px 14px"><div class="row" style="gap:6px">${ps.map(p => `<span class="pill ${inp[p.id] !== undefined ? 'on' : ''}">${p.em} ${esc(p.name)} ${inp[p.id] !== undefined ? '✓' : '…'}</span>`).join('')}</div></section>`; }
      else ol.innerHTML = '';
    } else if (st.phase === 'game') ol.innerHTML = leaderboard(st);
    else ol.innerHTML = '';
    if (st.phase !== 'game') { const t = document.getElementById('teams'); if (t) t.innerHTML = teamsHTML() }
    hostBar();
  }
  function hostBar() {
    const hb = document.getElementById('hostbar'); if (!hb || !N.st) return; const st = N.st;
    if (!isHost()) { hb.innerHTML = st.phase === 'game' ? `<div class="waiting">👑 ${nm(st.host)} steuert das Spiel</div>` : ''; return }
    const g = OG[st.game];
    if (st.stage === 'q') hb.innerHTML = g.noRes ? `<button class="btn big lime" id="hNext">Nächste Karte →</button><button class="btn alt" id="hEnd">🏠 Lobby</button>` : `<button class="btn alt" id="hRes">Auflösen</button><button class="btn alt" id="hEnd">🏠 Lobby</button>`;
    else hb.innerHTML = `<button class="btn big lime" id="hNext">Nächste Runde →</button><button class="btn alt" id="hEnd">🏠 Lobby</button>`;
    const n = hb.querySelector('#hNext'); if (n) n.onclick = () => nextRound();
    const r = hb.querySelector('#hRes'); if (r) r.onclick = resolveRound;
    hb.querySelector('#hEnd').onclick = () => { const s = clone(N.st); s.phase = 'lobby'; s.game = null; s.stage = null; pubState(s) };
  }
  function leaderboard(st) {
    const ps = players(); const rows = ps.map(p => [p, st.sips && st.sips[p.id] || 0, st.pts && st.pts[p.id] || 0]).sort((a, b) => b[1] - a[1]);
    const g = OG[st.game];
    return `<section class="box"><div class="secttl"><h2 style="font-size:16px">🥃 Schluck-Konto</h2>${g && g.team ? `<div class="row" style="gap:6px"><span class="pill" style="color:var(--A)">${TEAM.A.e} ${st.tp && st.tp.A || 0}</span><span class="pill" style="color:var(--B)">${TEAM.B.e} ${st.tp && st.tp.B || 0}</span></div>` : ''}</div>
      <div class="lb">${rows.map(([p, s, pt], i) => `<div><span>${i === 0 && s ? '🏆' : ''}${p.em}</span>${esc(p.name)}${p.id === me.id ? ' <span class="me" style="color:var(--lime);font-size:11px">DU</span>' : ''}${pt ? `<span class="cnt">⭐${pt}</span>` : ''}<b>${s}</b></div>`).join('')}</div></section>`;
  }
  function teamsHTML() {
    const ps = players();
    return ['A', 'B'].map(t => `<div class="team ${t}"><h3><span>${TEAM[t].e} ${TEAM[t].n}</span><span>${ps.filter(p => p.team === t).length}</span></h3>${ps.filter(p => p.team === t).map(p => `<div class="pp"><span class="av">${p.em}</span>${esc(p.name)}${p.id === me.id ? '<span class="me">du</span>' : ''}${N.st && p.id === N.st.host ? ' 👑' : ''}</div>`).join('') || '<div class="cnt">leer</div>'}</div>`).join('');
  }
  function lobbyView(og) {
    const host = isHost();
    og.innerHTML = `<section class="box"><div class="codebox"><div class="cnt">Raum-Code</div><div class="c">${esc(N.code)}</div><button class="btn alt" id="share2">🔗 Link schicken</button></div></section>
      <section class="box"><div class="secttl"><h2>Teams</h2><button class="btn alt" id="sw">${TEAM[me.team === 'A' ? 'B' : 'A'].e} Team wechseln</button></div><div class="ppl" id="teams">${teamsHTML()}</div>
      ${host ? '<button class="btn alt" id="mixT" style="margin-top:10px;width:100%">🔀 Teams fair mischen</button>' : ''}</section>
      <section class="box"><div class="secttl"><h2>${host ? 'Spiel wählen' : 'Spiele'}</h2>${host ? '<span class="pill">👑 du bist Host</span>' : ''}</div>
      ${host ? '' : `<div class="hint" style="margin:-4px 0 10px">👑 ${nm(N.st.host)} wählt das Spiel.</div>`}
      <div class="grid">${ORDER.map(id => { const g = OG[id]; return `<button class="game" style="--c:${g.c}" data-g="${id}" ${host ? '' : 'disabled'}><div class="em">${g.em}</div><h3>${g.name}</h3><p>${g.desc}</p><div class="tag">${g.tag}</div></button>` }).join('')}</div>
      ${host ? `<div class="hint">Einstellungen oben (🌶️ 18+ / 🥃 Faktor) gelten für den Raum, wenn du ein Spiel startest.</div>` : ''}</section>
      ${N.st.sips && Object.keys(N.st.sips).length ? leaderboard(N.st) : ''}`;
    og.querySelector('#share2').onclick = share;
    og.querySelector('#sw').onclick = () => { me.team = me.team === 'A' ? 'B' : 'A'; saveMe(); pubMe(); onChange(); live() };
    const mt = og.querySelector('#mixT'); if (mt) mt.onclick = () => { const ps = shuffle(players()); const map = {}; ps.forEach((p, i) => map[p.id] = i % 2 ? 'B' : 'A'); emit({ k: 'teams', map }); toast('Teams gemischt 🔀') };
    if (host) og.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { if (players().length < 2) toast('Tipp: Mit mehr Leuten macht’s mehr Spaß!'); startGame(b.dataset.g) });
  }
  function gameView(og) {
    const st = N.st, g = OG[st.game]; if (!g) { og.innerHTML = '<div class="cnt">Unbekanntes Spiel</div>'; return }
    const my = N.myIn && N.myIn.r === st.round ? N.myIn.v : undefined;
    const head = `<div class="ghead"><div class="em">${g.em}</div><div><h2>${g.name}</h2><p>Runde ${st.qn || 1}${g.team ? ` · ${TEAM[me.team].e} du bist Team ${TEAM[me.team].n}` : ''}</p></div></div>`;
    let body = '';
    if (st.stage === 'q') body = g.q(st, my && typeof my === 'object' && 'pass' in my ? undefined : my);
    else {
      const r = st.res || {};
      const mine = (r.drink || []).filter(d => d[0] === me.id).reduce((s, d) => s + sipN(d[1], st.cfg.f), 0);
      const give = (r.give || []).filter(d => d[0] === me.id).reduce((s, d) => s + sipN(d[1], st.cfg.f), 0);
      body = `<div class="pop">${g.res ? g.res(st, r) : ''}</div>
        ${mine ? `<div class="drink">🍺 Du trinkst ${mine} ${mine === 1 ? 'Schluck' : 'Schlucke'}<small>${esc((r.drink.find(d => d[0] === me.id) || [])[2] || '')}</small></div>` : give ? '' : `<div class="drink" style="background:linear-gradient(135deg,#1f6b3a,#2a8f55)">😎 Du bist safe</div>`}
        ${give ? `<div class="drink" style="background:linear-gradient(135deg,var(--blue),var(--cyan));color:#061">🎁 Du verteilst ${give} Schlucke</div>` : ''}
        ${(r.drink || []).length ? `<div class="list">${r.drink.map(([id, n, why]) => `<div><span>${nm(id)}</span><span class="cnt" style="margin-left:auto">${esc(why || '')}</span><b>${sipN(n, st.cfg.f)}</b></div>`).join('')}</div>` : ''}`;
    }
    og.innerHTML = head + `<div class="stage" id="gst">${body}</div><div class="hostbar" id="hostbar" style="margin-top:12px"></div>`;
    const gs = og.querySelector('#gst');
    gs.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
      let v = b.dataset.v; if (v === 'true') v = true; else if (v === 'false') v = false; else if (/^\d+$/.test(v) && st.game === 'quiz') v = +v;
      if (g.val) v = g.val(st, v); setInput(v); buzz(15); beep(900, .04);
      gs.querySelectorAll('[data-v]').forEach(x => x.classList.toggle('on', x === b));
      if (st.game === 'quiz' || st.game === 'bomb') gs.querySelectorAll('[data-v]').forEach(x => x.disabled = true);
      if (st.game === 'never' || st.game === 'wyr' || st.game === 'spot') gs.querySelectorAll('[data-v]').forEach(x => { x.classList.toggle('lime', x === b); x.classList.toggle('alt', x !== b && st.game !== 'wyr') });
    });
    if (st.stage === 'q' && g.bind) g.bind(gs, st, my);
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
        <div class="emopick" id="emo">${EMO.map(e => `<button class="${e === me.em ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div></section>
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
    root.querySelector('#joinF').onsubmit = async e => { e.preventDefault(); if (!nameOk()) return; const c = root.querySelector('#code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) return toast('Code hat 4 Buchstaben'); if (N.status === 'connecting') return; await connectRoom(c, false) };
    root.querySelector('#create').onclick = async () => {
      if (!nameOk() || N.status === 'connecting') return; const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; const code = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
      if (await connectRoom(code, true)) { pubState({ host: me.id, phase: 'lobby', round: 0, created: Date.now(), sips: {}, pts: {}, tp: { A: 0, B: 0 } }); toast('Raum ' + code + ' erstellt 🎉') }
    };
  }
  async function share() {
    const url = location.origin + location.pathname + '#raum-' + N.code;
    const text = `Komm in meinen PROST!-Raum 🍻 Code: ${N.code}`;
    try { if (navigator.share) { await navigator.share({ title: 'PROST!', text, url }); return } } catch (e) { return }
    try { await navigator.clipboard.writeText(text + ' ' + url); toast('Link kopiert – ab in die Gruppe!') } catch (e) { toast('Code: ' + N.code) }
  }

  VIEWS.online = (code) => {
    if (N.status === 'in') { if (code && code !== N.code) { leave() } else { N.key = ''; render(); return } }
    render();
    if (code && me.name && N.status === 'idle') connectRoom(code, false);
  };
  window.onSettings = () => { };
})();
