/**
 * Edge-safe security header and bot/scanner classifier.
 *
 * Allows legitimate search engines & link-preview crawlers on public routes so SEO
 * and social cards keep working, while blocking vulnerability scanners everywhere
 * and scripted scrapers / headless bots / blank User-Agents on API and portal routes.
 */

const ALLOWED_CRAWLER_RE =
  /Googlebot|Google-InspectionTool|GoogleOther|AdsBot-Google|Mediapartners-Google|Storebot-Google|Bingbot|BingPreview|DuckDuckBot|Applebot|Slurp|YandexBot|WhatsApp|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|Discordbot|TelegramBot|Pinterestbot|vercel-screenshot/i;

const SCANNER_UA_RE =
  /\b(sqlmap|nikto|nmap|masscan|zgrab|nuclei|gobuster|dirbuster|dirb|ffuf|wpscan|acunetix|nessus|openvas|burpsuite|havij|zmeu|morfeus|hydra|metasploit|qualys|netsparker|appscan|skipfish|w3af|arachni|jaeles|feroxbuster)\b/i;

const SCRIPTED_BOT_UA_RE =
  /\b(python-requests|python-urllib|python-httpx|aiohttp|scrapy|go-http-client|apache-httpclient|libwww-perl|guzzlehttp|phantomjs|slimerjs|casperjs|selenium|webdriver|headlesschrome|puppeteer|playwright)\b|^(curl|wget|httpie|java|php|ruby|perl|node-fetch|undici|axios)\//i;

export type BotCheckResult = { blocked: false } | { blocked: true; reason: string };

export function checkBotHeaders(opts: {
  pathname: string;
  userAgent: string | null | undefined;
  isProduction: boolean;
  isDemoOrE2e?: boolean;
}): BotCheckResult {
  const ua = (opts.userAgent ?? "").trim();

  // Always block known vulnerability scanners & exploit frameworks everywhere.
  if (ua && SCANNER_UA_RE.test(ua)) {
    return { blocked: true, reason: "scanner-ua" };
  }

  // Never interfere with local dev or Playwright E2E runs.
  if (!opts.isProduction || opts.isDemoOrE2e) {
    return { blocked: false };
  }

  const isSensitive = opts.pathname.startsWith("/api/") || opts.pathname.startsWith("/portal");
  if (!isSensitive) {
    // Public pages remain fully accessible to legitimate search & social crawlers.
    return { blocked: false };
  }

  if (!ua || ua.length < 6) {
    return { blocked: true, reason: "missing-ua" };
  }

  // Allow explicitly vetted search/preview bots if they ever fetch public read endpoints.
  if (ALLOWED_CRAWLER_RE.test(ua)) {
    return { blocked: false };
  }

  if (SCRIPTED_BOT_UA_RE.test(ua)) {
    return { blocked: true, reason: "scripted-bot-ua" };
  }

  return { blocked: false };
}

/** Edge-safe static IP blocklist check backed by `BLOCKED_IPS` env var (comma/space separated). */
export function normalizeIpAddress(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw.trim().toLowerCase();
  return cleaned.startsWith("::ffff:") ? cleaned.slice(7) : cleaned;
}

export function isEnvBlockedIp(
  ip: string | null | undefined,
  envList = process.env.BLOCKED_IPS ?? "",
): boolean {
  const norm = normalizeIpAddress(ip);
  if (!norm || !envList.trim()) return false;
  const entries = envList
    .split(/[,\s]+/)
    .map((s) => normalizeIpAddress(s))
    .filter(Boolean);
  return entries.includes(norm);
}

// Cloudflare edge ranges (https://www.cloudflare.com/ips/). The production domain is proxied
// through Cloudflare, so Vercel's own headers carry a Cloudflare address, not the visitor's.
const CLOUDFLARE_V4 = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
];
const CLOUDFLARE_V6 = [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

function ipv6ToBigInt(ip: string): bigint | null {
  if (!/^[0-9a-f:]+$/i.test(ip) || ip.split("::").length > 2) return null;
  const [head = "", tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const missing = ip.includes("::") ? 8 - h.length - t.length : 0;
  const groups = [...h, ...Array<string>(Math.max(missing, 0)).fill("0"), ...t];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.reduce((acc, g) => (acc << 16n) + BigInt(parseInt(g, 16)), 0n);
}

function inCidr(ip: string, cidr: string): boolean {
  const [base = "", bitsRaw = ""] = cidr.split("/");
  const bits = Number(bitsRaw);
  if (base.includes(":")) {
    const a = ipv6ToBigInt(ip);
    const b = ipv6ToBigInt(base);
    if (a === null || b === null) return false;
    const shift = BigInt(128 - bits);
    return a >> shift === b >> shift;
  }
  const a = ipv4ToInt(ip);
  const b = ipv4ToInt(base);
  if (a === null || b === null) return false;
  const size = 2 ** (32 - bits);
  return Math.floor(a / size) === Math.floor(b / size);
}

/** True when `ip` belongs to Cloudflare's published edge ranges. */
export function isCloudflareIp(raw: string | null | undefined): boolean {
  const ip = normalizeIpAddress(raw);
  if (!ip) return false;
  return (ip.includes(":") ? CLOUDFLARE_V6 : CLOUDFLARE_V4).some((c) => inCidr(ip, c));
}

/**
 * Client IP for rate limiting and the blocklist.
 *
 * The connecting address comes from headers Vercel sets itself (`x-real-ip`, then
 * `x-vercel-forwarded-for` / `x-forwarded-for`), which clients can't override. The site sits
 * behind Cloudflare, so that address is usually a Cloudflare edge; only then is Cloudflare's
 * `cf-connecting-ip` trusted as the visitor's IP. A request that reaches the *.vercel.app URL
 * directly can't spoof its address by sending its own `cf-connecting-ip`.
 */
export function extractClientIp(headers: Headers): string {
  const peer =
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "";
  const cf = headers.get("cf-connecting-ip")?.trim();
  if (cf && peer && isCloudflareIp(peer)) return normalizeIpAddress(cf);
  return peer ? normalizeIpAddress(peer) : "anonymous";
}
