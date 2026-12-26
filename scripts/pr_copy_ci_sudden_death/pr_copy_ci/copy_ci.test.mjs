import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const copyScript = fileURLToPath(new URL("copy_ci.mjs", import.meta.url));

function write(root, path, content) {
  const destination = join(root, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, content);
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "ci-sync-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, "hato-bot");
  const target = join(root, "sudden-death");
  const manifest = {
    schemaVersion: 1,
    files: ["go.mod", "go.sum", ".github/dependabot.yml"],
    excludeWorkflows: ["*hato-bot.yml", "internal.yml"],
  };
  write(source, ".github/ci-sync.json", JSON.stringify(manifest));
  write(source, "go.mod", "module github.com/dev-hato/hato-bot\n\ngo 1.27.4\n");
  write(source, "go.sum", "checksum\n");
  write(source, ".github/dependabot.yml", "version: 2\nupdates: []\n");
  write(
    source,
    ".github/workflows/shared.yml",
    'name: shared\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: example/action@abcdef\n        with:\n          repo-name: dev-hato/hato-bot\n          untouched: "keep this value"\n',
  );
  write(
    source,
    ".github/workflows/pr-test-hato-bot.yml",
    "name: upstream-only\n",
  );
  write(source, ".github/workflows/internal.yml", "name: upstream-verify\n");
  write(
    source,
    ".github/workflows/local-sudden-death.yml",
    "name: do-not-copy\n",
  );
  write(source, "scripts/shared/helper with spaces.sh", "echo shared\n");
  write(source, "scripts/pr_test_hato_bot/test.sh", "echo upstream-only\n");
  write(
    source,
    "pyproject.toml",
    'requires-python = "==3.14.10"\nrequired-version = ">=0.13.7"\n',
  );
  write(
    target,
    ".github/workflows/local-sudden-death.yml",
    "name: downstream-only\n",
  );
  write(target, ".github/workflows/obsolete.yml", "name: obsolete\n");
  write(
    target,
    "scripts/pr_copy_ci_sudden_death/owned.sh",
    "echo downstream-only\n",
  );
  write(target, "scripts/obsolete.sh", "echo obsolete\n");
  write(
    target,
    "pyproject.toml",
    'name = "sudden_death"\nrequires-python = "==3.13.0"\nrequired-version = ">=0.12.0"\n',
  );
  return { root, source, target, manifest };
}

function snapshot(root) {
  const contents = {};
  function visit(directory, prefix = "") {
    for (const name of readdirSync(directory).sort()) {
      const path = join(directory, name);
      const relativePath = `${prefix}${name}`;
      const stat = lstatSync(path);
      if (stat.isSymbolicLink())
        contents[relativePath] = { link: readlinkSync(path) };
      else if (stat.isDirectory()) visit(path, `${relativePath}/`);
      else contents[relativePath] = readFileSync(path).toString("base64");
    }
  }
  visit(root);
  return contents;
}

function synchronize(root) {
  return execFileSync(process.execPath, [copyScript], {
    cwd: root,
    encoding: "utf8",
    stdio: "pipe",
  });
}

function assertFailsBeforeChanges({ root, target }) {
  const before = snapshot(target);
  assert.throws(() => synchronize(root), /CI sync failed/u);
  assert.deepEqual(snapshot(target), before);
}

test("copies the complete contract, preserves downstream ownership, and is idempotent", (t) => {
  const { root, source, target, manifest } = fixture(t);
  synchronize(root);
  const read = (file) => readFileSync(join(target, file), "utf8");
  for (const file of manifest.files.filter((file) => file !== "go.mod")) {
    assert.equal(read(file), readFileSync(join(source, file), "utf8"));
  }
  assert.equal(
    read("go.mod"),
    "module github.com/dev-hato/sudden-death\n\ngo 1.27.4\n",
  );
  assert.equal(
    read(".github/workflows/local-sudden-death.yml"),
    "name: downstream-only\n",
  );
  assert.equal(
    read("scripts/pr_copy_ci_sudden_death/owned.sh"),
    "echo downstream-only\n",
  );
  assert.equal(read("scripts/shared/helper with spaces.sh"), "echo shared\n");
  for (const file of [
    ".github/workflows/pr-test-hato-bot.yml",
    ".github/workflows/internal.yml",
    ".github/workflows/obsolete.yml",
    "scripts/pr_test_hato_bot/test.sh",
    "scripts/obsolete.sh",
  ])
    assert.equal(existsSync(join(target, file)), false);
  const workflow = read(".github/workflows/shared.yml");
  assert.match(workflow, /repo-name: dev-hato\/sudden-death/u);
  assert.match(workflow, /untouched: "keep this value"/u);
  assert.match(
    readFileSync(join(source, ".github/workflows/shared.yml"), "utf8"),
    /repo-name: dev-hato\/hato-bot/u,
  );
  assert.equal(
    read("pyproject.toml"),
    'name = "sudden_death"\nrequires-python = "==3.14.10"\nrequired-version = ">=0.13.7"\n',
  );
  const first = snapshot(target);
  synchronize(root);
  assert.deepEqual(snapshot(target), first);
});

