/**
 * Gaming news from publishers' own public RSS feeds. We show the headline, a short excerpt
 * (≤ 220 chars), source name, publication date and a link to the original article — never the full text.
 */
import { XMLParser } from "fast-xml-parser";
import { cached } from "./rawg";
import { sql } from "./db";

export const NEWS_SOURCES = [
  { id: "playstation", name: "PlayStation Blog", url: "https://blog.playstation.com/feed/", kind: "official", site: "https://blog.playstation.com" },
  { id: "xbox", name: "Xbox Wire", url: "https://news.xbox.com/en-us/feed/", kind: "official", site: "https://news.xbox.com" },
  { id: "steam", name: "Steam News", url: "https://store.steampowered.com/feeds/news/?l=english", kind: "official", site: "https://store.steampowered.com/news/" },
  { id: "gamesindustry", name: "GamesIndustry.biz", url: "https://www.gamesindustry.biz/feed", kind: "industry", site: "https://www.gamesindustry.biz" },
  { id: "eurogamer", name: "Eurogamer", url: "https://www.eurogamer.net/feed", kind: "press", site: "https://www.eurogamer.net" },
  { id: "rps", name: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed", kind: "press", site: "https://www.rockpapershotgun.com" },
  { id: "gematsu", name: "Gematsu", url: "https://www.gematsu.com/feed", kind: "press", site: "https://www.gematsu.com" },
] as const;

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  image: string | null;
  publishedAt: string | null;
  source: string;
  sourceId: string;
  sourceKind: string;
  topics: string[];
}

const TOPICS: [string, RegExp][] = [
  ["Trailers", /\btrailer|gameplay (reveal|video)|teaser\b/i],
  ["Announcements", /\bannounc|revealed?\b|coming (soon|to)\b/i],
  ["Release updates", /\brelease date|launch(es|ing)?\b|out now|delay|pre-?order/i],
  ["Game updates", /\bupdate|patch|season \d|expansion|dlc\b/i],
  ["Events", /\b(state of play|nintendo direct|showcase|summer game fest|gamescom|the game awards|tokyo game show|e3|pax|gdc|evo)\b/i],
  ["Developer news", /\bstudio|developer|layoff|acquir|hiring|interview\b/i],
];

const strip = (s: string) =>
  s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

const safeUrl = (u: unknown) => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);

async function fetchFeed(src: (typeof NEWS_SOURCES)[number]): Promise<NewsItem[]> {
  return cached(`news:${src.id}`, 1800, async () => {
    const started = Date.now();
    let status = 0;
    try {
      const res = await fetch(src.url, { signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "Krillion/0.1 (+news reader)" } });
      status = res.status;
      if (!res.ok) return [];
      const xml = await res.text();
      const doc = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@" }).parse(xml);
      const items = [].concat(doc?.rss?.channel?.item ?? doc?.feed?.entry ?? []) as Record<string, unknown>[];
      return items.slice(0, 25).map((it, i) => {
        const link = safeUrl(typeof it.link === "string" ? it.link : (it.link as { "@href"?: string })?.["@href"]) ?? src.site;
        const title = strip(String((it.title as string) ?? ""));
        const desc = strip(String(it.description ?? it.summary ?? (it["content:encoded"] as string) ?? ""));
        const media = (it["media:content"] ?? it["media:thumbnail"] ?? it.enclosure) as { "@url"?: string } | { "@url"?: string }[] | undefined;
        const m = Array.isArray(media) ? media[0] : media;
        const img = safeUrl(m?.["@url"]) ?? safeUrl(/<img[^>]+src="([^"]+)"/.exec(String(it["content:encoded"] ?? it.description ?? ""))?.[1]);
        const dateRaw = (it.pubDate ?? it.published ?? it.updated) as string | undefined;
        const d = dateRaw ? new Date(dateRaw) : null;
        return {
          id: `${src.id}:${i}:${link}`,
          title,
          url: link,
          excerpt: desc.length > 220 ? desc.slice(0, 217).replace(/\s\S*$/, "") + "…" : desc,
          image: img,
          publishedAt: d && !isNaN(+d) ? d.toISOString() : null,
          source: src.name,
          sourceId: src.id,
          sourceKind: src.kind,
          topics: TOPICS.filter(([, re]) => re.test(title)).map(([t]) => t),
        };
      });
    } catch {
      return [];
    } finally {
      sql(`insert into api_requests (provider, endpoint, status, duration_ms) values ('news', $1, $2, $3)`, [src.id, status || null, Date.now() - started]).catch(() => {});
    }
  });
}

export async function news(opts: { source?: string; topic?: string; q?: string }) {
  const sources = NEWS_SOURCES.filter((s) => !opts.source || s.id === opts.source);
  const settled = await Promise.all(sources.map((s) => fetchFeed(s).then((items) => ({ s, items }))));
  let items = settled.flatMap((x) => x.items);
  const failed = settled.filter((x) => x.items.length === 0).map((x) => x.s.name);
  if (opts.topic) items = items.filter((i) => i.topics.includes(opts.topic!));
  if (opts.q) {
    const q = opts.q.toLowerCase();
    items = items.filter((i) => i.title.toLowerCase().includes(q) || i.excerpt.toLowerCase().includes(q));
  }
  items.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return { items: items.slice(0, 120), sources: NEWS_SOURCES, unavailable: failed, topics: TOPICS.map(([t]) => t) };
}
