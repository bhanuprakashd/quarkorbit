"""
Defense News Intelligence — live RSS feeds from defense publications,
think tanks, and military news sources worldwide.
NO CACHING. Every request hits real RSS feeds.
"""

import asyncio
import re
import defusedxml.ElementTree as ET
from datetime import datetime
from urllib.parse import urlparse

import httpx

# ── News source definitions ──────────────────────────────────────────

NEWS_SOURCES: dict[str, dict] = {
    "breaking_defense": {
        "url": "https://breakingdefense.com/feed/",
        "type": "rss",
        "name": "Breaking Defense",
        "color": "#dc2626",
        "emoji": "\U0001f6e1\ufe0f",
        "focus": "Defense Technology & Policy",
    },
    "war_zone": {
        "url": "https://www.thedrive.com/the-war-zone/feed",
        "type": "rss",
        "name": "The War Zone",
        "color": "#ea580c",
        "emoji": "\u2694\ufe0f",
        "focus": "Military Hardware & OSINT",
    },
    "defense_news": {
        "url": "https://www.defensenews.com/arc/outboundfeeds/rss/",
        "type": "rss",
        "name": "Defense News",
        "color": "#2563eb",
        "emoji": "\U0001f3db\ufe0f",
        "focus": "Pentagon & Defense Industry",
    },
    "defense_one": {
        "url": "https://www.defenseone.com/rss/all/",
        "type": "rss",
        "name": "Defense One",
        "color": "#059669",
        "emoji": "\U0001f1fa\U0001f1f8",
        "focus": "US Defense Policy",
    },
    "rusi": {
        "url": "https://rusi.org/feed",
        "type": "rss",
        "name": "RUSI",
        "color": "#1e3a5f",
        "emoji": "\U0001f1ec\U0001f1e7",
        "focus": "Strategic Analysis",
    },
    "sipri": {
        "url": "https://www.sipri.org/rss.xml",
        "type": "rss",
        "name": "SIPRI",
        "color": "#2d5016",
        "emoji": "\U0001f30d",
        "focus": "Arms Control & Military Spending",
    },
    "nato": {
        "url": "https://www.nato.int/cps/en/natohq/news.htm",
        "type": "html",
        "name": "NATO",
        "color": "#003399",
        "emoji": "\U0001f535",
        "focus": "NATO Operations & Decisions",
    },
    "aviation_week_defense": {
        "url": "https://aviationweek.com/defense",
        "type": "html",
        "name": "Aviation Week Defense",
        "color": "#003366",
        "emoji": "\u2708\ufe0f",
        "focus": "Defense Aviation",
    },
    "spacenews_military": {
        "url": "https://spacenews.com/section/military/feed/",
        "type": "rss",
        "name": "SpaceNews Military",
        "color": "#1a1a2e",
        "emoji": "\U0001f6f0\ufe0f",
        "focus": "Military Space",
    },
}


# ── RSS parser ────────────────────────────────────────────────────────

async def _parse_rss(client: httpx.AsyncClient, url: str, limit: int = 8) -> list[dict]:
    """Parse RSS XML feed, return top N items as dicts."""
    try:
        resp = await client.get(url, timeout=15.0)
        resp.raise_for_status()
        root = ET.fromstring(resp.text)

        items = []
        # Standard RSS 2.0: channel/item
        for item in root.findall(".//item"):
            if len(items) >= limit:
                break
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            desc = (item.findtext("description") or "").strip()
            # Clean HTML from description
            desc = re.sub(r"<[^>]+>", "", desc).strip()
            if len(desc) > 200:
                desc = desc[:200] + "..."
            # Parse date to ISO
            date_str = ""
            if pub_date:
                try:
                    for fmt in (
                        "%a, %d %b %Y %H:%M:%S %z",
                        "%a, %d %b %Y %H:%M:%S %Z",
                        "%Y-%m-%dT%H:%M:%S%z",
                        "%Y-%m-%d",
                    ):
                        try:
                            dt = datetime.strptime(pub_date.strip(), fmt)
                            date_str = dt.strftime("%Y-%m-%d")
                            break
                        except ValueError:
                            continue
                except Exception:
                    date_str = pub_date[:10]
            if title:
                items.append({"title": title, "url": link, "date": date_str, "summary": desc})
        return items
    except Exception as e:
        print(f"[defense_news] RSS parse failed for {url}: {e}")
        return []


# ── HTML headline scraper ─────────────────────────────────────────────

