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

const pnpmHoisted = path.join(root, "node_modules", ".pnpm", "node_modules");
const nodePath = [pnpmHoisted, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);

let failed = false;
for (const [ws, files] of groups) {
  const wsDir = path.join(root, ws);
  const eslintBin = path.join(wsDir, "node_modules", "eslint", "bin", "eslint.js");
  // Invoke Node directly (no shell) so Next.js route paths like `(public)` and `[id]`
  // are never misinterpreted by Windows cmd.exe.
  const result = spawnSync(process.execPath, [eslintBin, "--fix", "--no-warn-ignored", ...files], {
    cwd: wsDir,
    stdio: "inherit",
    env: { ...process.env, NODE_PATH: nodePath },
  });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
