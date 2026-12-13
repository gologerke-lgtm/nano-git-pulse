#!/usr/bin/env node
const http = require("node:http");
const path = require("node:path");
const { scanWorkspace } = require("./auditor");

const args = process.argv.slice(2);
const cmd = args[0] || "serve";
const targetDir = path.resolve(args[1] || process.env.HOME || ".");
const port = Number(process.env.PORT || 4800);

const UI_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NanoGitPulse — Multi-Repo Workspace Auditor</title>
  <style>
    :root { --bg: #0f172a; --card: #1e293b; --accent: #38bdf8; --ok: #10b981; --warn: #f59e0b; --text: #f8fafc; --muted: #94a3b8; }
    * { box-sizing: border-box; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    body { margin: 0; background: var(--bg); color: var(--text); padding: 20px; max-width: 1060px; margin-inline: auto; }
    header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 10px; }
    h1 { margin: 0; font-size: 1.25rem; color: var(--accent); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .card { background: var(--card); border: 1px solid #334155; border-radius: 12px; padding: 14px; }
    .label { font-size: 0.7rem; color: var(--muted); text-transform: uppercase; }
    .val { font-size: 1.3rem; font-weight: 700; margin-top: 4px; color: var(--ok); }
    .bar { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
    input, button { padding: 8px 12px; border-radius: 8px; border: 1px solid #334155; background: var(--card); color: var(--text); font-size: 0.85rem; }
    input { flex: 1; min-width: 220px; }
    button { background: var(--accent); color: #082f49; font-weight: 700; border: none; cursor: pointer; }
    table { width: 100%; border-collapse: collapse; background: var(--card); border-radius: 12px; overflow: hidden; }
    th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #334155; font-size: 0.82rem; }
    th { background: #020617; color: var(--muted); text-transform: uppercase; font-size: 0.72rem; }
    .badge { padding: 2px 7px; border-radius: 6px; font-weight: 700; font-size: 0.72rem; }
    .clean { background: #064e3b; color: #6ee7b7; }
    .dirty { background: #78350f; color: #fcd34d; }
  </style>
</head>
<body>
  <header>
    <h1>NanoGitPulse</h1>
    <span id="scanRoot" style="font-size:0.8rem;color:var(--muted);">Loading workspace...</span>
  </header>

  <div class="grid">
    <div class="card"><div class="label">Total Git Repos</div><div class="val" id="totalRepos">-</div></div>
    <div class="card"><div class="label">Clean Trees</div><div class="val" id="cleanCount">-</div></div>
    <div class="card"><div class="label">Uncommitted Changes</div><div class="val" id="dirtyCount" style="color:var(--warn);">-</div></div>
    <div class="card"><div class="label">7-Day Commits</div><div class="val" id="commits7d">-</div></div>
  </div>

  <div class="bar">
    <input id="filterBox" placeholder="Filter repositories by name or commit..." oninput="renderRows()" />
    <button onclick="loadData()">Refresh Scan</button>
  </div>

  <table>
    <thead>
      <tr><th>Repository</th><th>Branch</th><th>Status</th><th>7d Commits</th><th>Latest Commit</th></tr>
    </thead>
    <tbody id="repoBody"></tbody>
  </table>

  <script>
    let allRepos = [];
    function esc(s) { return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }

    async function loadData() {
      const data = await fetch("/api/repos").then(r => r.json());
      document.getElementById("scanRoot").textContent = "Workspace: " + data.scannedDir;
      document.getElementById("totalRepos").textContent = data.totalRepos;
      document.getElementById("cleanCount").textContent = data.cleanCount;
      document.getElementById("dirtyCount").textContent = data.dirtyCount;
      document.getElementById("commits7d").textContent = data.commits7dTotal;
      allRepos = data.repos;
      renderRows();
    }

    function renderRows() {
      const q = document.getElementById("filterBox").value.trim().toLowerCase();
      const filtered = allRepos.filter(r => !q || r.name.toLowerCase().includes(q) || r.lastCommit.subject.toLowerCase().includes(q));
      document.getElementById("repoBody").innerHTML = filtered.map(r => {
        const status = r.clean
          ? '<span class="badge clean">CLEAN</span>'
          : '<span class="badge dirty">' + r.dirtyFiles + ' MODIFIED</span>';
        const unpushed = r.unpushed > 0 ? ' <span class="badge dirty">+' + r.unpushed + ' unpushed</span>' : '';
        return '<tr><td><strong>' + esc(r.name) + '</strong></td><td>' + esc(r.branch) + '</td><td>' + status + unpushed + '</td><td>' + r.commits7d + '</td><td><code>' + esc(r.lastCommit.hash) + '</code> ' + esc(r.lastCommit.subject) + ' <span style="color:var(--muted);">(' + esc(r.lastCommit.relTime) + ')</span></td></tr>';
      }).join("");
    }

    loadData();
  </script>
</body>
</html>`;

if (cmd === "scan") {
  const summary = scanWorkspace(targetDir);
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(UI_HTML);
  }
  if (req.method === "GET" && url.pathname === "/api/repos") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(scanWorkspace(targetDir)));
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(port, () => console.log(`NanoGitPulse running on http://localhost:${port} (scanning ${targetDir})`));
