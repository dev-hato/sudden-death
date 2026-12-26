import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import {
  validateCiSyncContract,
  validateRegularFile,
} from "../../validate_ci_sync.mjs";

const source = "hato-bot";
const target = "sudden-death";
const workflows = ".github/workflows";

function filesUnder(root, path, directories) {
  const dir = join(root, path);
  if (!lstatSync(dir).isDirectory()) throw new Error("Not a directory: " + dir);
  const files = readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    if (entry.isDirectory()) return filesUnder(root, child, directories);
    if (!entry.isFile()) throw new Error("Not a regular file: " + child);
    return [child];
  });
  directories?.push(dir);
  return files;
}

function sharedFiles(root) {
  const scripts = filesUnder(root, "scripts").filter(
    (file) => !file.includes("sudden_death"),
  );
  const yaml = filesUnder(root, workflows).filter(
    (file) => /\.ya?ml$/.test(file) && !file.endsWith("sudden-death.yml"),
  );
  return [...scripts, ...yaml];
}

function pythonSettings() {
  const upstream = readFileSync(join(source, "pyproject.toml"), "utf8");
  let local = readFileSync(join(target, "pyproject.toml"), "utf8");
  for (const key of ["requires-python", "required-version"]) {
    const line = new RegExp("^" + key + " = .+$", "m");
    const match = upstream.match(line);
    if (!match || !line.test(local))
      throw new Error("Missing Python setting: " + key);
    local = local.replace(line, () => match[0]);
  }
  return local;
}

function prepareSync() {
  const { files, excludeWorkflows } = validateCiSyncContract(source);
  if (!lstatSync(target).isDirectory())
    throw new Error("Invalid target directory");
  for (const root of [source, target]) {
    validateRegularFile(root, "pyproject.toml");
    if (!lstatSync(join(root, ".github")).isDirectory())
      throw new Error("Invalid .github directory");
  }
  for (const file of files) validateRegularFile(target, file, true);
  const obsolete = new Set(sharedFiles(target));
  const outputs = new Map();
  const exclusions = excludeWorkflows.map(
    (pattern) =>
      new RegExp(
        "^" + pattern.replaceAll(".", "\\.").replaceAll("*", ".*") + "$",
      ),
  );
  for (const file of sharedFiles(source)) {
    const path = join(source, file);
    if (file.startsWith("scripts/")) {
      if (!file.includes("hato_bot")) outputs.set(file, null);
    } else if (!exclusions.some((re) => re.test(basename(file)))) {
      outputs.set(
        file,
        execFileSync("yq", [
          '(.jobs.* | select(has("steps")).steps.[] | select(has("with")).with | select(has("repo-name")).repo-name) = "dev-hato/sudden-death"',
          path,
        ]),
      );
    }
  }
  if (![...outputs.keys()].some((file) => file.startsWith(workflows + "/")))
    throw new Error("No shared workflows to copy");
  for (const file of files) outputs.set(file, null);
  const mod = readFileSync(join(source, "go.mod"), "utf8");
  const moduleLine = /^module github\.com\/dev-hato\/hato-bot$/m;
  if (!moduleLine.test(mod)) throw new Error("Unexpected hato-bot module name");
  outputs.set(
    "go.mod",
    mod.replace(moduleLine, "module github.com/dev-hato/sudden-death"),
  );
  outputs.set("pyproject.toml", pythonSettings());
  const replacedDirs = [];
  for (const file of outputs.keys()) {
    const dest = join(target, file);
    if (
      existsSync(dest) && lstatSync(dest).isDirectory() &&
      filesUnder(target, file, replacedDirs).some((child) => !obsolete.has(child))
    ) throw new Error("Cannot overwrite local files under " + file);
    obsolete.delete(file);
  }
  return { outputs, obsolete, replacedDirs };
}

// 変換に失敗したときに同期先の既存ファイルを消さないよう、全入力を先に検証する。
function synchronize() {
  const { outputs, obsolete, replacedDirs } = prepareSync();
  for (const file of obsolete) unlinkSync(join(target, file));
  for (const dir of replacedDirs) rmdirSync(dir);
  for (const [file, content] of outputs) {
    const dest = join(target, file);
    mkdirSync(dirname(dest), { recursive: true });
    if (content === null) copyFileSync(join(source, file), dest);
    else writeFileSync(dest, content);
  }
}

try {
  synchronize();
} catch (error) {
  console.error("CI sync failed:", error.message);
  process.exitCode = 1;
}