for (const file of ["go.mod", "go.sum", ".github/ci-sync.json"]) {
  test(`missing ${file} fails before deleting generated files`, (t) => {
    const data = fixture(t);
    rmSync(join(data.source, file));
    assertFailsBeforeChanges(data);
  });
}

test("a shared script can be replaced by a directory", (t) => {
  const { root, target } = fixture(t);
  write(target, "scripts/shared", "old script");
  synchronize(root);
  assert.equal(
    readFileSync(join(target, "scripts/shared/helper with spaces.sh"), "utf8"),
    "echo shared\n",
  );
});

test("a shared directory can be replaced by a script", (t) => {
  const { root, source, target } = fixture(t);
  write(target, "scripts/old/nested/file.sh", "old");
  write(source, "scripts/old", "new");
  synchronize(root);
  assert.equal(readFileSync(join(target, "scripts/old"), "utf8"), "new");
});

test("a shared script cannot replace a directory with local files", (t) => {
  const data = fixture(t);
  write(data.source, "scripts/local", "new script");
  write(data.target, "scripts/local/sudden_death.sh", "keep");
  assertFailsBeforeChanges(data);
});

test("excluding every shared workflow fails before deleting files", (t) => {
  const data = fixture(t);
  data.manifest.excludeWorkflows = ["*.yml"];
  write(data.source, ".github/ci-sync.json", JSON.stringify(data.manifest));
  assertFailsBeforeChanges(data);
});

test("invalid manifest paths fail before changing the target", (t) => {
  const data = fixture(t);
  data.manifest.files.push("../escape");
  write(data.source, ".github/ci-sync.json", JSON.stringify(data.manifest));
  assertFailsBeforeChanges(data);
});

test("rejects a source file symlink before changing the target", (t) => {
  const data = fixture(t);
  rmSync(join(data.source, "go.mod"));
  symlinkSync("go.sum", join(data.source, "go.mod"));
  assertFailsBeforeChanges(data);
});

test("rejects a source parent symlink before changing the target", (t) => {
  const data = fixture(t);
  write(data.source, "real/config.json", "{}\n");
  symlinkSync("real", join(data.source, "linked"));
  data.manifest.files.push("linked/config.json");
  write(data.source, ".github/ci-sync.json", JSON.stringify(data.manifest));
  assertFailsBeforeChanges(data);
});

test("rejects a target parent symlink before changing the target", (t) => {
  const data = fixture(t);
  write(data.source, "config/shared.json", "{}\n");
  data.manifest.files.push("config/shared.json");
  write(data.source, ".github/ci-sync.json", JSON.stringify(data.manifest));
  mkdirSync(join(data.root, "outside"));
  symlinkSync("../outside", join(data.target, "config"));
  assertFailsBeforeChanges(data);
  assert.deepEqual(readdirSync(join(data.root, "outside")), []);
});

test("rejects a directory declared as a regular file", (t) => {
  const data = fixture(t);
  data.manifest.files.push("scripts");
  write(data.source, ".github/ci-sync.json", JSON.stringify(data.manifest));
  assertFailsBeforeChanges(data);
});

test("an upstream script cannot overwrite a downstream-owned script", (t) => {
  const { root, source, target } = fixture(t);
  write(
    source,
    "scripts/pr_copy_ci_sudden_death/owned.sh",
    "echo do-not-copy\n",
  );
  synchronize(root);
  assert.equal(
    readFileSync(
      join(target, "scripts/pr_copy_ci_sudden_death/owned.sh"),
      "utf8",
    ),
    "echo downstream-only\n",
  );
});

test("unexpected module name fails before changing the target", (t) => {
  const data = fixture(t);
  write(data.source, "go.mod", "module example.org/other\n");
  assertFailsBeforeChanges(data);
});

test("invalid workflow fails before changing the target", (t) => {
  const data = fixture(t);
  write(data.source, ".github/workflows/invalid.yml", "jobs: [\n");
  assertFailsBeforeChanges(data);
});
