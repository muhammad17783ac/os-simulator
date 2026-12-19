const $ = (id) => document.getElementById(id);
const COLORS = ["#4f8cff", "#34c38f", "#f1b44c", "#f46a6a", "#a78bfa", "#2dd4bf", "#fb923c", "#ec4899"];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function post(url, data, errId) {
  $(errId).textContent = "";
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    if (r.status === 401) { location.href = "/login"; return null; }
    const j = await r.json();
    if (!r.ok) { $(errId).textContent = j.error || "Request failed"; return null; }
    refreshStats();
    return j;
  } catch (e) {
    $(errId).textContent = "Could not reach the server.";
    return null;
  }
}

async function refreshStats() {
  try {
    const s = await (await fetch("/api/stats")).json();
    FX.countUp($("s-users"), s.users); FX.countUp($("s-total"), s.total); FX.countUp($("s-mine"), s.mine);
  } catch (e) {}
}

async function loadHistory() {
  const rows = await (await fetch("/api/history")).json();
  $("hist-table").querySelector("tbody").innerHTML = rows.length
    ? rows.map((r) => `<tr><td>${r.id}</td><td>${esc(r.module)}</td><td>${esc(r.algorithm.toUpperCase())}</td><td>${esc(r.summary)}</td><td>${esc(r.created_at)}</td></tr>`).join("")
    : `<tr><td colspan="5" class="muted">No simulations yet.</td></tr>`;
}

function table(headers, rows) {
  return `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>` +
    rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") + "</tbody></table>";
}

// ---- tabs
document.querySelectorAll(".tab").forEach((t) => t.onclick = () => {
  document.querySelectorAll(".tab, .panel").forEach((e) => e.classList.remove("active"));
  t.classList.add("active"); $(t.dataset.p).classList.add("active");
  if (t.dataset.p === "hist") loadHistory();
});

// ---- CPU
const tbody = $("cpu-table").querySelector("tbody");
function addProc(a = 0, b = 1, p = 0) {
  const tr = document.createElement("tr");
  tr.innerHTML = `<td class="pid"></td><td><input type="number" min="0" value="${a}"></td><td><input type="number" min="1" value="${b}"></td><td><input type="number" value="${p}"></td><td><button class="btn alt">✕</button></td>`;
  tr.querySelector("button").onclick = () => { tr.remove(); renumber(); };
  tbody.appendChild(tr); renumber();
}
function renumber() { [...tbody.rows].forEach((r, i) => r.querySelector(".pid").textContent = "P" + (i + 1)); }
function cpuInput() {
  return {
    algorithm: $("cpu-algo").value, quantum: $("cpu-q").value,
    processes: [...tbody.rows].map((r) => { const i = r.querySelectorAll("input"); return { arrival: i[0].value, burst: i[1].value, priority: i[2].value }; }),
  };
}
$("cpu-add").onclick = () => addProc();
$("cpu-sample").onclick = () => { tbody.innerHTML = ""; [[0, 5, 2], [1, 3, 1], [2, 8, 3], [3, 6, 2]].forEach((p) => addProc(...p)); };
$("cpu-sample").click();

$("cpu-run").onclick = async () => {
  const r = await post("/api/cpu", cpuInput(), "cpu-err"); if (!r) return;
  const colorOf = {}; r.processes.forEach((p, i) => colorOf[p.pid] = COLORS[i % COLORS.length]);
  $("cpu-out").innerHTML = `<h4>Live simulation</h4>${animMarkup()}<h4>Results</h4>` +
    table(["PID", "Arrival", "Burst", "Priority", "Completion", "Turnaround", "Waiting"],
      r.processes.map((p) => [p.pid, p.arrival, p.burst, p.priority, p.completion, p.turnaround, p.waiting])) +
    `<p><b>Average waiting time:</b> ${r.averages.avg_waiting} &nbsp; <b>Average turnaround time:</b> ${r.averages.avg_turnaround}</p>`;
  startAnim(r, colorOf);
};
$("cpu-cmp").onclick = async () => {
  const r = await post("/api/cpu/compare", cpuInput(), "cpu-err"); if (!r) return;
  stopAnim();
  $("cpu-out").innerHTML = "<h4>Algorithm comparison</h4><div class=\"cgrid\">" +
    FX.bars(r, { nameKey: "algorithm", valueKey: "avg_waiting", title: "Average waiting time" }) +
    FX.bars(r, { nameKey: "algorithm", valueKey: "avg_turnaround", title: "Average turnaround time" }) + "</div>" +
    table(["Algorithm", "Avg waiting", "Avg turnaround"], r.map((x) => [x.algorithm, x.avg_waiting, x.avg_turnaround])) +
    `<p class="muted">★ = best (lowest) value</p>`;
  FX.growBars($("cpu-out"));
};

