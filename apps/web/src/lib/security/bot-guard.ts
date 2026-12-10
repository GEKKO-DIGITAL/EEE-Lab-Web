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

/**
 * Client IP for rate limiting and the blocklist. Only headers the platform sets are trusted:
 * on Vercel, `x-real-ip` / `x-vercel-forwarded-for` are written by the edge and any
 * client-sent value is overwritten. `cf-connecting-ip` is deliberately ignored — we are not
 * behind Cloudflare, so a client could send it to spoof its address and dodge the blocklist.
 * `x-forwarded-for` (first hop) is the fallback for local dev / other proxies.
 */
export function extractClientIp(headers: Headers): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return normalizeIpAddress(realIp);
  const vercel = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return normalizeIpAddress(vercel);
  const xff = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xff) return normalizeIpAddress(xff);
  return "anonymous";
}
