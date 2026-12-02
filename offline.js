/* ---------- Ein-Handy-Spiele ---------- */
const SUITS = [{ s: '♥', r: 1 }, { s: '♦', r: 1 }, { s: '♣', r: 0 }, { s: '♠', r: 0 }];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K', 'A'];
function newDeck() { const d = []; SUITS.forEach(su => RANKS.forEach((r, i) => d.push({ r, v: i + 2, s: su.s, red: !!su.r }))); return shuffle(d) }
function cardHTML(c) { if (!c) return `<div class="pcard back"></div>`; return `<div class="pcard ${c.red ? 'red' : ''}"><div class="tl">${c.r}${c.s}</div><div class="c">${c.s}</div><div class="br">${c.r}${c.s}</div></div>` }
const stage = $('#stage');
function popEl(el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop') }
window.stopOffline = () => { if (stage._cleanup) { stage._cleanup(); stage._cleanup = null } };

function deckGame(s, getCards, { kicker = '', sub = '', spicyFn } = {}) {
  let cards = getCards(), d = shuffle(cards), i = -1;
  s.innerHTML = `<div class="bigcard" id="bc"><div class="k">${kicker}</div><div class="t">Tippen zum Starten 👆</div><div class="s">${sub}</div></div>
  <button class="btn big" id="nx">Nächste Karte →</button><div class="cnt" id="ct"></div>`;
  const next = () => {
    i++; if (i >= d.length) { cards = getCards(); d = shuffle(cards); i = 0; toast('Neu gemischt') }
    const bc = $('#bc'); popEl(bc); buzz(15);
    const txt = d[i]; const sp = spicyFn && spicyFn(txt);
    bc.classList.toggle('spicy', !!sp);
    bc.innerHTML = `<div class="k">${sp ? '🌶️ ' : ''}${kicker}</div><div class="t">${fillT(txt)}</div><div class="s">${sub}</div>`;
    $('#ct').textContent = `Karte ${i + 1} / ${d.length}`;
  };
  $('#nx').onclick = next; $('#bc').onclick = next;
}
const isIn = arr => t => arr.includes(t);

const OFF = [
  { id: 'heads', em: '🤔', name: 'Stirnraten', cat: 'Bluffen', c: '#ffc83d', desc: 'Handy an die Stirn – die anderen erklären, du rätst.', tag: 'Neu · 60 s',
    rules: `<ul><li>Einer hält das Handy mit dem Display nach außen an die Stirn.</li><li>Die anderen erklären den Begriff, ohne ihn zu sagen.</li><li>Ein Zuschauer tippt auf ✅ oder ⏭️.</li><li>Nach 60 Sekunden: Pro ✅ darf der Rater 1 Schluck verteilen. Unter 3 richtig: ${sipsTxt(2)} trinken.</li></ul>`,
    play: s => {
      let iv, t, ok, d, i; const words = () => shuffle([...D.draw, ...D.imp.map(x => x[1])]);
      const start = () => { clearInterval(iv); t = 60; ok = 0; d = words(); i = 0; draw(); iv = setInterval(() => { t--; const e = $('#hT'); if (e) e.textContent = t; if (t <= 5 && t > 0) beep(1200, .05); if (t <= 0) { clearInterval(iv); end() } }, 1000) };
      const draw = () => { s.innerHTML = `<div class="bigcard pop"><div class="k">⏱️ <span id="hT">${t}</span> s · ✅ ${ok}</div><div class="t" style="font-size:clamp(34px,10vw,56px)">${esc(d[i])}</div></div><div class="choice"><button class="btn big lime" id="hy">✅ Richtig</button><button class="btn big alt" id="hn">⏭️ Weiter</button></div>`; $('#hy').onclick = () => { ok++; i++; beep(1000, .08); draw() }; $('#hn').onclick = () => { i++; draw() } };
      const end = () => { boom(); s.innerHTML = `<div class="bigcard pop"><div class="k">Zeit!</div><div class="t">${ok} richtig</div><div class="s">${ok >= 3 ? `Rater verteilt ${sipsTxt(ok)} 🎁` : `Rater trinkt ${sipsTxt(2)} 🍺`}</div></div><button class="btn big lime" id="ag">Nochmal</button>`; $('#ag').onclick = start };
      s.innerHTML = `<div class="bigcard"><div class="k">Stirnraten</div><div class="t">Handy an die Stirn, dann Start</div></div><button class="btn big lime" id="st">Start</button>`; $('#st').onclick = start; s._cleanup = () => clearInterval(iv);
    } },
  { id: 'abc', em: '🔤', name: 'Stadt-Land-Fluss', cat: 'Bluffen', c: '#2ff3e0', desc: 'Buchstabe + 3 Kategorien – wer zuletzt fertig ist, trinkt.', tag: 'Neu · reihum',
    rules: `<ul><li>Ein Buchstabe und 3 Kategorien erscheinen.</li><li>Jeder schreibt (Zettel oder im Kopf) zu jeder Kategorie ein Wort.</li><li>Wer fertig ist, ruft „Stopp!“ – die anderen haben noch 5 Sekunden.</li><li>Doppelte Wörter: ${sipsTxt(1)}. Wer zu wenig hat: ${sipsTxt(2)}.</li></ul>`,
    play: s => { const go = () => { const l = rnd('ABDEFGHKLMNPRSTW'.split('')), c = shuffle(D.cats).slice(0, 3); s.innerHTML = `<div class="bigcard pop"><div class="k">Buchstabe</div><div class="t" style="font-size:90px;color:var(--lime)">${l}</div><div class="s">${c.map(esc).join(' · ')}</div></div><button class="btn big" id="ng">Neuer Buchstabe</button>`; buzz(15); $('#ng').onclick = go }; go() } },
  { id: 'flunky', em: '🏐', name: 'Flunkyball', cat: 'Tisch', c: '#ff4d4d', desc: 'Der Klassiker mit Flasche und Ball.', tag: 'Draußen · Team',
    rules: `<ol><li>Zwei Teams stehen sich gegenüber, in der Mitte steht eine Flasche (Wasser reicht).</li><li>Jeder hat ein Bier. Team A wirft einen Ball auf die Flasche.</li><li>Trifft sie, darf Team A trinken, bis die Flasche wieder steht (Team B holt sie).</li><li>Wer als Erster alles ausgetrunken hat, gewinnt. Wasser oder Alkoholfreies geht genauso.</li></ol>`,
    play: s => { s.innerHTML = `<div class="bigcard pop"><div class="k">Wer fängt an?</div><div class="t" id="fl">?</div></div><button class="btn big lime" id="fg">🎲 Los</button>`; $('#fg').onclick = () => { $('#fl').textContent = rnd(['Team A 🚀', 'Team B 🧨']); buzz(20); beep(900, .1) } } },
  { id: 'imp', em: '🕵️', name: 'Imposter', cat: 'Bluffen', c: '#ff4d4d', desc: 'Handy herumreichen – einer kennt das Wort nicht.', tag: 'Neu · ab 3',
    rules: `<ol><li>Handy reihum weitergeben, jeder schaut geheim auf sein Wort.</li><li>Einer ist der Imposter und kennt nur die Kategorie.</li><li>Reihum sagt jeder ein Wort dazu, dann zeigen alle auf 3 auf den Verdächtigen.</li><li>Imposter erwischt: er trinkt ${sipsTxt(3)}. Entkommen: alle anderen trinken ${sipsTxt(2)}.</li></ol>`,
    play: s => {
      const go = () => {
        const ps = shuffle(pl()), x = rnd(D.imp), imp = rnd(ps); let i = 0, open = false;
        const show = () => {
          if (i >= ps.length) { s.innerHTML = `<div class="bigcard pop"><div class="k">Alle haben geschaut</div><div class="t">${esc(rnd(ps))} fängt an!</div><div class="s">Jeder ein Wort, dann auf 3 zeigen 👉</div></div><button class="btn big alt" id="rv">🔍 Auflösen</button><button class="btn big" id="again">Neue Runde</button>`;
            $('#rv').onclick = () => { $('#rv').outerHTML = `<div class="drink">Imposter: ${esc(imp)}<small>Wort: <b>${esc(x[1])}</b></small></div>`; boom() }; $('#again').onclick = go; return }
          s.innerHTML = `<div class="bigcard ${open ? 'spicy' : ''}" id="ic">${open ? (ps[i] === imp ? `<div class="k">${esc(ps[i])}, du bist der</div><div class="t" style="color:var(--red)">IMPOSTER 🤫</div><div class="s">Kategorie: <b>${esc(x[0])}</b></div>` : `<div class="k">${esc(ps[i])} · ${esc(x[0])}</div><div class="t">${esc(x[1])}</div>`) : `<div class="k">Handy an</div><div class="t">${esc(ps[i])}</div><div class="s">Tippen zum Anschauen – keiner schaut mit!</div>`}</div>
            <button class="btn big ${open ? 'lime' : ''}" id="nx">${open ? 'Verstecken & weitergeben →' : '👁️ Anschauen'}</button>`;
          $('#nx').onclick = () => { if (open) i++; open = !open; buzz(15); show() };
        };
        show();
      };
      go();
    } },
  { id: 'mix', em: '🔥', name: 'Party-Mix', cat: 'Karten', c: '#ff2e7e', desc: 'Zufällige Aufgaben mit euren Namen.', tag: 'Immer gut',
    rules: `<p>Handy rumgeben oder in die Mitte. Karte vorlesen, machen, weiter. Regeln & Viren gelten so lange wie angegeben.</p>`,
    play: s => deckGame(s, () => deck(D.mix, D.mix18), { kicker: 'Party-Mix', sub: 'Vorlesen & machen', spicyFn: isIn(D.mix18) }) },
  { id: 'never', em: '🙊', name: 'Ich hab noch nie', cat: 'Karten', c: '#c8ff3d', desc: 'Wer’s schon gemacht hat, trinkt.', tag: 'Klassiker',
    rules: `<ul><li>Karte vorlesen.</li><li>Alle, die das <b>schon mal</b> gemacht haben, trinken 1.</li><li>Wer trinkt, muss auf Nachfrage die Story erzählen.</li></ul>`,
    play: s => deckGame(s, () => deck(D.never, D.never18), { kicker: 'Ich hab noch nie …', sub: 'Schon gemacht? → trinken', spicyFn: isIn(D.never18) }) },
  { id: 'who', em: '👉', name: 'Wer würde eher', cat: 'Karten', c: '#5b7cff', desc: 'Auf 3 zeigen alle gleichzeitig.', tag: 'Klassiker',
    rules: `<ul><li>Frage vorlesen, „3 – 2 – 1“, alle zeigen auf eine Person.</li><li>Pro Finger auf dich: 1 Schluck.</li></ul>`,
    play: s => deckGame(s, () => deck(D.who, D.who18), { kicker: 'Wer würde eher …', sub: '3 – 2 – 1 – zeigen!', spicyFn: isIn(D.who18) }) },
  { id: 'wyr', em: '⚖️', name: 'Würdest du eher', cat: 'Karten', c: '#ffc83d', desc: 'Links oder rechts – Minderheit trinkt.', tag: 'Schnell',
    rules: `<ul><li>Auf 3 zeigen alle nach links (Option 1) oder rechts (Option 2).</li><li>Die Minderheit trinkt 2. Unentschieden: alle 1.</li></ul>`,
    play: s => deckGame(s, () => deck(D.wyr, D.wyr18).map(x => `${x[0]}  ⟷  ${x[1]}`), { kicker: 'Würdest du eher …', sub: '👈 links oder rechts 👉', spicyFn: t => D.wyr18.some(x => t.startsWith(x[0])) }) },
  { id: 'tod', em: '😈', name: 'Wahrheit oder Pflicht', cat: 'Karten', c: '#ff2e7e', desc: 'Kneifen kostet 3 Schlucke.', tag: '18+ möglich',
    rules: `<ul><li>Wer dran ist, wählt Wahrheit oder Pflicht.</li><li>Kneifen = 3 Schlucke.</li></ul>`,
    play: s => {
      s.innerHTML = `<div class="bigcard" id="bc"><div class="k" id="wk"></div><div class="t" id="wt">Wahrheit oder Pflicht?</div></div>
      <div class="choice"><button class="btn big blue" id="bt">🗣️ Wahrheit</button><button class="btn big" id="bd">🔥 Pflicht</button></div>
      <button class="btn alt" id="bn">Nächste Person ↻</button><div class="cnt">Kneifen = ${sipsTxt(3)}</div>`;
      const who = () => { $('#wk').textContent = rnd(pl()) + ' ist dran'; $('#wt').textContent = 'Wahrheit oder Pflicht?'; $('#bc').classList.remove('spicy') }; who();
      const showT = (a, b) => { const arr = deck(a, b); const t = rnd(arr); const bc = $('#bc'); popEl(bc); bc.classList.toggle('spicy', b.includes(t)); $('#wt').innerHTML = fillT(t) };
      $('#bt').onclick = () => showT(D.truth, D.truth18); $('#bd').onclick = () => showT(D.dare, D.dare18); $('#bn').onclick = who;
    } },
  { id: 'kings', em: '👑', name: 'Kings Cup', cat: 'Kartenspiele', c: '#ffc83d', desc: 'Ring of Fire mit virtuellem Stapel.', tag: 'Ab 4 Leuten',
    rules: `<ul><li>Leerer Becher in die Mitte (King’s Cup).</li><li>Reihum Karte ziehen – Regel gilt.</li><li>Wer den <b>4. König</b> zieht, trinkt den Cup aus.</li></ul>`,
    play: s => {
      const R = { A: ['Wasserfall', 'Alle trinken – keiner stoppt vor dem Vordermann.'], '2': ['Du', 'Bestimm jemanden, der trinkt.'], '3': ['Ich', 'Du trinkst.'], '4': ['Boden', 'Alle berühren den Boden – der Letzte trinkt.'], '5': ['Jungs', 'Alle Jungs trinken.'], '6': ['Mädels', 'Alle Mädels trinken.'], '7': ['Himmel', 'Alle zeigen nach oben – der Letzte trinkt.'], '8': ['Partner', 'Trinkpartner wählen: Trinkst du, trinkt er/sie mit.'], '9': ['Reim', 'Wort sagen, reihum reimen. Wer hängt, trinkt.'], '10': ['Kategorie', 'Kategorie wählen, reihum Begriffe.'], B: ['Regel', 'Neue Regel bis Spielende.'], D: ['Fragenmeister', 'Wer deine Fragen beantwortet, trinkt.'], K: ['König', 'Kipp einen Schluck in den King’s Cup.'] };
      let d = newDeck(), kings = 0;
      s.innerHTML = `<div class="cards" id="kc">${cardHTML(null)}</div><div class="bigcard" id="bc" style="min-height:170px"><div class="k">Kings Cup</div><div class="t">Karte ziehen</div></div>
      <button class="btn big gold" id="kd">Karte ziehen</button><button class="btn alt" id="kr">Neues Spiel</button>`;
      $('#kd').onclick = () => {
        if (!d.length) { toast('Stapel leer'); return } const c = d.pop(); $('#kc').innerHTML = cardHTML(c); popEl($('#kc')); buzz(20); let [t, x] = R[c.r];
        if (c.r === 'K') { kings++; if (kings === 4) { t = '4. König! 👑'; x = 'King’s Cup austrinken (oder ' + sipsTxt(5) + '). Spiel vorbei!'; conf(); boom() } else x += ` (${kings}/4)` }
        const bc = $('#bc'); popEl(bc); bc.innerHTML = `<div class="k">${c.r}${c.s} · noch ${d.length}</div><div class="t">${t}</div><div class="s">${x}</div>`;
      };
      $('#kr').onclick = () => { d = newDeck(); kings = 0; $('#kc').innerHTML = cardHTML(null); toast('Neu gemischt') };
    } },
  { id: 'bus', em: '🚌', name: 'Busfahrer', cat: 'Kartenspiele', c: '#ff4d4d', desc: '4 Fragen richtig – sonst trinken & von vorne.', tag: 'Gemein',
    rules: `<ol><li>Rot oder Schwarz?</li><li>Höher oder tiefer?</li><li>Zwischen oder außerhalb?</li><li>Welche Farbe?</li></ol><p>Falsch = so viele Schlucke wie die Frage-Nummer, zurück auf Start.</p>`,
    play: s => {
      let d = newDeck(), hand = [], step = 0, fails = 0; const Q = ['Rot oder Schwarz?', 'Höher oder tiefer?', 'Zwischen oder außerhalb?', 'Welche Farbe?'];
      const render = (msg = '', cls = '') => {
        let b = '';
        if (step === 0) b = `<button class="btn big" data-a="r">🔴 Rot</button><button class="btn big alt" data-a="b">⚫ Schwarz</button>`;
        if (step === 1) b = `<button class="btn big blue" data-a="h">⬆️ Höher</button><button class="btn big blue" data-a="t">⬇️ Tiefer</button>`;
        if (step === 2) b = `<button class="btn big blue" data-a="in">↔️ Zwischen</button><button class="btn big blue" data-a="out">⇔ Außerhalb</button>`;
        if (step === 3) b = SUITS.map(x => `<button class="btn big alt" data-a="${x.s}" style="color:${x.r ? '#ff5a7a' : '#fff'};font-size:28px">${x.s}</button>`).join('');
        s.innerHTML = `<div class="cards">${[0, 1, 2, 3].map(i => cardHTML(hand[i])).join('')}</div><div class="status ${cls}">${msg}</div>
        <h3 style="text-align:center">${step < 4 ? `Frage ${step + 1}: ${Q[step]}` : '🎉 Du bist raus aus dem Bus!'}</h3>
        <div class="choice">${step < 4 ? b : ''}</div>${step >= 4 ? '<button class="btn big lime" id="ag">Nächster Busfahrer</button>' : ''}<div class="cnt">Fehlversuche: ${fails}</div>`;
        s.querySelectorAll('[data-a]').forEach(x => x.onclick = () => guess(x.dataset.a)); const ag = $('#ag'); if (ag) ag.onclick = () => { fails = 0; hand = []; step = 0; render('Neuer Busfahrer!') };
      };
      const guess = a => {
        if (d.length < 2) d = newDeck(); const c = d.pop(); let ok;
        if (step === 0) ok = (a === 'r') === c.red;
        if (step === 1) ok = a === 'h' ? c.v > hand[0].v : c.v < hand[0].v;
        if (step === 2) { const lo = Math.min(hand[0].v, hand[1].v), hi = Math.max(hand[0].v, hand[1].v); ok = a === 'in' ? (c.v > lo && c.v < hi) : (c.v < lo || c.v > hi) }
        if (step === 3) ok = c.s === a;
        hand.push(c);
        if (ok) { step++; beep(1100); buzz(20); if (step >= 4) { conf(); fanfare() } render(step >= 4 ? 'Alle 4 richtig!' : 'Richtig ✓', 'ok') }
        else { fails++; const n = step + 1; boom(); s.classList.add('flash'); setTimeout(() => s.classList.remove('flash'), 700); render(`Falsch! ${sipsTxt(n)} – zurück auf Start.`, 'bad'); setTimeout(() => { hand = []; step = 0; render(`Trink ${sipsTxt(n)}. Nochmal!`, 'bad') }, 1600) }
      };
      render('Los geht’s, Busfahrer!');
    } },
  { id: 'horse', em: '🏇', name: 'Pferderennen', cat: 'Kartenspiele', c: '#c8ff3d', desc: 'Wetten auf ein Ass – der TikTok-Klassiker.', tag: 'Ganze Gruppe',
    rules: `<ul><li>Jeder wettet Schlucke auf eine Farbe (♥♦♣♠).</li><li>Karten werden gezogen – das Ass der gezogenen Farbe läuft 1 Feld vor.</li><li>Haben alle Pferde eine Linie überquert, wird die Seitenkarte aufgedeckt: Diese Farbe fällt 1 Feld zurück.</li><li>Sieger-Farbe: verteilt das <b>Doppelte</b> ihres Einsatzes. Alle anderen trinken ihren Einsatz.</li></ul>`,
    play: s => {
      const L = 7; let pos, d, side, flipped, won, auto;
      const reset = () => { pos = { '♥': 0, '♦': 0, '♣': 0, '♠': 0 }; d = newDeck().filter(c => c.r !== 'A'); side = d.splice(0, L - 1); flipped = []; won = null; clearInterval(auto); auto = null; render('Einsätze machen – dann los!') };
      const render = (msg = '', last) => {
        s.innerHTML = `<div class="track">${SUITS.map(x => `<div class="lane"><div class="s" style="color:${x.r ? '#ff5a7a' : '#fff'}">${x.s}</div><div class="bar"><div class="h" style="left:calc(${pos[x.s] / L * 100}% * .86 + 2px)">🏇</div></div></div>`).join('')}</div>
        <div class="cards">${last ? cardHTML(last) : ''}${side.map((c, i) => flipped[i] ? `<div style="transform:scale(.6);margin:-20px -14px">${cardHTML(c)}</div>` : '').join('')}</div>
        <div class="status ${won ? 'ok' : ''}">${msg}</div>
        ${won ? '<button class="btn big lime" id="re">Neues Rennen</button>' : `<div class="choice"><button class="btn big gold" id="dr">Karte ziehen</button><button class="btn big alt" id="au">${auto ? '⏸ Stopp' : '▶ Auto'}</button></div>`}`;
        const re = $('#re'); if (re) re.onclick = reset; const dr = $('#dr'); if (dr) dr.onclick = step; const au = $('#au'); if (au) au.onclick = () => { if (auto) { clearInterval(auto); auto = null } else auto = setInterval(step, 1100); render(msg) };
      };
      const step = () => {
        if (won) return; const c = d.pop(); pos[c.s]++; beep(500 + pos[c.s] * 80, .06); let msg = `${c.s} läuft vor!`;
        side.forEach((sc, i) => { if (!flipped[i] && Object.values(pos).every(p => p >= i + 1)) { flipped[i] = true; pos[sc.s] = Math.max(0, pos[sc.s] - 1); msg += ` Seitenkarte ${sc.s}: zurück!` } });
        if (pos[c.s] >= L) { won = c.s; clearInterval(auto); auto = null; msg = `🏆 ${c.s} gewinnt! Sieger verteilen das Doppelte, alle anderen trinken ihren Einsatz.`; conf(); fanfare() }
        if (!d.length && !won) { d = newDeck().filter(c => c.r !== 'A') }
        render(msg, c);
      };
      stage._cleanup = () => clearInterval(auto);
      reset();
    } },
  { id: 'hilo', em: '📈', name: 'Höher oder Tiefer', cat: 'Kartenspiele', c: '#5b7cff', desc: 'Serie halten – bei Fehler trinkst du die Serie.', tag: 'Schnell',
    rules: `<ul><li>Nächste Karte höher oder tiefer? Gleich = falsch.</li><li>Falsch: Trink so viele Schlucke wie deine Serie (mind. 1).</li><li>Ab 3 richtigen darfst du sicher weitergeben.</li></ul>`,
    play: s => {
      let d = newDeck(), cur = d.pop(), streak = 0;
      const render = (msg = '', cls = '') => {
        s.innerHTML = `<div class="cards">${cardHTML(cur)}</div><div class="status ${cls}">${msg}</div><div class="score"><span>Serie <b>${streak}</b></span><span>${d.length} Karten</span></div>
        <div class="choice"><button class="btn big blue" id="hh">⬆️ Höher</button><button class="btn big blue" id="tt">⬇️ Tiefer</button></div>${streak >= 3 ? '<button class="btn alt" id="ps">Weitergeben (sicher)</button>' : ''}`;
        $('#hh').onclick = () => g(1); $('#tt').onclick = () => g(-1); const p = $('#ps'); if (p) p.onclick = () => { streak = 0; render('Weitergegeben – Nächster!', 'ok') };
      };
      const g = dir => { if (d.length < 2) d = newDeck(); const n = d.pop(); const ok = dir > 0 ? n.v > cur.v : n.v < cur.v; cur = n; if (ok) { streak++; beep(1000); render('Richtig ✓', 'ok') } else { const t = Math.max(1, streak); streak = 0; boom(); render(`Falsch! ${sipsTxt(t)}. Nächster!`, 'bad') } };
      render('Erste Karte liegt.');
    } },
  { id: 'roulette', em: '🔫', name: 'Trink-Roulette', cat: 'Zufall', c: '#ff4d4d', desc: '6 Kammern, eine ist scharf. Wer traut sich?', tag: 'Nervenkitzel',
    rules: `<ul><li>Handy reihum. Jeder drückt einmal ab.</li><li>Leer = weitergeben. Mit jedem Klick steigt die Chance.</li><li>BANG = ${'5 Schlucke'} (Faktor zählt). Dann wird neu geladen.</li></ul>`,
    play: s => {
      let left = 6, hot = Math.floor(Math.random() * 6);
      const render = (msg = '', cls = '') => {
        s.innerHTML = `<div class="bomb" id="rv">🔫</div><div class="status ${cls}">${msg}</div><div class="score"><span>Kammern übrig: <b>${left}</b></span><span>Chance: <b>${Math.round(100 / left)} %</b></span></div>
        <button class="btn huge" id="pull">Abdrücken</button>`;
        $('#pull').onclick = pull;
      };
      const pull = () => {
        $('#pull').disabled = true; buzz(40); beep(200, .05); $('#rv').classList.add('tick');
        setTimeout(() => { if (6 - left === hot) { boom(); s.classList.add('flash'); setTimeout(() => s.classList.remove('flash'), 700); left = 6; hot = Math.floor(Math.random() * 6); render(`💥 BANG! ${sipsTxt(5)} für dich.`, 'bad') } else { left--; beep(1200, .05); render('Klick… leer. Weitergeben! 😮‍💨', 'ok') } }, 900);
      };
      render('Handy an den Ersten.');
    } },
  { id: 'bottle', em: '🍾', name: 'Flaschendrehen', cat: 'Zufall', c: '#2ff3e0', desc: 'Die Flasche wählt Opfer & Aufgabe.', tag: 'Mit Namen',
    rules: `<p>Drehen – wen die Flasche trifft, macht die Aufgabe.</p>`,
    play: s => {
      const ps = pl(); let rot = 0;
      s.innerHTML = `<div class="circle">${ps.map((p, i) => { const a = i / ps.length * 2 * Math.PI - Math.PI / 2; return `<div class="nm" data-i="${i}" style="left:${50 + 42 * Math.cos(a)}%;top:${50 + 42 * Math.sin(a)}%">${esc(p)}</div>` }).join('')}
      <svg class="bottle" id="bt" viewBox="0 0 46 150"><rect x="17" y="0" width="12" height="36" rx="3" fill="#2ff3e0"/><path d="M17 34 Q5 52 6 70 L6 140 Q6 150 16 150 L30 150 Q40 150 40 140 L40 70 Q41 52 29 34Z" fill="#2ff3e0" opacity=".9"/><rect x="10" y="80" width="26" height="36" rx="4" fill="#ff2e7e"/></svg></div>
      <div class="bigcard" id="bc" style="min-height:120px"><div class="t">Dreh die Flasche!</div></div><button class="btn big gold" id="sp">🔄 Drehen</button>`;
      $('#sp').onclick = () => {
        const i = Math.floor(Math.random() * ps.length); s.querySelectorAll('.nm').forEach(n => n.classList.remove('hit'));
        rot = rot - (rot % 360) + 360 * 5 + i / ps.length * 360; $('#bt').style.transform = `rotate(${rot}deg)`; $('#sp').disabled = true;
        setTimeout(() => {
          s.querySelector(`.nm[data-i="${i}"]`).classList.add('hit');
          const t = rnd([...deck(D.dare, D.dare18).slice(0, 14), 'Trink {2}.', 'Verteil {3}.', 'Wahrheit: ' + rnd(deck(D.truth, D.truth18))]);
          const bc = $('#bc'); popEl(bc); bc.innerHTML = `<div class="k">${esc(ps[i])}</div><div class="t" style="font-size:21px">${fillT(t)}</div>`; $('#sp').disabled = false; beep(880, .15); buzz(40);
        }, 3300);
      };
    } },
  { id: 'bomb', em: '💣', name: 'Tickende Bombe', cat: 'Zufall', c: '#ff2e7e', desc: 'Begriff sagen, Handy weitergeben – bevor’s knallt.', tag: 'Handy wandert',
    rules: `<ul><li>Start drücken, Begriff zur Kategorie sagen, Handy weitergeben.</li><li>Wer das Handy beim Knall hält: 3 Schlucke.</li><li>Zeit zufällig 15–50 Sek.</li></ul>`,
    play: s => {
      let timer, tk;
      const idle = () => { s.innerHTML = `<div class="bigcard" style="min-height:160px"><div class="k">Kategorie</div><div class="t" id="cat">${esc(rnd(D.bombCats))}</div><button class="btn alt" id="nc">Andere</button></div><div class="bomb" id="bm">💣</div><button class="btn huge" id="go">Scharf machen</button>`; $('#nc').onclick = () => $('#cat').textContent = rnd(D.bombCats); $('#go').onclick = start };
      const start = () => {
        const ms = 15000 + Math.random() * 35000, t0 = Date.now(); $('#bm').classList.add('tick'); $('#go').textContent = 'Weitergeben! 🔥'; $('#go').disabled = true; $('#nc').style.display = 'none';
        const loop = () => { const r = (Date.now() - t0) / ms; beep(r > .8 ? 1400 : 900, .05); tk = setTimeout(loop, Math.max(110, 700 * (1 - r))) }; loop();
        timer = setTimeout(() => { clearTimeout(tk); boom(); const b = $('#bm'); b.classList.remove('tick'); b.textContent = '💥'; s.classList.add('flash'); $('#go').outerHTML = `<div class="drink">BOOM! ${sipsTxt(3)}<small>für den, der das Handy hält</small></div><button class="btn big lime" id="re">Nochmal</button>`; $('#re').onclick = () => { s.classList.remove('flash'); idle() } }, ms);
      };
      stage._cleanup = () => { clearTimeout(timer); clearTimeout(tk) }; idle();
    } },
  { id: 'wheel', em: '🎡', name: 'Glücksrad', cat: 'Zufall', c: '#ffc83d', desc: 'Drehen und schauen, was passiert.', tag: 'Mit Namen',
    rules: `<p>Wer dran ist, dreht. Was rauskommt, gilt.</p>`,
    play: s => {
      const SEG = [['Trink 1', '#5b7cff'], ['Verteil 2', '#ff2e7e'], ['Alle trinken', '#ffc83d'], ['Wasser 💧', '#2ff3e0'], ['Trink 2', '#5b7cff'], ['Neue Regel', '#ff2e7e'], ['Links trinkt', '#ffc83d'], ['Joker 🛡️', '#c8ff3d'], ['Trink 3', '#5b7cff'], ['Wahrheit', '#ff2e7e'], ['Pflicht', '#ffc83d'], ['Rechts trinkt', '#2ff3e0']];
      s.innerHTML = `<div style="position:relative;width:min(330px,84vw);margin:0 auto"><canvas id="cw" width="680" height="680" style="width:100%;transition:transform 4s cubic-bezier(.12,.7,.12,1)"></canvas><div style="position:absolute;top:-8px;left:50%;transform:translateX(-50%);font-size:34px">🔻</div></div>
      <div class="bigcard" id="bc" style="min-height:110px"><div class="k">${esc(rnd(pl()))} dreht</div><div class="t">Viel Glück!</div></div><button class="btn big gold" id="sp">Drehen</button>`;
      const c = $('#cw'), x = c.getContext('2d'), n = SEG.length, R = 330;
      SEG.forEach(([t, col], i) => { const a0 = i / n * 2 * Math.PI - Math.PI / 2, a1 = (i + 1) / n * 2 * Math.PI - Math.PI / 2; x.beginPath(); x.moveTo(340, 340); x.arc(340, 340, R, a0, a1); x.fillStyle = col; x.fill(); x.strokeStyle = '#08060c'; x.lineWidth = 5; x.stroke(); x.save(); x.translate(340, 340); x.rotate((a0 + a1) / 2); x.fillStyle = '#0d0a12'; x.font = '800 27px Unbounded,sans-serif'; x.textAlign = 'right'; x.fillText(t, R - 22, 10); x.restore() });
      x.beginPath(); x.arc(340, 340, 42, 0, 7); x.fillStyle = '#08060c'; x.fill();
      let rot = 0;
      $('#sp').onclick = () => {
        const i = Math.floor(Math.random() * n), seg = 360 / n; rot = rot - (rot % 360) + 360 * 6 + (360 - (i * seg + seg / 2)); c.style.transform = `rotate(${rot}deg)`; $('#sp').disabled = true;
        setTimeout(() => {
          const t = SEG[i][0]; const dd = { 'Trink 1': sipsTxt(1) + ' für dich.', 'Verteil 2': 'Verteil ' + sipsTxt(2) + '.', 'Alle trinken': 'Alle: ' + sipsTxt(1) + '! 🥂', 'Wasser 💧': 'Glas Wasser. Dein Körper sagt danke.', 'Trink 2': sipsTxt(2) + ' für dich.', 'Neue Regel': 'Stell eine Regel auf.', 'Links trinkt': 'Links von dir: ' + sipsTxt(2) + '.', 'Joker 🛡️': 'Du darfst einmal eine Aufgabe ablehnen.', 'Trink 3': sipsTxt(3) + ' für dich.', 'Wahrheit': fillT(rnd(deck(D.truth, D.truth18))), 'Pflicht': fillT(rnd(deck(D.dare, D.dare18))), 'Rechts trinkt': 'Rechts von dir: ' + sipsTxt(2) + '.' }[t];
          const bc = $('#bc'); popEl(bc); bc.innerHTML = `<div class="k">${t}</div><div class="t" style="font-size:21px">${dd}</div><div class="s">Als Nächstes: ${esc(rnd(pl()))}</div>`; $('#sp').disabled = false; beep(990, .15); buzz(30);
        }, 4100);
      };
    } },
  { id: 'maex', em: '🎲', name: 'Mäxchen', cat: 'Zufall', c: '#2ff3e0', desc: 'Bluff-Würfeln – das Handy ist der Becher.', tag: 'Bluffen',
    rules: `<ul><li>Würfeln, heimlich ansehen, Ergebnis (oder Bluff) ansagen – muss höher sein als davor.</li><li><b>21 (Mäxchen)</b> &gt; Pasch 66…11 &gt; 65…31. Höhere Zahl vorne.</li><li>Nächster glaubt → würfelt weiter. Oder deckt auf: Gelogen → Lügner 2, wahr → Aufdecker 2. Mäxchen echt: Aufdecker 4.</li></ul>`,
    play: s => {
      let a = null, b = null, shown = false; const F = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
      const fmt = () => { if (a === null) return '—'; const hi = Math.max(a, b), lo = Math.min(a, b); if (hi === 2 && lo === 1) return 'MÄXCHEN! 🎉'; if (a === b) return 'Pasch ' + a + a; return '' + hi + lo };
      const render = () => {
        s.innerHTML = `<div class="dice">${[a, b].map(v => `<div class="die ${shown && v ? '' : 'hid'}">${shown && v ? F[v] : '?'}</div>`).join('')}</div><div class="status">${shown ? 'Wurf: ' + fmt() : 'Verdeckt – nur du schaust!'}</div>
        <button class="btn big gold" id="r">🎲 Würfeln (verdeckt)</button><div class="choice"><button class="btn alt" id="sh">${shown ? '🙈 Verstecken' : '👀 Ansehen'}</button><button class="btn" id="op">Aufdecken!</button></div>`;
        $('#r').onclick = () => { a = 1 + Math.floor(Math.random() * 6); b = 1 + Math.floor(Math.random() * 6); shown = false; buzz(60); beep(600, .05); render() };
        $('#sh').onclick = () => { shown = !shown; render() }; $('#op').onclick = () => { shown = true; render(); toast('Aufgedeckt: ' + fmt()) };
      }; render();
    } },
  { id: 'nye', em: '🎆', name: 'Silvester-Spezial', cat: 'Silvester', c: '#ffc83d', desc: 'Neujahrs-Aufgaben + Countdown bis 2027.', tag: '31.12.',
    rules: `<ul><li>Silvester-Karten ziehen.</li><li>Um Mitternacht: Alle stoßen an – wer noch keinen Vorsatz gesagt hat, trinkt.</li></ul>`,
    play: s => {
      deckGame(s, () => D.nye.concat(D.mix.slice(0, 10)), { kicker: 'Silvester', sub: 'Prost 2027! 🎆' });
      const el = document.createElement('div'); el.className = 'status'; s.prepend(el);
      const up = () => { const d = new Date('2027-01-01T00:00:00') - new Date(); el.textContent = d > 0 ? `⏰ ${Math.floor(d / 36e5)} h ${Math.floor(d / 6e4) % 60} min ${Math.floor(d / 1e3) % 60} s bis 2027` : '🎆 PROST NEUJAHR 2027!' }; up();
      const iv = setInterval(up, 1000); stage._cleanup = () => clearInterval(iv);
    } },
  { id: 'turnier', em: '🏆', name: 'Turnierbaum', cat: 'Tisch', c: '#ffc83d', desc: 'Teams eintragen, K.-o.-Baum, Sieger antippen.', tag: 'Bierpong-Turnier',
    rules: `<ul><li>Teams eintragen (je Zeile eins), Baum erstellen.</li><li>Sieger jedes Spiels antippen – er rückt weiter.</li><li>Bei ungerader Zahl bekommen manche ein Freilos.</li></ul>`,
    play: s => {
      let rounds = null;
      const build = names => { let t = shuffle(names.slice()); let n = 1; while (n < t.length) n *= 2; while (t.length < n) t.push(null); const r0 = []; for (let i = 0; i < n; i += 2) r0.push([t[i], t[i + 1]]); rounds = [r0.map(m => ({ a: m[0], b: m[1], w: m[0] && !m[1] ? m[0] : !m[0] && m[1] ? m[1] : null }))]; fill() };
      const fill = () => { for (let r = 0; r < rounds.length; r++) { const cur = rounds[r]; if (cur.length > 1 && !rounds[r + 1]) rounds[r + 1] = Array.from({ length: cur.length / 2 }, () => ({ a: null, b: null, w: null })); if (rounds[r + 1]) rounds[r + 1].forEach((m, i) => { m.a = cur[2 * i].w; m.b = cur[2 * i + 1].w; if (m.w && m.w !== m.a && m.w !== m.b) m.w = null; if (m.a && !cur[2 * i + 1].a && !cur[2 * i + 1].b) m.w = m.w }) } };
      const draw = () => {
        const fin = rounds[rounds.length - 1][0];
        s.innerHTML = rounds.map((r, ri) => `<section class="box"><div class="secttl"><h2 style="font-size:16px">${ri === rounds.length - 1 ? '🏁 Finale' : 'Runde ' + (ri + 1)}</h2></div>${r.map((m, mi) => `<div class="choice" style="margin-bottom:8px">${[m.a, m.b].map(t => `<button class="btn ${m.w && m.w === t ? 'lime' : 'alt'}" data-r="${ri}" data-m="${mi}" data-t="${t ? esc(t) : ''}" ${t ? '' : 'disabled'}>${t ? esc(t) : '—'}</button>`).join('')}</div>`).join('')}</section>`).join('') + (fin.w ? `<div class="drink">🏆 Turniersieger: ${esc(fin.w)}</div>` : '') + '<button class="btn alt" id="nw">Neues Turnier</button>';
        s.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const m = rounds[+b.dataset.r][+b.dataset.m]; m.w = m.w === b.dataset.t ? null : b.dataset.t; fill(); beep(800, .06); if (rounds[rounds.length - 1][0].w) { conf(); fanfare() } draw() });
        $('#nw').onclick = setup;
      };
      const setup = () => {
        s.innerHTML = `<div class="box"><div class="hint">Teams, eins pro Zeile (mind. 3)</div><textarea id="tl" rows="8" style="width:100%" placeholder="Team 1&#10;Team 2&#10;Team 3"></textarea><button class="btn big lime" id="mk" style="margin-top:10px">Baum erstellen</button></div>`;
        $('#mk').onclick = () => { const n = $('#tl').value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 32); if (n.length < 3) return toast('Mindestens 3 Teams'); build(n); draw() };
      };
      setup();
    } },
  { id: 'pong', em: '🏓', name: 'Bierpong', cat: 'Tisch', c: '#ff2e7e', desc: 'Hausregeln + Becher-Zähler.', tag: 'Tisch nötig',
    rules: `<ul><li>2 Teams, je 10 Becher (Dreieck), 1/3 voll.</li><li>Jeder wirft einmal pro Runde. Treffer = Becher trinken & weg.</li><li>Beide treffen = Bälle zurück.</li><li>Ellbogen hinter der Tischkante.</li><li>2× Umstellen pro Spiel.</li><li>Ein Aufsetzer zählt doppelt, darf aber weggeschlagen werden.</li><li>Letzter Becher: Das Verlierer-Team hat pro Person einen Revanche-Wurf.</li></ul>`,
    play: s => {
      const st = [10, 10];
      const render = () => {
        s.innerHTML = `<div class="choice">${[0, 1].map(t => `<div class="bigcard" style="min-height:170px"><div class="k">Team ${t ? 'B' : 'A'}</div><div class="t" style="font-size:54px">${st[t]}</div><div class="s">Becher übrig</div><div class="row" style="justify-content:center"><button class="btn alt" data-t="${t}" data-d="1">+</button><button class="btn" data-t="${t}" data-d="-1">Treffer</button></div></div>`).join('')}</div>
        ${st.includes(0) ? `<div class="drink">🏆 Team ${st[0] === 0 ? 'B' : 'A'} gewinnt!</div>` : ''}<button class="btn alt" id="rs">Reset</button>`;
        s.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const t = +b.dataset.t; st[t] = Math.min(10, Math.max(0, st[t] + +b.dataset.d)); beep(700, .06); if (st[t] === 0) { conf(); fanfare() } render() }); $('#rs').onclick = () => { st[0] = st[1] = 10; render() };
      }; render();
    } },
  { id: 'flip', em: '🥤', name: 'Flip Cup', cat: 'Tisch', c: '#2ff3e0', desc: 'Staffel: trinken, Becher umschnippen.', tag: 'Team',
    rules: `<ol><li>Zwei Teams gegenüber, jeder einen Becher mit einem Schluck.</li><li>Auf „Los“: austrinken, Becher an die Kante, so schnippen, dass er kopfüber landet.</li><li>Erst dann darf der Nächste.</li><li>Verlierer-Team trinkt nochmal.</li></ol>`,
    play: s => {
      let t0 = 0, iv; s.innerHTML = `<div class="bigcard"><div class="k">Stoppuhr</div><div class="t" id="sw" style="font-size:54px">0.0 s</div></div><div class="choice"><button class="btn big lime" id="go">Start</button><button class="btn big alt" id="st">Stopp</button></div>`;
      $('#go').onclick = () => { t0 = Date.now(); clearInterval(iv); iv = setInterval(() => $('#sw').textContent = ((Date.now() - t0) / 1000).toFixed(1) + ' s', 100); beep(1200, .2) }; $('#st').onclick = () => { clearInterval(iv); beep(500, .2) }; stage._cleanup = () => clearInterval(iv);
    } },
  { id: 'arsch', em: '🃏', name: 'Arschloch', cat: 'Tisch', c: '#ffc83d', desc: 'Kartenspiel mit Rangordnung.', tag: 'Echte Karten',
    rules: `<ul><li>Alle Karten verteilen. ♣3 beginnt.</li><li>Gleich viele Karten wie der Vorgänger legen, aber höher (2 ist die höchste). Sonst passen.</li><li>Passen alle, legt der Letzte neu aus.</li><li>Erster ohne Karten = Präsident, Letzter = Arschloch.</li><li>Nächste Runde: Arschloch gibt die 2 besten Karten an den Präsidenten.</li></ul>`,
    play: s => { s.innerHTML = `<div class="list"><div>👑 <b>Präsident</b> – verteilt ${sipsTxt(3)} pro Runde</div><div>🎩 <b>Vize</b> – verteilt ${sipsTxt(1)}</div><div>😐 <b>Volk</b> – nix</div><div>🧹 <b>Vize-Arschloch</b> – trinkt ${sipsTxt(1)}</div><div>💩 <b>Arschloch</b> – trinkt ${sipsTxt(2)} + mischt</div></div>` } },
  { id: 'nolaugh', em: '🤫', name: 'Kein Lachen', cat: 'Tisch', c: '#5b7cff', desc: 'Der Clown hat 60 Sekunden.', tag: 'Ohne Material',
    rules: `<ul><li>Der Clown versucht 60 Sekunden lang, alle zum Lachen zu bringen.</li><li>Wer lacht: 1 Schluck. Lacht keiner: Clown 3.</li></ul>`,
    play: s => {
      let iv; s.innerHTML = `<div class="bigcard"><div class="k">Clown: ${esc(rnd(pl()))}</div><div class="t" id="tm" style="font-size:60px">60</div></div><button class="btn big lime" id="go">Start</button>`;
      $('#go').onclick = () => { let t = 60; clearInterval(iv); iv = setInterval(() => { t--; $('#tm').textContent = t; if (t <= 5) beep(1200, .05); if (t <= 0) { clearInterval(iv); $('#tm').textContent = 'Zeit!'; boom() } }, 1000) }; stage._cleanup = () => clearInterval(iv);
    } }
];

