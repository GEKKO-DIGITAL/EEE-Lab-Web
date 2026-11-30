// Runs ESLint on staged files using each workspace's own config and binary.
// ESLint is a dependency of the workspaces, not the repo root, so a bare
// `eslint` in lint-staged cannot be resolved. Usage (via lint-staged):
//   node scripts/lint-staged-eslint.mjs <file> [<file> ...]
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORKSPACE_ROOTS = [
  "apps/web",
  "apps/functions",
  "packages/rbac",
  "packages/schemas",
  "packages/search",
];

const groups = new Map();
for (const file of process.argv.slice(2)) {
  const rel = path.relative(root, path.resolve(file)).split(path.sep).join("/");
  const ws = WORKSPACE_ROOTS.find((w) => rel.startsWith(`${w}/`));
  if (!ws) continue; // files outside a linted workspace (config, scripts) are formatted only
  const list = groups.get(ws) ?? [];
  list.push(rel.slice(ws.length + 1));
  groups.set(ws, list);
}

const npmExec = process.env.npm_execpath;
const useNodePnpm = Boolean(npmExec && /\.[cm]?js$/i.test(npmExec));

let failed = false;
for (const [ws, files] of groups) {
  const wsDir = path.join(root, ws);
  const eslintArgs = ["exec", "eslint", "--fix", "--no-warn-ignored", ...files];
  let result;
  if (useNodePnpm) {
    result = spawnSync(process.execPath, [npmExec, ...eslintArgs], {
      cwd: wsDir,
      stdio: "inherit",
    });
  } else if (process.platform === "win32") {
    // Quote paths for cmd.exe so Next.js route groups like `(public)` and `[id]` stay literal.
    const quoted = files.map((f) => `"${f.replace(/"/g, '\\"')}"`);
    result = spawnSync("pnpm", ["exec", "eslint", "--fix", "--no-warn-ignored", ...quoted], {
      cwd: wsDir,
      stdio: "inherit",
      shell: true,
    });
  } else {
    result = spawnSync("pnpm", eslintArgs, { cwd: wsDir, stdio: "inherit" });
  }
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
