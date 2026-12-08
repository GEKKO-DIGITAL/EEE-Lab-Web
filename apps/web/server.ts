import { createServer } from "node:http";
import next from "next";

import { parseServerArgs } from "./src/lib/realtime/server-args";

const REALTIME_SOCKET_PATH = "/api/realtime";

async function main() {
  const { port, hostname, dev } = parseServerArgs(process.argv.slice(2));
  // Pass "localhost" (not wildcard "0.0.0.0") to Next so internal URL resolution and
  // Server Component redirects never emit unroutable `http://0.0.0.0:3000` URLs.
  const nextHostname = hostname === "0.0.0.0" ? "localhost" : hostname;
  const nextApp = next({ dev, hostname: nextHostname, port });
  const handle = nextApp.getRequestHandler();

  // Next loads `.env*` files while preparing; the socket server reads `@/env` on import,
  // so it must be imported only after this point.
  await nextApp.prepare();
  const upgradeHandler = nextApp.getUpgradeHandler();
  const { attachSocketServer } = await import("./src/lib/realtime/socket-server");

  const httpServer = createServer((req, res) => {
    // Socket.IO answers its own path (engine.io hooks the server's request listeners).
    if (req.url?.startsWith(REALTIME_SOCKET_PATH)) return;
    void handle(req, res);
  });

  const { close: closeSocket } = await attachSocketServer(httpServer);

  httpServer.on("upgrade", (req, socket, head) => {
    if (req.url?.startsWith(REALTIME_SOCKET_PATH)) return;
    void upgradeHandler(req, socket, head);
  });

  await new Promise<void>((resolve) => {
    httpServer.listen(port, hostname, () => resolve());
  });

  console.info(
    `[eee-web] ready on http://${hostname === "0.0.0.0" ? "localhost" : hostname}:${port} (${dev ? "dev" : "prod"}, Socket.IO at ${REALTIME_SOCKET_PATH})`,
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`[eee-web] shutting down (${signal})`);
    await closeSocket().catch((err) => console.error("[eee-web] socket close error", err));
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("[eee-web] fatal startup error", err);
  process.exit(1);
});