const OCATS = ['Alle', ...new Set(OFF.map(g => g.cat))]; let ocat = 'Alle';
VIEWS.offlineList = () => {
  $('#tabs').innerHTML = OCATS.map(c => `<button class="${c === ocat ? 'on' : ''}" data-c="${c}">${c}</button>`).join('');
  $('#grid').innerHTML = OFF.filter(g => ocat === 'Alle' || g.cat === ocat).map(g => `<button class="game" style="--c:${g.c}" data-g="${g.id}"><div class="em">${g.em}</div><h3>${g.name}</h3><p>${g.desc}</p><div class="tag">${g.tag}</div></button>`).join('');
};
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ocat = b.dataset.c; VIEWS.offlineList() });
$('#grid').addEventListener('click', e => { const b = e.target.closest('.game'); if (b) location.hash = 'spiel-' + b.dataset.g });
$('#randomGame').onclick = () => { location.hash = 'spiel-' + rnd(OFF).id };
VIEWS.offlineGame = id => {
  const g = OFF.find(x => x.id === id); if (!g) return false;
  $('#gEm').textContent = g.em; $('#gName').textContent = g.name; $('#gDesc').textContent = g.desc; $('#gRules').innerHTML = g.rules; $('#gRulesBox').open = false;
  stage.className = 'stage'; g.play(stage); return true;
};
