import { lookup as dnsLookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

import { Defuddle } from "defuddle/node";

export type ConvertedDoc = {
  url: string;
  title: string;
  author: string;
  published: string;
  markdown: string;
};

export type ConvertFailure = "fetch_failed" | "no_content";

export type ConvertResult =
  | { ok: true; doc: ConvertedDoc }
  | { ok: false; reason: ConvertFailure };

export type ConvertDeps = {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** Resolves a hostname to every IP address it points at. */
  lookup: (hostname: string) => Promise<string[]>;
};

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

const defaultDeps: ConvertDeps = {
  fetch: (url, init) => fetch(url, init),
  lookup: async (hostname) =>
    (await dnsLookup(hostname, { all: true })).map((a) => a.address),
};

// Loopback, private, link-local, CGNAT, and other non-public ranges.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

function isBlockedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return blocked.check(ip, "ipv4");
  if (family === 6) {
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) return blocked.check(mapped[1], "ipv4");
    return blocked.check(ip, "ipv6");
  }
  return true;
}

/** True when the URL is http(s) and every address its host resolves to is public. */
async function isPublicHttpUrl(url: URL, deps: ConvertDeps): Promise<boolean> {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) return false;
  const addresses = isIP(host) ? [host] : await deps.lookup(host);
  return addresses.length > 0 && !addresses.some(isBlockedIp);
}

/** Decodes with the charset from the Content-Type header or an early <meta> tag. */
function decodeHtml(bytes: ArrayBuffer, contentType: string): string {
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 2048));
  const charset =
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ??
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

async function fetchHtml(
  start: string,
  deps: ConvertDeps
): Promise<{ url: string; html: string } | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(start);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await isPublicHttpUrl(url, deps))) return null;
    const res = await deps.fetch(url.href, {
      redirect: "manual",
      signal,
      headers: {
        accept: "text/html,application/xhtml+xml",
        "user-agent":
          "Mozilla/5.0 (compatible; Feedme/1.0; +https://github.com/)",
      },
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) return null;
    return { url: url.href, html: decodeHtml(await res.arrayBuffer(), type) };
  }
  return null;
}

export async function convertUrl(
  url: string,
  deps: ConvertDeps = defaultDeps
): Promise<ConvertResult> {
  let page: { url: string; html: string } | null;
  try {
    page = await fetchHtml(url, deps);
  } catch {
    page = null;
  }
  if (!page) return { ok: false, reason: "fetch_failed" };

  const parsed = await Defuddle(page.html, page.url, { markdown: true });
  const markdown = parsed.content.trim();
  if (!markdown) return { ok: false, reason: "no_content" };

  return {
    ok: true,
    doc: {
      url: page.url,
      title: parsed.title,
      author: parsed.author,
      published: parsed.published,
      markdown,
    },
  };
}
