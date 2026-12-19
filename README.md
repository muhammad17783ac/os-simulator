# OS Resource Management & Process Scheduling Server

Operating Systems group project. A Flask client-server web app that simulates CPU scheduling, memory allocation and disk scheduling with live animations. Users register, log in and run simulations in the browser, and their history is stored in SQLite.

**Live site:** https://muhammad17783.pythonanywhere.com

## Group members
Muhammad Abdullah, Shees Khan, Hassan Javaid, Natasha Dawood, Sana Abdul Hameed Chaudhary

## Features
| Module | Algorithms | Output |
|---|---|---|
| CPU scheduling | FCFS, SJF, Round Robin, Priority | Live animation, Gantt chart, waiting and turnaround time |
| Memory management | First Fit, Best Fit, Worst Fit | Animated block view, deallocation, utilization |
| Disk scheduling | FCFS, SSTF, SCAN | Animated head path, total seek distance |
| Server | REST API, login and registration, SQLite | History and usage statistics |

Every module has a **Compare all** button that runs every algorithm on the same input and shows animated bar charts.

## Run locally
```bash
pip install -r requirements.txt
python app.py            # http://localhost:5000
python test_algorithms.py
```
Accounts are stored per database, so an account made locally does not exist on the live site.

## Contribute (group members)
```bash
git clone https://github.com/muhammad17783ac/os-simulator.git
git pull                 # before you start
git add . && git commit -m "what changed"
git push
```

## Deployment
The live site runs on the free plan of **PythonAnywhere**: the repo is cloned into a virtual environment and served through a WSGI file.

To update the live site after a push, open a Bash console on PythonAnywhere and run:
```bash
cd os-simulator && git pull
```
Then click **Reload** on the Web tab.

`render.yaml` is included for deploying on Render instead (New → Blueprint → connect this repo). Render asks for a card to verify identity.

## Structure
```
app.py              Flask server, auth, REST API, SQLite
algorithms.py       CPU, memory and disk algorithms
templates/          base, login/register, dashboard
static/             style.css, dashboard.js, animation.js, fx.js
test_algorithms.py  textbook-value tests
render.yaml         Render deployment config
```

## API (login required)
`POST /api/cpu` · `/api/cpu/compare` · `/api/memory` · `/api/memory/compare` · `/api/disk` · `/api/disk/compare` · `GET /api/history` · `/api/stats` · `/health`
