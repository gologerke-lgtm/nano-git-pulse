const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { scanWorkspace } = require("../src/auditor");

test("scanWorkspace detects clean and dirty git repositories with commit history", () => {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "gitpulse-"));
  try {
    const repoA = path.join(tmpBase, "alpha-repo");
    const repoB = path.join(tmpBase, "beta-repo");
    fs.mkdirSync(repoA);
    fs.mkdirSync(repoB);

    for (const dir of [repoA, repoB]) {
      execFileSync("git", ["init"], { cwd: dir, stdio: "ignore" });
      execFileSync("git", ["config", "user.email", "dev@example.com"], { cwd: dir });
      execFileSync("git", ["config", "user.name", "Dev"], { cwd: dir });
      fs.writeFileSync(path.join(dir, "README.md"), "# Hello\n");
      execFileSync("git", ["add", "."], { cwd: dir });
      execFileSync("git", ["commit", "-m", "Initial commit"], { cwd: dir, stdio: "ignore" });
    }

    // Leave repoB dirty
    fs.writeFileSync(path.join(repoB, "dirty.txt"), "uncommitted\n");

    const report = scanWorkspace(tmpBase);
    assert.equal(report.totalRepos, 2);
    assert.equal(report.cleanCount, 1);
    assert.equal(report.dirtyCount, 1);
    assert.equal(report.commits7dTotal, 2);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});
