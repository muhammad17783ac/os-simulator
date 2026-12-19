"""OS algorithms: CPU scheduling, memory allocation, disk scheduling."""
from collections import deque


# ---------------------------------------------------------------- CPU
def _add(gantt, pid, start, end):
    """Append a Gantt segment, merging with the previous one if contiguous."""
    if end <= start:
        return
    if gantt and gantt[-1]["pid"] == pid and gantt[-1]["end"] == start:
        gantt[-1]["end"] = end
    else:
        gantt.append({"pid": pid, "start": start, "end": end})


def _non_preemptive(procs, pick):
    pending = list(procs)
    time, gantt, completion = 0, [], {}
    while pending:
        ready = [p for p in pending if p["arrival"] <= time]
        if not ready:
            nxt = min(p["arrival"] for p in pending)
            _add(gantt, "Idle", time, nxt)
            time = nxt
            continue
        p = min(ready, key=pick)
        _add(gantt, p["pid"], time, time + p["burst"])
        time += p["burst"]
        completion[p["pid"]] = time
        pending.remove(p)
    return gantt, completion


def _round_robin(procs, quantum):
    procs = sorted(procs, key=lambda p: (p["arrival"], p["idx"]))
    remaining = {p["pid"]: p["burst"] for p in procs}
    queue, gantt, completion = deque(), [], {}
    i, n, time = 0, len(procs), 0
    while len(completion) < n:
        while i < n and procs[i]["arrival"] <= time:
            queue.append(procs[i])
            i += 1
        if not queue:
            nxt = procs[i]["arrival"]
            _add(gantt, "Idle", time, nxt)
            time = nxt
            continue
        p = queue.popleft()
        run = min(quantum, remaining[p["pid"]])
        _add(gantt, p["pid"], time, time + run)
        time += run
        remaining[p["pid"]] -= run
        while i < n and procs[i]["arrival"] <= time:  # arrivals go before re-queued process
            queue.append(procs[i])
            i += 1
        if remaining[p["pid"]] > 0:
            queue.append(p)
        else:
            completion[p["pid"]] = time
    return gantt, completion


def schedule(algo, procs, quantum=2):
    """procs: list of dicts with pid, idx, arrival, burst, priority (lower = higher priority)."""
    if algo == "fcfs":
        gantt, comp = _non_preemptive(procs, lambda p: (p["arrival"], p["idx"]))
    elif algo == "sjf":
        gantt, comp = _non_preemptive(procs, lambda p: (p["burst"], p["arrival"], p["idx"]))
    elif algo == "priority":
        gantt, comp = _non_preemptive(procs, lambda p: (p["priority"], p["arrival"], p["idx"]))
    elif algo == "rr":
        gantt, comp = _round_robin(procs, quantum)
    else:
        raise ValueError("Unknown CPU algorithm")
    rows = []
    for p in procs:
        ct = comp[p["pid"]]
        tat = ct - p["arrival"]
        rows.append({**p, "completion": ct, "turnaround": tat, "waiting": tat - p["burst"]})
    n = len(rows)
    return {
        "algorithm": algo,
        "gantt": gantt,
        "processes": rows,
        "averages": {
            "avg_waiting": round(sum(r["waiting"] for r in rows) / n, 2),
            "avg_turnaround": round(sum(r["turnaround"] for r in rows) / n, 2),
        },
    }


# ------------------------------------------------------------- Memory
def _view(blocks, allocs, free):
    return [{"index": i + 1, "size": blocks[i], "allocations": list(allocs[i]), "free": free[i]}
            for i in range(len(blocks))]


def _stats(blocks, free, results):
    total = sum(blocks)
    used = total - sum(free)
    return {
        "utilization": round(used / total * 100, 1),
        "total_free": sum(free),
        "largest_free": max(free),
        "allocated": sum(1 for r in results if r["block"]),
        "unallocated": [r["pid"] for r in results if r["block"] is None],
    }


def allocate(strategy, blocks, sizes, release=()):
    """First / Best / Worst fit. Blocks are split: leftover space stays usable."""
    if strategy not in ("first", "best", "worst"):
        raise ValueError("Unknown memory strategy")
    free = list(blocks)
    allocs = [[] for _ in blocks]
    results = []
    for i, size in enumerate(sizes):
        pid = f"P{i + 1}"
        cands = [j for j, f in enumerate(free) if f >= size]
        if not cands:
            results.append({"pid": pid, "size": size, "block": None})
            continue
        if strategy == "first":
            j = cands[0]
        elif strategy == "best":
            j = min(cands, key=lambda k: (free[k], k))
        else:
            j = max(cands, key=lambda k: (free[k], -k))
        free[j] -= size
        allocs[j].append({"pid": pid, "size": size})
        results.append({"pid": pid, "size": size, "block": j + 1})
    out = {
        "algorithm": strategy,
        "blocks": _view(blocks, allocs, free),
        "results": results,
        "stats": _stats(blocks, free, results),
        "after_release": None,
    }
    if release:
        for j in range(len(blocks)):
            keep = []
            for a in allocs[j]:
                if a["pid"] in release:
                    free[j] += a["size"]
                else:
                    keep.append(a)
            allocs[j] = keep
        out["after_release"] = {
            "released": sorted(release),
            "blocks": _view(blocks, allocs, free),
            "stats": _stats(blocks, free, results),
        }
    return out


# --------------------------------------------------------------- Disk
def disk_schedule(algo, requests, head, max_cyl=199, direction="up"):
    if algo == "fcfs":
        path = [head] + list(requests)
    elif algo == "sstf":
        pending, cur, path = list(requests), head, [head]
        while pending:
            nxt = min(pending, key=lambda r: (abs(r - cur), r))
            path.append(nxt)
            pending.remove(nxt)
            cur = nxt
    elif algo == "scan":
        up = sorted(r for r in requests if r >= head)
        down = sorted((r for r in requests if r < head), reverse=True)
        if direction == "up":
            path = [head] + up + [max_cyl] + down
        else:
            down = sorted((r for r in requests if r <= head), reverse=True)
            up = sorted(r for r in requests if r > head)
            path = [head] + down + [0] + up
    else:
        raise ValueError("Unknown disk algorithm")
    clean = [path[0]]
    for p in path[1:]:
        if p != clean[-1]:
            clean.append(p)
    moves = [abs(a - b) for a, b in zip(clean, clean[1:])]
    return {
        "algorithm": algo,
        "path": clean,
        "moves": moves,
        "total_movement": sum(moves),
        "direction": direction if algo == "scan" else None,
    }
