/* Animated playback of a CPU scheduling result.
   Usage: animMarkup() -> HTML string, then startAnim(result, colorOf) once it is in the page. */
(function () {
  const g = (id) => document.getElementById(id);
  let timer = null;
  let state = null;

  const SPEEDS = [900, 520, 300, 150, 60];       // ms per frame, slow -> fast
  const SPEED_NAMES = ["0.5x", "1x", "2x", "4x", "10x"];

  window.stopAnim = function () {
    if (timer) clearInterval(timer);
    timer = null;
    state = null;
  };

  window.animMarkup = function () {
    return `
    <div class="anim">
      <div class="anim-top">
        <div class="cpu-chip" id="a-cpu"><span class="lbl">CPU</span><b id="a-run">Idle</b></div>
        <div class="clock"><span class="lbl">Time</span><b id="a-time">0</b></div>
        <div class="rq"><span class="lbl">Ready queue</span><div id="a-queue" class="queue"></div></div>
      </div>
      <div id="a-procs" class="aprocs"></div>
      <div class="gantt-wrap"><div class="gantt anim-gantt" id="a-gantt"></div></div>
      <div class="controls">
        <button class="btn" id="a-play">⏸ Pause</button>
        <button class="btn alt" id="a-step">⏭ Step</button>
        <button class="btn alt" id="a-end">⏩ Finish</button>
        <button class="btn alt" id="a-reset">↺ Restart</button>
        <label class="speed">Speed
          <input type="range" id="a-speed" min="0" max="4" step="1" value="1">
          <span id="a-speed-name">1x</span>
        </label>
      </div>
    </div>`;
  };

  window.startAnim = function (r, colorOf) {
    window.stopAnim();
    const procs = r.processes;
    const total = r.gantt[r.gantt.length - 1].end;
    const k = Math.max(1, Math.ceil(total / 300));      // time units per frame for long runs
    const run = [];                                      // run[t] = pid running during [t, t+1)
    r.gantt.forEach((s) => { for (let t = s.start; t < s.end; t++) run[t] = s.pid; });

    const cells = Math.ceil(total / k);
    const w = Math.max(10, Math.min(46, Math.floor(820 / cells)));
    const every = Math.ceil(30 / w);
    const colorFor = (pid) => (pid === "Idle" || !pid ? "#3a4258" : colorOf[pid]);

    g("a-gantt").innerHTML = Array.from({ length: cells }, (_, i) => {
      const t0 = i * k, pid = run[t0] || "Idle";
      const label = w >= 22 ? (pid === "Idle" ? "·" : pid) : "";
      const mark = i % every === 0 ? t0 : "";
      return `<div class="tick" style="width:${w}px;--c:${colorFor(pid)}"><span>${label}</span><small>${mark}</small></div>`;
    }).join("") + `<div class="tick-end"><small>${total}</small></div>`;

    g("a-procs").innerHTML = procs.map((p) => `
      <div class="ap" id="ap-${p.pid}" style="--c:${colorOf[p.pid]}">
        <b class="apid">${p.pid}</b>
        <span class="pill s-notarrived">Not arrived</span>
        <div class="bar"><i></i></div>
        <span class="rem">${p.burst} left</span>
      </div>`).join("");

    const tickEls = [...g("a-gantt").querySelectorAll(".tick")];
    state = { t: 0, playing: false, speed: Number(g("a-speed").value) };

    function render() {
      if (!g("a-time")) { window.stopAnim(); return; }  // page changed underneath us
      const t = state.t;
      const cur = t < total ? run[t] : null;
      g("a-time").textContent = t;

      const executed = {};
      procs.forEach((p) => (executed[p.pid] = 0));
      for (let i = 0; i < t; i++) if (run[i] && run[i] !== "Idle") executed[run[i]]++;

      const queue = [];
      procs.forEach((p) => {
        let st, cls;
        if (p.arrival > t) { st = "Not arrived"; cls = "s-notarrived"; }
        else if (p.completion <= t) { st = "Finished"; cls = "s-finished"; }
        else if (p.pid === cur) { st = "Running"; cls = "s-running"; }
        else { st = "Waiting"; cls = "s-waiting"; queue.push(p.pid); }
        const row = g("ap-" + p.pid);
        row.classList.toggle("is-running", p.pid === cur);
        const pill = row.querySelector(".pill");
        pill.className = "pill " + cls; pill.textContent = st;
        row.querySelector(".bar i").style.width = (executed[p.pid] / p.burst) * 100 + "%";
        row.querySelector(".rem").textContent = p.burst - executed[p.pid] + " left";
      });

      const chip = g("a-cpu"), label = g("a-run");
      if (cur && cur !== "Idle") { label.textContent = cur; chip.style.setProperty("--c", colorOf[cur]); chip.className = "cpu-chip busy"; }
      else { label.textContent = t >= total ? "Done" : "Idle"; chip.style.setProperty("--c", "#3a4258"); chip.className = "cpu-chip"; }

      g("a-queue").innerHTML = queue.length
        ? queue.map((pid) => `<span class="qitem" style="--c:${colorOf[pid]}">${pid}</span>`).join("")
        : `<span class="muted">empty</span>`;

      const now = Math.floor(t / k);
      tickEls.forEach((el, i) => {
        el.classList.toggle("done", i < now || t >= total);
        el.classList.toggle("now", i === now && t < total);
      });
      const wrap = g("a-gantt").parentElement;
      wrap.scrollLeft = Math.max(0, now * w - wrap.clientWidth / 2);

      const finished = t >= total;
      if (finished && state.playing) pause();
      g("a-play").textContent = state.playing ? "⏸ Pause" : finished ? "▶ Replay" : "▶ Play";
    }

    function advance() {
      if (state.t >= total) return;
      state.t = Math.min(total, state.t + k);
      render();
    }
    function play() {
      if (state.t >= total) state.t = 0;
      state.playing = true;
      if (timer) clearInterval(timer);
      timer = setInterval(advance, SPEEDS[state.speed]);
      render();
    }
    function pause() {
      state.playing = false;
      if (timer) clearInterval(timer);
      timer = null;
    }

    g("a-play").onclick = () => { state.playing ? (pause(), render()) : play(); };
    g("a-step").onclick = () => { pause(); advance(); };
    g("a-end").onclick = () => { pause(); state.t = total; render(); };
    g("a-reset").onclick = () => { pause(); state.t = 0; render(); play(); };
    g("a-speed").oninput = (e) => {
      state.speed = Number(e.target.value);
      g("a-speed-name").textContent = SPEED_NAMES[state.speed];
      if (state.playing) play();
    };

    render();
    play();
  };
})();
