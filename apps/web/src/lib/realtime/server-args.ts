export type ServerArgs = { port: number; hostname: string; dev: boolean };

type Env = Record<string, string | undefined>;

/**
 * CLI/env parsing for `server.ts`.
 * `process.env.HOSTNAME` is deliberately ignored: Windows sets it to the machine name and
 * Docker/Cloud Run to the container id, and binding to that refuses `localhost` connections.
 * Override the bind address only with `BIND_HOST` or `-H`.
 */
export function parseServerArgs(argv: readonly string[], env: Env = process.env): ServerArgs {
  let port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port >= 65536) port = 3000;
  let hostname = env.BIND_HOST?.trim() || "0.0.0.0";
  let prod = env.NODE_ENV === "production";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if ((arg === "-p" || arg === "--port") && next !== undefined) {
      const parsed = Number(next);
      i++;
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) port = parsed;
    } else if ((arg === "-H" || arg === "--hostname") && next !== undefined) {
      hostname = next;
      i++;
    } else if (arg === "--prod") {
      prod = true;
    }
  }
  return { port, hostname, dev: !prod };
}
