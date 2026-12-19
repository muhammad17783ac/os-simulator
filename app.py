"""OS Resource Management & Process Scheduling Server (Flask + SQLite)."""
import json
import os
import re
import sqlite3
from functools import wraps

from flask import (Flask, flash, g, jsonify, redirect, render_template,
                   request, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash

import algorithms as alg

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-only-change-me")
DB_PATH = os.environ.get("DB_PATH", os.path.join(app.instance_path, "os_sim.db"))

CPU_ALGOS = ("fcfs", "sjf", "rr", "priority")
MEM_ALGOS = ("first", "best", "worst")
DISK_ALGOS = ("fcfs", "sstf", "scan")


# ------------------------------------------------------------ database
def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    os.makedirs(os.path.dirname(DB_PATH) or ".", exist_ok=True)
    with sqlite3.connect(DB_PATH) as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS simulations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                module TEXT NOT NULL,
                algorithm TEXT NOT NULL,
                summary TEXT,
                input_json TEXT,
                result_json TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            );
        """)


init_db()


def save_simulation(module, algo, data, result, summary):
    db = get_db()
    db.execute(
        "INSERT INTO simulations (user_id, module, algorithm, summary, input_json, result_json)"
        " VALUES (?,?,?,?,?,?)",
        (session["user_id"], module, algo, summary, json.dumps(data), json.dumps(result)),
    )
    db.commit()


# ---------------------------------------------------------------- auth
def login_required(fn):
    @wraps(fn)
    def wrapper(*a, **k):
        if "user_id" not in session:
            return redirect(url_for("login"))
        return fn(*a, **k)
    return wrapper


@app.get("/")
def index():
    return redirect(url_for("dashboard" if "user_id" in session else "login"))


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        if not re.fullmatch(r"\w{3,20}", username):
            flash("Username must be 3-20 letters, numbers or underscores.", "error")
        elif len(password) < 6:
            flash("Password must be at least 6 characters.", "error")
        else:
            try:
                db = get_db()
                db.execute("INSERT INTO users (username, password_hash) VALUES (?,?)",
                           (username, generate_password_hash(password)))
                db.commit()
                flash("Account created. Please log in.", "ok")
                return redirect(url_for("login"))
            except sqlite3.IntegrityError:
                flash("That username is already taken.", "error")
    return render_template("auth.html", mode="register")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        user = get_db().execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        if user and check_password_hash(user["password_hash"], request.form.get("password", "")):
            session.clear()
            session["user_id"], session["username"] = user["id"], user["username"]
            return redirect(url_for("dashboard"))
        flash("Invalid username or password.", "error")
    return render_template("auth.html", mode="login")


@app.get("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


@app.get("/dashboard")
@login_required
def dashboard():
    return render_template("dashboard.html")


@app.get("/health")
def health():
    return jsonify(status="ok")


# ------------------------------------------------------------- helpers
def api(fn):
    @wraps(fn)
    def wrapper(*a, **k):
        if "user_id" not in session:
            return jsonify(error="Please log in first."), 401
        try:
            return fn(*a, **k)
        except (ValueError, KeyError, TypeError, AttributeError) as e:
            return jsonify(error=str(e) or "Invalid input"), 400
    return wrapper


def to_int(v, name, lo=None, hi=None):
    try:
        n = int(str(v).strip())
    except ValueError:
        raise ValueError(f"{name} must be a whole number")
    if lo is not None and n < lo:
        raise ValueError(f"{name} must be at least {lo}")
    if hi is not None and n > hi:
        raise ValueError(f"{name} must be at most {hi}")
    return n


def to_list(v, name, lo, hi=None, maxlen=50):
    if isinstance(v, str):
        v = [x for x in v.replace(" ", "").split(",") if x]
    if not v or len(v) > maxlen:
        raise ValueError(f"{name}: enter 1 to {maxlen} comma-separated numbers")
    return [to_int(x, name, lo, hi) for x in v]


def body():
    d = request.get_json(silent=True)
    if not isinstance(d, dict):
        raise ValueError("Invalid request body")
    return d


# ----------------------------------------------------------------- CPU
def parse_cpu(d):
    raw = d.get("processes") or []
    if not 1 <= len(raw) <= 20:
        raise ValueError("Add between 1 and 20 processes")
    procs = []
    for i, p in enumerate(raw):
        pid = f"P{i + 1}"
        procs.append({
            "pid": pid, "idx": i,
            "arrival": to_int(p.get("arrival"), f"{pid} arrival time", 0, 1000),
            "burst": to_int(p.get("burst"), f"{pid} burst time", 1, 1000),
            "priority": to_int(p.get("priority", 0), f"{pid} priority", -100, 100),
        })
    return procs, to_int(d.get("quantum", 2), "Time quantum", 1, 100)


@app.post("/api/cpu")
@api
def api_cpu():
    d = body()
    algo = d.get("algorithm")
    if algo not in CPU_ALGOS:
        raise ValueError("Unknown algorithm")
    procs, q = parse_cpu(d)
    res = alg.schedule(algo, procs, q)
    a = res["averages"]
    save_simulation("cpu", algo, d, res, f"Avg waiting {a['avg_waiting']}, avg turnaround {a['avg_turnaround']}")
    return jsonify(res)


@app.post("/api/cpu/compare")
@api
def api_cpu_compare():
    procs, q = parse_cpu(body())
    return jsonify([{"algorithm": a.upper(), **alg.schedule(a, procs, q)["averages"]} for a in CPU_ALGOS])


# -------------------------------------------------------------- Memory
def parse_mem(d):
    blocks = to_list(d.get("blocks"), "Memory blocks", 1, 100000, 20)
    sizes = to_list(d.get("processes"), "Process sizes", 1, 100000, 20)
    release = set()
    raw = d.get("release", "")
    for tok in str(raw).replace(" ", "").upper().split(","):
        if not tok:
            continue
        m = re.fullmatch(r"P(\d+)", tok)
        if not m or not 1 <= int(m.group(1)) <= len(sizes):
            raise ValueError(f"Cannot deallocate '{tok}': use names like P1,P2")
        release.add(tok)
    return blocks, sizes, release


@app.post("/api/memory")
@api
def api_memory():
    d = body()
    algo = d.get("algorithm")
    if algo not in MEM_ALGOS:
        raise ValueError("Unknown algorithm")
    blocks, sizes, release = parse_mem(d)
    res = alg.allocate(algo, blocks, sizes, release)
    s = res["stats"]
    save_simulation("memory", algo, d, res,
                    f"Utilization {s['utilization']}%, unallocated: {', '.join(s['unallocated']) or 'none'}")
    return jsonify(res)


@app.post("/api/memory/compare")
@api
def api_memory_compare():
    blocks, sizes, _ = parse_mem(body())
    rows = []
    for a in MEM_ALGOS:
        s = alg.allocate(a, blocks, sizes)["stats"]
        rows.append({"algorithm": a.title() + " Fit", "utilization": s["utilization"],
                     "allocated": s["allocated"], "unallocated": len(s["unallocated"]),
                     "largest_free": s["largest_free"]})
    return jsonify(rows)


# ---------------------------------------------------------------- Disk
def parse_disk(d):
    max_cyl = to_int(d.get("max_cylinder", 199), "Max cylinder", 1, 100000)
    reqs = to_list(d.get("requests"), "Requests", 0, max_cyl, 50)
    head = to_int(d.get("head"), "Head position", 0, max_cyl)
    direction = d.get("direction", "up")
    if direction not in ("up", "down"):
        raise ValueError("Direction must be up or down")
    return reqs, head, max_cyl, direction


@app.post("/api/disk")
@api
def api_disk():
    d = body()
    algo = d.get("algorithm")
    if algo not in DISK_ALGOS:
        raise ValueError("Unknown algorithm")
    reqs, head, mx, direction = parse_disk(d)
    res = alg.disk_schedule(algo, reqs, head, mx, direction)
    save_simulation("disk", algo, d, res, f"Total head movement {res['total_movement']}")
    return jsonify(res)


@app.post("/api/disk/compare")
@api
def api_disk_compare():
    reqs, head, mx, direction = parse_disk(body())
    return jsonify([{"algorithm": a.upper(),
                     "total_movement": alg.disk_schedule(a, reqs, head, mx, direction)["total_movement"]}
                    for a in DISK_ALGOS])


# ------------------------------------------------------ history / stats
@app.get("/api/history")
@api
def api_history():
    rows = get_db().execute(
        "SELECT id, module, algorithm, summary, created_at FROM simulations"
        " WHERE user_id = ? ORDER BY id DESC LIMIT 20", (session["user_id"],)).fetchall()
    return jsonify([dict(r) for r in rows])


@app.get("/api/stats")
@api
def api_stats():
    db = get_db()
    return jsonify(
        users=db.execute("SELECT COUNT(*) FROM users").fetchone()[0],
        total=db.execute("SELECT COUNT(*) FROM simulations").fetchone()[0],
        mine=db.execute("SELECT COUNT(*) FROM simulations WHERE user_id = ?",
                        (session["user_id"],)).fetchone()[0],
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=True)