// ---- Memory
function memView(blocks) {
  return `<div class="mem">` + blocks.map((b) => {
    const ps = b.allocations.map((a) => `<div class="p" style="background:${COLORS[(parseInt(a.pid.slice(1)) - 1) % COLORS.length]}">${a.pid} · ${a.size} KB</div>`).join("");
    return `<div class="blk"><h5>Block ${b.index} · ${b.size} KB</h5>${ps}<div class="free">Free: ${b.free} KB</div></div>`;
  }).join("") + `</div>`;
}
function memInput() { return { algorithm: $("mem-algo").value, blocks: $("mem-blocks").value, processes: $("mem-procs").value, release: $("mem-rel").value }; }
$("mem-run").onclick = async () => {
  const r = await post("/api/memory", memInput(), "mem-err"); if (!r) return;
  const s = r.stats;
  $("mem-out").innerHTML = `<h4>Live allocation</h4>${memAnimMarkup()}<h4>Results</h4>` +
    table(["Process", "Size", "Placed in block"], r.results.map((x) => [x.pid, x.size, x.block ?? "Not allocated"])) +
    `<p><b>Utilization:</b> ${s.utilization}% &nbsp; <b>Total free:</b> ${s.total_free} KB &nbsp; <b>Largest free:</b> ${s.largest_free} KB</p>` +
    (r.after_release ? `<p class="muted">Deallocated ${r.after_release.released.join(", ")}: after-release utilization is ${r.after_release.stats.utilization}%.</p>` : "");
  startMemAnim(r);
};
$("mem-cmp").onclick = async () => {
  const r = await post("/api/memory/compare", memInput(), "mem-err"); if (!r) return;
  stopFX();
  $("mem-out").innerHTML = "<h4>Strategy comparison</h4><div class=\"cgrid\">" +
    FX.bars(r, { nameKey: "algorithm", valueKey: "utilization", title: "Memory utilization", unit: "%", lowerBetter: false }) +
    FX.bars(r, { nameKey: "algorithm", valueKey: "largest_free", title: "Largest free block (KB)", lowerBetter: false }) + "</div>" +
    table(["Strategy", "Utilization %", "Allocated", "Unallocated", "Largest free block"], r.map((x) => [x.algorithm, x.utilization, x.allocated, x.unallocated, x.largest_free])) +
    `<p class="muted">★ = best (highest) value</p>`;
  FX.growBars($("mem-out"));
};

// ---- Disk
function diskInput() {
  return { algorithm: $("disk-algo").value, requests: $("disk-reqs").value, head: $("disk-head").value, max_cylinder: $("disk-max").value, direction: $("disk-dir").value };
}
function drawPath(canvas, path, max) {
  const w = canvas.width = 1000, h = canvas.height = 220, pad = 30, ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  const x = (c) => pad + (c / max) * (w - 2 * pad);
  const y = (i) => pad + (i / Math.max(1, path.length - 1)) * (h - 2 * pad);
  ctx.strokeStyle = "#27314a"; ctx.beginPath(); ctx.moveTo(pad, pad - 10); ctx.lineTo(w - pad, pad - 10); ctx.stroke();
  ctx.strokeStyle = "#4f8cff"; ctx.lineWidth = 2; ctx.beginPath();
  path.forEach((c, i) => i ? ctx.lineTo(x(c), y(i)) : ctx.moveTo(x(c), y(i))); ctx.stroke();
  ctx.fillStyle = "#e6ebf5"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
  path.forEach((c, i) => { ctx.beginPath(); ctx.arc(x(c), y(i), 3.5, 0, 7); ctx.fill(); ctx.fillText(c, x(c), y(i) - 8); });
}
$("disk-run").onclick = async () => {
  const r = await post("/api/disk", diskInput(), "disk-err"); if (!r) return;
  $("disk-out").innerHTML = `<h4>Live head movement</h4>${diskAnimMarkup()}<h4>Results</h4>` +
    `<p><b>Service order:</b> ${r.path.join(" → ")}</p><p><b>Seek distances:</b> ${r.moves.join(" + ")} = <b>${r.total_movement}</b> cylinders</p>`;
  startDiskAnim(r, parseInt($("disk-max").value));
};
$("disk-cmp").onclick = async () => {
  const r = await post("/api/disk/compare", diskInput(), "disk-err"); if (!r) return;
  stopFX();
  $("disk-out").innerHTML = "<h4>Algorithm comparison</h4><div class=\"cgrid\">" +
    FX.bars(r, { nameKey: "algorithm", valueKey: "total_movement", title: "Total head movement (cylinders)" }) + "</div>" +
    table(["Algorithm", "Total head movement"], r.map((x) => [x.algorithm, x.total_movement])) +
    `<p class="muted">★ = best (lowest) value</p>`;
  FX.growBars($("disk-out"));
};

refreshStats();