async def _scrape_headlines(client: httpx.AsyncClient, url: str, limit: int = 8) -> list[dict]:
    """Scrape headlines from an HTML page using regex. Best-effort."""
    try:
        resp = await client.get(url, timeout=15.0, follow_redirects=True)
        resp.raise_for_status()
        html = resp.text

        items = []
        patterns = [
            # Pattern 1: links inside heading tags
            r'<h[2-4][^>]*>\s*<a[^>]+href=["\']([^"\']+)["\'][^>]*>([^<]+)</a>',
            # Pattern 2: links with class containing title/headline
            r'<a[^>]+href=["\']([^"\']+)["\'][^>]*class=["\'][^"\']*(?:title|headline|news)[^"\']*["\'][^>]*>([^<]+)</a>',
            # Pattern 3: generic links in list items
            r'<li[^>]*>\s*<a[^>]+href=["\']([^"\']+)["\'][^>]*>([^<]{15,})</a>',
            # Pattern 4: any link with substantial text
            r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>([^<]{20,120})</a>',
        ]

        seen_titles: set[str] = set()
        for pattern in patterns:
            for match in re.finditer(pattern, html, re.IGNORECASE | re.DOTALL):
                if len(items) >= limit:
                    break
                link = match.group(1).strip()
                title = match.group(2).strip()
                title = re.sub(r"\s+", " ", title)
                # Skip nav/footer links
                if any(
                    skip in title.lower()
                    for skip in [
                        "home", "contact", "about", "menu", "login", "search",
                        "cookie", "privacy", "terms", "sitemap", "subscribe",
                        "more", "read more", "click here",
                    ]
                ):
                    continue
                if title in seen_titles or len(title) < 10:
                    continue
                seen_titles.add(title)
                # Make absolute URL
                if link.startswith("/"):
                    parsed = urlparse(url)
                    link = f"{parsed.scheme}://{parsed.netloc}{link}"
                items.append({"title": title, "url": link, "date": "", "summary": ""})
            if len(items) >= limit:
                break

        return items[:limit]
    except Exception as e:
        print(f"[defense_news] HTML scrape failed for {url}: {e}")
        return []


# ── Per-source news fetcher ───────────────────────────────────────────

async def _fetch_source_news(client: httpx.AsyncClient, source_id: str) -> list[dict]:
    """Fetch news from a single source."""
    source = NEWS_SOURCES.get(source_id)
    if not source:
        return []
    if source["type"] == "rss":
        return await _parse_rss(client, source["url"])
    else:
        return await _scrape_headlines(client, source["url"])


# ── Main entry point ──────────────────────────────────────────────────

async def fetch_defense_news() -> dict:
    """Fetch all defense news feeds in parallel. NO CACHING."""
    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (defense news dashboard)"},
        ) as client:
            # Parallel fetch all sources
            tasks = {sid: _fetch_source_news(client, sid) for sid in NEWS_SOURCES}
            results = await asyncio.gather(*tasks.values(), return_exceptions=True)
            news_map: dict[str, list[dict]] = {}
            for sid, result in zip(tasks.keys(), results):
                if isinstance(result, Exception):
                    print(f"[defense_news] Failed to fetch {sid}: {result}")
                    news_map[sid] = []
                else:
                    news_map[sid] = result

        # Build response
        sources: dict[str, dict] = {}
        total_articles = 0
        for sid, meta in NEWS_SOURCES.items():
            articles = news_map.get(sid, [])
            total_articles += len(articles)
            sources[sid] = {
                "name": meta["name"],
                "color": meta["color"],
                "emoji": meta["emoji"],
                "focus": meta["focus"],
                "articles": articles,
            }

        return {
            "sources": sources,
            "total_articles": total_articles,
            "source_count": len(NEWS_SOURCES),
            "fetched_at": datetime.utcnow().isoformat() + "Z",
        }

    except Exception as e:
        print(f"[defense_news] Critical error: {e}")
        # Return empty sources on failure
        sources = {}
        for sid, meta in NEWS_SOURCES.items():
            sources[sid] = {
                "name": meta["name"],
                "color": meta["color"],
                "emoji": meta["emoji"],
                "focus": meta["focus"],
                "articles": [],
            }
        return {
            "sources": sources,
            "total_articles": 0,
            "source_count": len(NEWS_SOURCES),
            "fetched_at": datetime.utcnow().isoformat() + "Z",
            "error": str(e),
        }
