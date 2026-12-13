const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function runGit(repoDir, args) {
  try {
    return execFileSync("git", args, {
      cwd: repoDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  } catch {
    return "";
  }
}

function inspectRepo(repoDir) {
  const branch = runGit(repoDir, ["rev-parse", "--abbrev-ref", "HEAD"]) || "unknown";
  const statusRaw = runGit(repoDir, ["status", "--porcelain"]);
  const dirtyFiles = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean).length : 0;

  const lastRaw = runGit(repoDir, ["log", "-1", "--format=%h|%s|%cr|%ct"]);
  const [hash = "", subject = "No commits", relTime = "", ts = "0"] = lastRaw.split("|");

  const weekCommitsRaw = runGit(repoDir, ["rev-list", "--count", "--since=7 days ago", "HEAD"]);
  const commits7d = Number(weekCommitsRaw || 0);

  const aheadRaw = runGit(repoDir, ["rev-list", "--count", "@{u}..HEAD"]);
  const unpushed = aheadRaw === "" ? null : Number(aheadRaw);

  const remote = runGit(repoDir, ["remote", "get-url", "origin"]);

  return {
    name: path.basename(repoDir),
    path: repoDir,
    branch,
    dirtyFiles,
    clean: dirtyFiles === 0,
    unpushed,
    commits7d,
    hasRemote: Boolean(remote),
    lastCommit: {
      hash,
      subject,
      relTime,
      timestamp: Number(ts || 0)
    }
  };
}

function scanWorkspace(baseDir) {
  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  const repos = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const full = path.join(baseDir, entry.name);
    if (fs.existsSync(path.join(full, ".git"))) {
      repos.push(inspectRepo(full));
    }
  }

  repos.sort((a, b) => b.lastCommit.timestamp - a.lastCommit.timestamp);

  return {
    scannedDir: baseDir,
    totalRepos: repos.length,
    cleanCount: repos.filter((r) => r.clean).length,
    dirtyCount: repos.filter((r) => !r.clean).length,
    commits7dTotal: repos.reduce((sum, r) => sum + r.commits7d, 0),
    repos
  };
}

module.exports = { inspectRepo, scanWorkspace, runGit };
