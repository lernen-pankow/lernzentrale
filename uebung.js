// Übungs-Baustein der Lernzentrale.
// Zeigt die Aufgaben aus window.UEBUNG, bewertet sie und schreibt mit, wie viele Versuche, wie viel Zeit
// und welche Fehler es gab. Ablauf wie in der Klassenarbeit: erst alle Aufgaben abgeben (ohne Lösungen),
// danach Ergebnis ansehen und verbessern. Gespeichert wird nur auf dem Gerät unter "uebung:<id>".
//
// Aufgabentypen: choice (opts[ok] richtig, ok fehlt = 0, fixed = nicht mischen), text (ans, cs = Groß/klein,
// half = Teilpunkt für dieses Wort, keys = Stichwort reicht, say = Vorlesetext, tiles), tap (Wörter antippen),
// why (Stichwort + „weil“), pick (need Wörter aus set). Aufgabe: { title, intro, kasten, listen, read, items }.
(() => {
  const U = window.UEBUNG;
  const TASKS = U.tasks;
  const KEY = "uebung:" + U.id;
  const PAUSE = 120000;   // Pausen über 2 Minuten zählen nicht als Arbeitszeit
  const now = () => (typeof window.__uebungNow === "function" ? window.__uebungNow() : Date.now());
  const root = document.getElementById("uebung");

  // ---------- Zustand ----------
  const fresh = () => ({ v: 2, round: 1, phase: "test", a: {}, sub: {}, log: [], act: {}, hoer: 0, first: null, rounds: [], opens: [] });
  let st = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && s.v === 2) st = Object.assign(fresh(), s);
    else if (U.legacyKey) {
      const old = JSON.parse(localStorage.getItem(U.legacyKey) || "null");
      if (old && old.a) st.legacy = { a: old.a, c: old.c || {}, note: "Altstand ohne Verlauf" };
    }
  } catch (e) {}
  st.opens.push(now());
  if (st.opens.length > 50) st.opens = st.opens.slice(-50);
  let lastTs = null;   // letzte Eingabe auf dieser Seite, nur im Speicher
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
  save();

  // ---------- Hilfen ----------
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const plain = h => String(h || "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const norm = (s, cs) => {
    s = String(s || "").normalize("NFC").replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().replace(/\s+([,.!?])/g, "$1").replace(/[.!]+$/, "");
    return cs ? s : s.toLowerCase();
  };
  const words = s => norm(s).split(/[^a-zäöüß]+/).filter(Boolean);
  const tokens = text => text.split(/(\s+)/);
  const bare = t => t.replace(/[.,!?;:„“"]/g, "");
  const maxOf = it => it.pts || 1;
  const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
  const fmtPts = n => String(Math.round(n * 2) / 2).replace(".", ",");
  const fmtTime = sec => sec < 60 ? Math.round(sec) + " s" : Math.round(sec / 60) + " min";
  const tiOf = key => +String(key).split("-")[0];
  function order(key, n) {
    let h = 7;
    for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const idx = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return idx;
  }

  // ---------- Bewertung ----------
  function evalItem(it, key, a = st.a) {
    const max = maxOf(it), v = a[key];
    if (it.type === "choice") return { got: v === (it.ok || 0) ? max : 0, max, show: it.opts[it.ok || 0] };
    if (it.type === "tap") {
      const toks = tokens(it.text);
      let hit = 0, wrong = 0;
      (v || []).forEach(i => (it.correct.includes(bare(toks[i])) ? hit++ : wrong++));
      return { got: Math.max(0, Math.min(hit, it.correct.length) - wrong), max, show: it.fix || it.correct.join(", ") };
    }
    if (it.type === "why") {
      const w = words(v);
      return { got: (w.includes(it.key) ? 1 : 0) + (w.includes(it.key) && w.includes("weil") ? 1 : 0), max, show: it.show };
    }
    if (it.type === "pick") {
      const found = new Set(words(v).filter(x => it.set.includes(x)));
      return { got: Math.min(found.size, it.need) * (max / it.need), max, show: it.set.join(", ") };
    }
    const t = norm(v, it.cs);
    if (!t) return { got: 0, max, show: it.show || it.ans[0] };
    if (it.keys) return { got: it.keys.some(k => t.toLowerCase().includes(k)) ? max : 0, max, show: it.show };
    if (it.ans.some(x => norm(x, it.cs) === t)) return { got: max, max, show: it.ans[0] };
    if (it.half && words(v).includes(it.half)) return { got: max / 2, max, show: it.ans[0] };
    return { got: 0, max, show: it.ans[0] };
  }
  function answerText(it, key, a = st.a) {
    const v = a[key];
    if (it.type === "choice") return v === undefined ? "" : it.opts[v];
    if (it.type === "tap") { const toks = tokens(it.text); return (v || []).map(i => bare(toks[i])).join(", "); }
    return v == null ? "" : String(v);
  }
  const taskMax = t => sum(t.items, maxOf);
  function taskResult(ti, a = st.a) {
    let got = 0;
    const wrong = [];
    TASKS[ti].items.forEach((it, ii) => {
      const r = evalItem(it, ti + "-" + ii, a);
      got += r.got;
      if (r.got < r.max) wrong.push([ii, answerText(it, ti + "-" + ii, a)]);
    });
    return { got, max: taskMax(TASKS[ti]), wrong };
  }
  const MAX = sum(TASKS, taskMax);
  const roundLog = () => st.log.filter(e => e.r === st.round);
  const firstOf = ti => roundLog().find(e => e.ti === ti && e.n === 1);
  const lastOf = ti => roundLog().filter(e => e.ti === ti).pop();
  const triesOf = ti => roundLog().filter(e => e.ti === ti).length;

  // ---------- Zeit und Protokoll ----------
  function touch(ti) {
    const t = now();
    if (lastTs !== null && t - lastTs <= PAUSE) st.act[ti] = (st.act[ti] || 0) + (t - lastTs);
    lastTs = t;
  }
  function record(ti) {
    const r = taskResult(ti);
    const sec = Math.round((st.act[ti] || 0) / 1000);
    st.act[ti] = 0;
    st.log.push({ r: st.round, ti, n: triesOf(ti) + 1, ts: now(), sec, got: r.got, max: r.max, wrong: r.wrong });
    st.sub[ti] = true;
  }
  function finishRound() {
    const firsts = TASKS.map((_, ti) => firstOf(ti));
    st.first = { r: st.round, got: sum(firsts, e => e ? e.got : 0), max: MAX, sec: sum(firsts, e => e ? e.sec : 0), ts: now() };
    st.phase = "fix";
  }

  // ---------- Vorlesen ----------
  // Sprache der Übung: U.lang, zum Beispiel "en-GB" für Englisch; ohne Angabe Deutsch
  const LANG = U.lang || "de-DE";
  let voice = null;
  const hasTTS = "speechSynthesis" in window;
  function pickVoice() {
    const vs = speechSynthesis.getVoices(), same = v => v.lang.replace("_", "-").toLowerCase();
    voice = vs.find(v => same(v) === LANG.toLowerCase()) || vs.find(v => same(v).startsWith(LANG.slice(0, 2).toLowerCase())) || null;
  }
  if (hasTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function say(text) {
    if (!hasTTS) return noVoice();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANG;
    if (voice) u.voice = voice;
    u.rate = 0.88;
    u.onerror = noVoice;
    speechSynthesis.speak(u);
  }
  function noVoice() {
    document.querySelectorAll(".novoice").forEach(el => { el.hidden = false; });
  }

  // ---------- Darstellung ----------
  function renderItem(it, ti, ii, locked, showFb) {
    const key = ti + "-" + ii, v = st.a[key];
    const r = showFb ? evalItem(it, key) : null;
    const cls = r ? (r.got >= r.max ? " ok" : " bad") : "";
    const input = '<input class="inp' + (it.wide ? " wide" : "") + '" data-k="' + key + '" value="' + esc(v || "") + '"' + (locked ? " readonly" : "") +
      ' autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Antwort">';
    let body;
    if (it.type === "choice") {
      const ok = it.ok || 0;
      const idx = it.fixed ? it.opts.map((_, i) => i) : order(key, it.opts.length);
      // say: Aufgabe zum Anhören, z. B. englisches Wort hören und das deutsche antippen
      const sayBtn = it.say ? '<button type="button" class="say" data-say="' + key + '">🔊 Anhören</button> ' : "";
      body = '<p class="q">' + sayBtn + it.q + '</p><div class="opts">' + idx.map(i =>
        '<button type="button" class="opt' + (showFb && i === ok ? " right" : "") + '" data-k="' + key + '" data-i="' + i + '" aria-pressed="' + (v === i) + '"' + (locked ? " disabled" : "") + ">" + esc(it.opts[i]) + "</button>").join("") + "</div>";
    } else if (it.type === "tap") {
      const sel = new Set(v || []);
      body = '<div class="text">' + tokens(it.text).map((tk, i) => {
        if (/^\s+$/.test(tk)) return " ";
        let c = "w";
        if (showFb) {
          const good = it.correct.includes(bare(tk));
          if (sel.has(i) && good) c += " hit"; else if (sel.has(i)) c += " wrong"; else if (good) c += " miss";
        }
        return '<button type="button" class="' + c + '" data-k="' + key + '" data-t="' + i + '" aria-pressed="' + sel.has(i) + '"' + (locked ? " disabled" : "") + ">" + esc(tk) + "</button>";
      }).join("") + "</div>";
    } else {
      const q = it.tiles ? '<div class="tiles">' + it.tiles.map(t => "<span>" + esc(t) + "</span>").join("") + "</div>" : it.q || "";
      const sayBtn = it.say ? '<button type="button" class="say" data-say="' + key + '">🔊 Anhören</button>' : "";
      if (q.includes("___")) body = '<p class="q">' + q.replace("___", input) + "</p>";
      else body = (q ? '<p class="q">' + q + "</p>" : "") + '<div class="row">' + sayBtn + input + "</div>";
    }
    const fb = r ? '<div class="fb">' + (r.got >= r.max ? "✔ richtig" : (r.got > 0 ? "◐ teilweise · " : "✘ ") + "Richtig: " + esc(r.show)) + "</div>" : "";
    return '<div class="item' + cls + '">' + body + fb + "</div>";
  }

  function renderTask(t, ti) {
    const sent = !!st.sub[ti], fix = st.phase === "fix";
    const showFb = fix && sent;
    let h = '<section class="task' + (sent && !fix ? " sent" : "") + '" id="task-' + ti + '"><h2><span><span class="n">' + (ti + 1) + "</span>" + t.title +
      '</span><span class="pts">' + fmtPts(taskMax(t)) + " Punkte</span></h2>";
    if (t.intro) h += '<p class="intro">' + t.intro + "</p>";
    if (t.kasten) h += '<div class="kasten">' + t.kasten.map(esc).join(" · ") + "</div>";
    if (t.listen) {
      const plays = st.a[ti + "-plays"] || 0, can = plays < 2 && !sent;
      h += '<div class="listen"><div class="row"><button type="button" class="btn primary" data-listen="' + ti + '"' + (can ? "" : " disabled") + '>🔊 Vorlesen</button><span class="small">' +
        (plays >= 2 ? "Du hast den Text zweimal gehört." : "Noch " + (2 - plays) + "× anhören") +
        '</span></div><p class="small novoice" hidden>Kein Ton? Dann bitte Mama oder Papa vorlesen lassen (unten bei „Für Mama und Papa“).</p></div>';
    }
    if (t.read) h += '<div class="readtext">' + t.read.map(p => "<p>" + esc(p) + "</p>").join("") + "</div>";
    h += t.items.map((it, ii) => renderItem(it, ti, ii, sent, showFb)).join("");
    let foot;
    if (!fix && !sent) foot = '<span class="small">Fertig? Dann abgeben. Danach kannst du nichts mehr ändern.</span><button type="button" class="btn primary" data-submit="' + ti + '">Abgeben</button>';
    else if (!fix) foot = '<span class="state">✓ Abgegeben</span><span class="small">Die Lösung siehst du, wenn alles abgegeben ist.</span>';
    else if (sent) {
      const last = lastOf(ti), first = firstOf(ti), n = triesOf(ti);
      const full = last && last.got >= last.max;
      foot = '<span class="score">' + (last ? fmtPts(last.got) : "0") + " von " + fmtPts(taskMax(t)) + " Punkten" +
        (n > 1 && first ? ' <span class="small">· Versuch ' + n + " · im Durchgang " + fmtPts(first.got) + "</span>" : "") + "</span>" +
        (full ? '<span class="state">' + (n > 1 ? "✓ verbessert" : "✓ alles richtig") + "</span>" : '<button type="button" class="btn" data-redo="' + ti + '">Nochmal</button>');
    } else foot = '<span class="small">Verbessere die Aufgabe und prüfe dann.</span><button type="button" class="btn primary" data-check="' + ti + '">Prüfen</button>';
    return h + '<div class="foot">' + foot + "</div></section>";
  }

  function renderBar() {
    const done = TASKS.filter((_, ti) => st.sub[ti]).length;
    if (st.phase === "test") {
      return '<div class="bar" id="bar"><b>Durchgang ' + st.round + "</b><span class=\"track\"><span class=\"fill\" style=\"width:" + Math.round(done / TASKS.length * 100) + '%"></span></span><b>' + done + " von " + TASKS.length + " abgegeben</b></div>";
    }
    return '<div class="bar" id="bar"><b>Ergebnis: ' + fmtPts(st.first.got) + " / " + fmtPts(MAX) + '</b><span class="track"><span class="fill" style="width:' + Math.round(current() / MAX * 100) + '%"></span></span><b>verbessert: ' + fmtPts(current()) + "</b></div>";
  }
  const current = () => sum(TASKS.map((_, ti) => lastOf(ti)), e => e ? e.got : 0);

  function renderTotal() {
    const send = '<div class="send"><button type="button" class="btn primary" data-code="1">Nur diese Übung an Claude senden</button>' +
      '<textarea class="inp wide code" id="codeOut" rows="3" readonly hidden aria-label="Ergebnis-Code"></textarea><p class="small" id="codeMsg"></p></div>';
    if (st.phase === "test") {
      const open = TASKS.length - TASKS.filter((_, ti) => st.sub[ti]).length;
      return '<section class="task total" id="total"><p style="margin:0">Mach alle Aufgaben wie in der echten Arbeit. Erst wenn <b>alles abgegeben</b> ist, siehst du dein Ergebnis und kannst verbessern.</p>' +
        '<p style="margin:12px 0 0"><button type="button" class="btn primary" data-all="1">' + (open ? "Alles abgeben (" + open + " offen)" : "Alles abgeben") + "</button></p>" + send + "</section>";
    }
    const f = st.first, pct = Math.round(f.got / f.max * 100), cur = current();
    return '<section class="task total" id="total"><p class="label">Ergebnis wie in der Arbeit</p><div class="big">' + fmtPts(f.got) + " / " + fmtPts(f.max) + '</div><p style="margin:8px 0 4px"><b>' + pct + " %</b> · Zeit " + fmtTime(f.sec) + " · " +
      (pct >= 90 ? "Super, du bist gut vorbereitet!" : pct >= 75 ? "Gut! Verbessere jetzt die roten Aufgaben." : "Verbessere die roten Aufgaben mit „Nochmal“.") + "</p>" +
      (cur > f.got ? '<p class="after">Nach dem Verbessern: ' + fmtPts(cur) + " / " + fmtPts(MAX) + "</p>" : "") + send +
      '<p style="margin:12px 0 0"><button type="button" class="btn" data-newround="1">Neuer Durchgang</button></p></section>';
  }

  function renderParents() {
    const sayItems = [];
    TASKS.forEach((t, ti) => t.items.forEach(it => { if (it.say) sayItems.push("Aufgabe " + (ti + 1) + ": " + it.say); }));
    return '<details class="box"><summary>Für Mama und Papa</summary><div>' +
      '<p class="small" style="margin-bottom:8px"><b>So läuft es:</b> Zuerst gibt das Kind alle Aufgaben ab, ohne Lösungen, wie in der echten Arbeit. Danach erscheint das Ergebnis, und rote Aufgaben können mit „Nochmal“ verbessert werden. Jeder Versuch, die Zeit und alle Fehler werden auf diesem Gerät mitgeschrieben.</p>' +
      '<p class="small" style="margin-bottom:8px"><b>Wichtig:</b> In den Tastatur-Einstellungen die <b>Autokorrektur ausschalten</b>, sonst verbessert die Tastatur die Rechtschreibfehler. Bei Samsung: Einstellungen → Allgemeine Verwaltung → Samsung-Tastatur → Intelligentes Tippen.</p>' +
      (U.hoertext || sayItems.length ? '<p class="small" style="margin-bottom:8px">Kommt beim Vorlesen kein Ton, lesen Sie bitte vor:</p><details class="box" style="background:transparent"><summary>Vorlesetexte anzeigen (nur für Eltern)</summary><div>' +
        (U.hoertext ? '<p class="small"><b>Hörtext (zweimal vorlesen):</b> ' + esc(U.hoertext) + "</p>" : "") +
        (sayItems.length ? '<p class="small"><b>Einzelne Wörter (Wort, Satz, Wort):</b> ' + sayItems.map(esc).join(" · ") + "</p>" : "") + "</div></details>" : "") +
      '<p class="small" style="margin-top:8px">Die Ergebnisse stecken auch im <b>Wochencode der Lernkartei</b>. Der Knopf „Nur diese Übung an Claude senden“ ist nur für eine schnelle Rückmeldung direkt danach.</p></div></details>';
  }

  function render() {
    root.innerHTML = renderBar() + '<div id="tasks" style="display:grid;gap:18px">' + TASKS.map(renderTask).join("") + "</div>" + renderTotal() + renderParents();
  }
  function rerender(ti) {
    const el = document.getElementById("task-" + ti);
    if (el) el.outerHTML = renderTask(TASKS[ti], ti);
    document.getElementById("bar").outerHTML = renderBar();
    document.getElementById("total").outerHTML = renderTotal();
  }

  // ---------- Ergebnis-Code ----------
  function makeCode() {
    const json = JSON.stringify({ v: 2, id: U.id, titel: U.titel, d: new Date(now()).toISOString().slice(0, 10), st });
    let bin = "";
    new TextEncoder().encode(json).forEach(b => bin += String.fromCharCode(b));
    return "UE1-" + btoa(bin);
  }
  function sendCode() {
    const code = makeCode();
    const out = document.getElementById("codeOut"), msg = document.getElementById("codeMsg");
    out.hidden = false; out.value = code;
    const copy = () => {
      const marked = () => { out.focus(); out.select(); msg.textContent = "Der Code ist markiert. Kopieren und an Claude schicken."; };
      try { navigator.clipboard.writeText(code).then(() => { msg.textContent = "Code kopiert! Jetzt verschicken und bei Claude einfügen."; }, marked); }
      catch (e) { marked(); }
    };
    if (navigator.share) navigator.share({ title: "Ergebnis " + U.titel, text: code }).then(() => { msg.textContent = "Gesendet!"; }, e => { if (!e || e.name !== "AbortError") copy(); });
    else copy();
  }

  // ---------- Eingaben ----------
  document.addEventListener("input", e => {
    const k = e.target.dataset && e.target.dataset.k;
    if (!k || e.target.tagName !== "INPUT" || e.target.readOnly) return;
    touch(tiOf(k));
    st.a[k] = e.target.value;
    save();
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.i !== undefined) { touch(tiOf(d.k)); st.a[d.k] = +d.i; save(); rerender(tiOf(d.k)); return; }
    if (d.t !== undefined) {
      touch(tiOf(d.k));
      const s = new Set(st.a[d.k] || []), i = +d.t;
      s.has(i) ? s.delete(i) : s.add(i);
      st.a[d.k] = [...s]; save();
      b.setAttribute("aria-pressed", String(s.has(i)));
      return;
    }
    if (d.say) { touch(tiOf(d.say)); const [ti, ii] = d.say.split("-").map(Number); say(TASKS[ti].items[ii].say); return; }
    if (d.listen !== undefined) {
      const ti = +d.listen;
      touch(ti);
      st.a[ti + "-plays"] = (st.a[ti + "-plays"] || 0) + 1;
      st.hoer++; save();
      say(U.hoertext);
      rerender(ti);
      return;
    }
    if (d.submit !== undefined) {
      const ti = +d.submit;
      touch(ti); record(ti);
      if (TASKS.every((_, i) => st.sub[i])) { finishRound(); save(); render(); window.scrollTo(0, 0); return; }
      save(); rerender(ti);
      return;
    }
    if (d.all) {
      const open = TASKS.map((_, ti) => ti).filter(ti => !st.sub[ti]);
      if (open.length && d.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Wirklich? " + open.length + " Aufgaben sind noch nicht abgegeben. Nochmal tippen"; return; }
      open.forEach(record);
      finishRound(); save(); render(); window.scrollTo(0, 0);
      return;
    }
    if (d.redo !== undefined) {
      const ti = +d.redo;
      st.sub[ti] = false;
      Object.keys(st.a).forEach(k => { if (tiOf(k) === ti) delete st.a[k]; });
      lastTs = now();
      save(); rerender(ti);
      document.getElementById("task-" + ti).scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (d.check !== undefined) {
      const ti = +d.check;
      touch(ti); record(ti); save(); rerender(ti);
      return;
    }
    if (d.code) { sendCode(); return; }
    if (d.newround) {
      if (d.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Alle Antworten löschen und neu anfangen? Nochmal tippen"; return; }
      if (st.first) st.rounds.push(st.first);
      Object.assign(st, { round: st.round + 1, phase: "test", a: {}, sub: {}, act: {}, first: null });
      save(); render(); window.scrollTo(0, 0);
    }
  });

  render();

  // für die automatischen Tests und die Auswertung (App/tools/test-probe.js, auswertung-uebung.js)
  window.__uebung = {
    TASKS,
    state: () => st,
    describe: () => TASKS.map((t, ti) => ({ title: t.title, max: taskMax(t), items: t.items.map((it, ii) => ({
      q: plain(it.q || (it.tiles ? it.tiles.join(" · ") : "") || (it.text ? it.text.slice(0, 70) + " …" : "")) || "Wort " + (ii + 1),
      show: evalItem(it, "x", {}).show })) })),
    evaluate: a => TASKS.map((_, ti) => taskResult(ti, a)),
  };
})();
