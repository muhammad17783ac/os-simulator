# OS Resource Management & Process Scheduling Server

Operating Systems group project. A Flask client-server web app that simulates CPU scheduling, memory allocation and disk scheduling. Users register, log in, run simulations in the browser, and their history is stored in SQLite.

## Features
| Module | Algorithms | Output |
|---|---|---|
| CPU scheduling | FCFS, SJF, Round Robin, Priority | Gantt chart, waiting and turnaround time |
| Memory management | First Fit, Best Fit, Worst Fit | Block view, utilization, deallocation |
| Disk scheduling | FCFS, SSTF, SCAN | Head-movement graph, total seek distance |
| Server | REST API, login/registration, SQLite | History and usage stats |

Every module has a **Compare all** button that runs every algorithm on the same input.

## Run locally
```bash
pip install -r requirements.txt
python app.py            # http://localhost:5000
python test_algorithms.py
```

## Push to GitHub
```bash
git init
git add .
git commit -m "OS resource management server"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/os-simulator.git
git push -u origin main
```
Group members: add them under the repo's Settings → Collaborators, then each runs `git clone`, works on a branch, and opens pull requests.

## Deploy on Render
1. Render.com → New → Blueprint → connect the GitHub repo (it reads `render.yaml`).
2. Deploy. The public URL appears when the build finishes.

Note: on Render's free plan the SQLite file resets on each redeploy. This is fine for a demo.

## Structure
```
app.py            Flask server, auth, REST API, SQLite
algorithms.py     CPU, memory and disk algorithms
templates/        base, login/register, dashboard
static/           style.css, dashboard.js
test_algorithms.py  textbook-value tests
render.yaml       Render deployment config
```

## API (login required)
`POST /api/cpu` · `/api/cpu/compare` · `/api/memory` · `/api/memory/compare` · `/api/disk` · `/api/disk/compare` · `GET /api/history` · `/api/stats` · `/health`
