/* Animations for memory allocation, disk scheduling, comparison charts and counters. */
(function () {
  const g = (id) => document.getElementById(id);
  const COLORS = ["#4f8cff", "#34c38f", "#f1b44c", "#f46a6a", "#a78bfa", "#2dd4bf", "#fb923c", "#ec4899"];
  const SPEEDS = [900, 520, 300, 150, 60];
  const SPEED_NAMES = ["0.5x", "1x", "2x", "4x", "10x"];
  const players = {};

  /* ------------------------------------------------ shared player */
  function controlsHTML(p) {
    return `<div class="controls">
      <button class="btn" id="${p}-play">⏸ Pause</button>
      <button class="btn alt" id="${p}-step">⏭ Step</button>
      <button class="btn alt" id="${p}-end">⏩ Finish</button>
      <button class="btn alt" id="${p}-reset">↺ Restart</button>
      <label class="speed">Speed
        <input type="range" id="${p}-speed" min="0" max="4" step="1" value="1">
        <span id="${p}-speed-name">1x</span>
      </label></div>`;
  }

  function makePlayer(p, total, apply) {
    if (players[p]) players[p].destroy();
    let s = 0, playing = false, timer = null, speed = Number(g(p + "-speed").value);
    const stop = () => { playing = false; if (timer) { clearInterval(timer); timer = null; } };
    function render() {
      if (!g(p + "-play")) { stop(); return; }          // output was replaced
      apply(s, speed);
      if (s >= total && playing) stop();
      g(p + "-play").textContent = playing ? "⏸ Pause" : s >= total ? "▶ Replay" : "▶ Play";
    }
    function advance() {
      if (s >= total) { stop(); render(); return; }
      s++; render();
    }
    function play() {
      if (s >= total) s = 0;
      playing = true;
      if (timer) clearInterval(timer);
      timer = setInterval(advance, SPEEDS[speed]);
      render();
    }
    g(p + "-play").onclick = () => { playing ? (stop(), render()) : play(); };
    g(p + "-step").onclick = () => { stop(); if (s < total) s++; render(); };
    g(p + "-end").onclick = () => { stop(); s = total; render(); };
    g(p + "-reset").onclick = () => { stop(); s = 0; render(); play(); };
    g(p + "-speed").oninput = (e) => {
      speed = Number(e.target.value);
      g(p + "-speed-name").textContent = SPEED_NAMES[speed];
      if (playing) play(); else render();
    };
    players[p] = { destroy: stop };
    render();
    play();
  }

  window.stopFX = () => Object.values(players).forEach((x) => x.destroy());

  const retrigger = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  /* ------------------------------------------------ memory */
  window.memAnimMarkup = () => `
    <div class="anim" id="m-anim">
      <div class="m-caption" id="m-cap">Ready</div>
      <div class="m-procs" id="m-procs"></div>
      <div class="m-rows" id="m-rows"></div>
      <div class="m-meter"><span class="lbl">Memory in use</span>
        <div class="meter"><i id="m-meter-fill"></i></div><b id="m-meter-num">0%</b></div>
      ${controlsHTML("m")}
    </div>`;

  window.startMemAnim = (r) => {
    const names = { first: "First Fit", best: "Best Fit", worst: "Worst Fit" };
    const why = { first: "the first block with enough room", best: "the smallest block that fits", worst: "the largest free block" };
    const sizes = r.blocks.map((b) => b.size);
    const totalMem = sizes.reduce((a, b) => a + b, 0);
    const maxB = Math.max(...sizes);
    const results = r.results;
    const byPid = {};
    results.forEach((x) => (byPid[x.pid] = x));
    const rel = (r.after_release ? r.after_release.released : []).filter((pid) => byPid[pid] && byPid[pid].block);
    const n = results.length, total = n + rel.length;
    const colorOf = (pid) => COLORS[(parseInt(pid.slice(1), 10) - 1) % COLORS.length];

    g("m-rows").innerHTML = sizes.map((sz, j) => {
      const segs = results.filter((x) => x.block === j + 1).map((x) =>
        `<div class="mseg" data-pid="${x.pid}" style="--w:${(x.size / sz) * 100}%;--c:${colorOf(x.pid)}"><span>${x.pid} · ${x.size}</span></div>`).join("");
      return `<div class="mrow"><div class="mlabel">Block ${j + 1}<small>${sz} KB</small></div>
        <div class="mtrack"><div class="mbar" style="width:${(sz / maxB) * 100}%">${segs}</div></div>
        <span class="mfreeval" data-b="${j}"></span></div>`;
    }).join("");
    g("m-procs").innerHTML = results.map((x) =>
      `<span class="mchip pending" id="mc-${x.pid}" style="--c:${colorOf(x.pid)}">${x.pid} · ${x.size} KB<em></em></span>`).join("");

    let last = -1;
    makePlayer("m", total, (s, speed) => {
      g("m-anim").style.setProperty("--dur", Math.min(600, SPEEDS[speed] * 0.85) + "ms");
      const placed = new Set(), failed = new Set(), released = new Set();
      for (let i = 0; i < Math.min(s, n); i++) (results[i].block ? placed : failed).add(results[i].pid);
      for (let i = n; i < s; i++) released.add(rel[i - n]);

      let used = 0;
      const free = sizes.slice();
      document.querySelectorAll("#m-rows .mseg").forEach((el) => {
        const pid = el.dataset.pid, on = placed.has(pid) && !released.has(pid);
        el.classList.toggle("on", on);
        el.classList.toggle("just", s > 0 && s <= n && results[s - 1].pid === pid && !!results[s - 1].block);
        if (on) { used += byPid[pid].size; free[byPid[pid].block - 1] -= byPid[pid].size; }
      });
      document.querySelectorAll("#m-rows .mfreeval").forEach((el) => { el.textContent = "free " + free[+el.dataset.b] + " KB"; });
      results.forEach((x) => {
        const c = g("mc-" + x.pid);
        const st = released.has(x.pid) ? "released" : placed.has(x.pid) ? "placed" : failed.has(x.pid) ? "failed" : "pending";
        c.className = "mchip " + st;
        c.querySelector("em").textContent = st === "placed" ? " → B" + x.block : st === "failed" ? " ✕" : st === "released" ? " freed" : "";
      });
      const pct = Math.round((used / totalMem) * 1000) / 10;
      g("m-meter-fill").style.width = pct + "%";
      g("m-meter-num").textContent = pct + "%";

      let text, bad = false;
      if (s === 0) text = `Ready: ${names[r.algorithm]} places each process in ${why[r.algorithm]}.`;
      else if (s <= n) {
        const x = results[s - 1];
        if (x.block) text = `${x.pid} (${x.size} KB) → Block ${x.block}: ${why[r.algorithm]}.`;
        else { text = `${x.pid} (${x.size} KB) can't be placed: no block has enough free space.`; bad = true; }
      } else {
        const x = byPid[rel[s - n - 1]];
        text = `Deallocating ${x.pid}: ${x.size} KB returned to Block ${x.block}.`;
      }
      if (s === total && s > 0) text += ` Finished, ${pct}% of memory in use.`;
      const cap = g("m-cap");
      cap.textContent = text;
      cap.classList.toggle("bad", bad);
      if (s !== last) { retrigger(cap, bad ? "shake" : "slide"); last = s; }
    });
  };

  /* ------------------------------------------------ disk */
  window.diskAnimMarkup = () => `
    <div class="anim" id="d-anim">
      <div class="anim-top">
        <div class="cpu-chip busy" style="--c:#4f8cff"><span class="lbl">Head at</span><b id="d-pos">0</b></div>
        <div class="clock"><span class="lbl">Last seek</span><b id="d-move">0</b></div>
        <div class="clock"><span class="lbl">Total movement</span><b id="d-total">0</b></div>
        <div class="rq"><span class="lbl">Serviced</span><div id="d-order" class="queue"></div></div>
      </div>
      <div class="gantt-wrap"><svg id="d-svg" class="dsvg"></svg></div>
      ${controlsHTML("d")}
    </div>`;

  window.startDiskAnim = (r, maxCyl) => {
    const path = r.path, moves = r.moves, n = moves.length;
    const W = 1000, padL = 30, span = 940;
    const x = (c) => padL + (c / maxCyl) * span;
    const rowH = Math.max(14, Math.min(34, 260 / Math.max(1, n)));
    const top = 124, H = top + n * rowH + 30;
    const labelled = new Set(path).size <= 24;
    const firstVisit = {};
    path.forEach((c, i) => { if (i > 0 && !(c in firstVisit)) firstVisit[c] = i; });

    let svg = `<line class="dtrack" x1="${padL}" y1="46" x2="${padL + span}" y2="46"/>
      <text class="dtxt" x="${padL}" y="96">0</text>
      <text class="dtxt" x="${padL + span}" y="96" text-anchor="end">${maxCyl}</text>
      <text class="dtxt dim" x="${padL + span / 2}" y="108" text-anchor="middle">seek path (time runs downward)</text>`;
    Object.keys(firstVisit).forEach((c) => {
      svg += `<g class="dmark" data-c="${c}"><circle cx="${x(+c)}" cy="46" r="6"/>${labelled ? `<text class="dtxt" x="${x(+c)}" y="72" text-anchor="middle">${c}</text>` : ""}</g>`;
    });
    for (let i = 0; i < n; i++) {
      const x1 = x(path[i]), y1 = top + i * rowH, x2 = x(path[i + 1]), y2 = top + (i + 1) * rowH;
      const len = Math.hypot(x2 - x1, y2 - y1) + 1;
      svg += `<line class="dseg" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="--len:${len}"/>`;
    }
    for (let i = 0; i <= n; i++) {
      const cx = x(path[i]), cy = top + i * rowH;
      svg += `<circle class="ddot" cx="${cx}" cy="${cy}" r="4"/>`;
      if (labelled) svg += `<text class="dtxt dlab" x="${cx + 8}" y="${cy + 4}">${path[i]}</text>`;
    }
    svg += `<g id="d-head" class="dhead" style="transform:translateX(${x(path[0])}px)"><circle cx="0" cy="46" r="11"/><path d="M0 60 L-7 74 L7 74 Z"/></g>`;
    const el = g("d-svg");
    el.setAttribute("viewBox", `0 0 ${W} ${H}`);
    el.innerHTML = svg;

    const segs = [...el.querySelectorAll(".dseg")], dots = [...el.querySelectorAll(".ddot")];
    const dlabs = [...el.querySelectorAll(".dlab")], marks = [...el.querySelectorAll(".dmark")];
    let last = -1;
    makePlayer("d", n, (s, speed) => {
      g("d-anim").style.setProperty("--dur", Math.min(600, SPEEDS[speed] * 0.85) + "ms");
      g("d-head").style.transform = `translateX(${x(path[s])}px)`;
      segs.forEach((e, i) => e.classList.toggle("on", i < s));
      dots.forEach((e, i) => e.classList.toggle("on", i <= s));
      dlabs.forEach((e, i) => e.classList.toggle("on", i <= s));
      marks.forEach((e) => e.classList.toggle("served", firstVisit[e.dataset.c] <= s));
      g("d-pos").textContent = path[s];
      g("d-move").textContent = s > 0 ? moves[s - 1] : 0;
      g("d-total").textContent = moves.slice(0, s).reduce((a, b) => a + b, 0);
      g("d-order").innerHTML = path.slice(1, s + 1).map((c, i) =>
        `<span class="qitem" style="--c:${COLORS[i % COLORS.length]}">${c}</span>`).join("") || `<span class="muted">none yet</span>`;
      if (s !== last) { retrigger(g("d-total").parentElement, "bump"); last = s; }
    });
  };

  /* ------------------------------------------------ comparison charts + counters */
  function bars(rows, o) {
    const vals = rows.map((r) => Number(r[o.valueKey]));
    const best = o.lowerBetter === false ? Math.max(...vals) : Math.min(...vals);
    const mx = Math.max(...vals, 1e-9);
    return `<div class="cchart"><h5>${o.title}</h5>` + rows.map((r, i) => {
      const isBest = vals[i] === best;
      return `<div class="crow${isBest ? " best" : ""}"><span class="cname">${r[o.nameKey]}</span>
        <div class="ctrack"><i data-w="${(vals[i] / mx) * 100}"></i></div>
        <span class="cval">${vals[i]}${o.unit || ""}${isBest ? " ★" : ""}</span></div>`;
    }).join("") + `</div>`;
  }
  function growBars(root) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      root.querySelectorAll(".ctrack i").forEach((e) => (e.style.width = e.dataset.w + "%"));
    }));
  }
  function countUp(el, to, ms) {
    ms = ms || 700;
    const from = Number(el.textContent) || 0;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !isFinite(to) || from === to) { el.textContent = to; return; }
    const t0 = performance.now();
    (function f(now) {
      const p = Math.min(1, (now - t0) / ms);
      el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(f);
    })(t0);
  }
  window.FX = { bars, growBars, countUp };
})();
