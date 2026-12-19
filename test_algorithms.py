"""Run: python3 test_algorithms.py   (or: pytest)"""
import algorithms as alg

PROCS = [
    {"pid": "P1", "idx": 0, "arrival": 0, "burst": 5, "priority": 2},
    {"pid": "P2", "idx": 1, "arrival": 1, "burst": 3, "priority": 1},
    {"pid": "P3", "idx": 2, "arrival": 2, "burst": 8, "priority": 3},
    {"pid": "P4", "idx": 3, "arrival": 3, "burst": 6, "priority": 2},
]


def test_fcfs():
    r = alg.schedule("fcfs", PROCS)
    assert r["averages"] == {"avg_waiting": 5.75, "avg_turnaround": 11.25}


def test_sjf():
    r = alg.schedule("sjf", PROCS)
    assert r["averages"]["avg_waiting"] == 5.25
    assert [g["pid"] for g in r["gantt"]] == ["P1", "P2", "P4", "P3"]


def test_priority_and_rr_are_consistent():
    for algo in ("priority", "rr"):
        r = alg.schedule(algo, PROCS, quantum=2)
        busy = sum(g["end"] - g["start"] for g in r["gantt"] if g["pid"] != "Idle")
        assert busy == sum(p["burst"] for p in PROCS)
        assert all(p["waiting"] >= 0 for p in r["processes"])


def test_idle_gap():
    r = alg.schedule("fcfs", [{"pid": "P1", "idx": 0, "arrival": 4, "burst": 2, "priority": 0}])
    assert r["gantt"][0]["pid"] == "Idle" and r["gantt"][0]["end"] == 4


def test_memory_classic():
    blocks, sizes = [100, 500, 200, 300, 600], [212, 417, 112, 426]
    first = [x["block"] for x in alg.allocate("first", blocks, sizes)["results"]]
    best = [x["block"] for x in alg.allocate("best", blocks, sizes)["results"]]
    worst = [x["block"] for x in alg.allocate("worst", blocks, sizes)["results"]]
    assert first == [2, 5, 2, None]
    assert best == [4, 2, 3, 5]
    assert worst == [5, 2, 5, None]


def test_memory_release():
    r = alg.allocate("best", [100, 500, 200, 300, 600], [212, 417, 112, 426], {"P1"})
    assert r["after_release"]["blocks"][3]["free"] == 300


def test_disk_classic():
    reqs = [98, 183, 37, 122, 14, 124, 65, 67]
    assert alg.disk_schedule("fcfs", reqs, 53)["total_movement"] == 640
    assert alg.disk_schedule("sstf", reqs, 53)["total_movement"] == 236
    assert alg.disk_schedule("scan", reqs, 53, 199, "up")["total_movement"] == 331


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("PASS", name)
