"""
Conflict & Strike Monitor — live conflict events, thermal anomalies,
and geopolitical news from ACLED, NASA FIRMS, and RSS feeds.
NO caching, NO hardcoded data. Every request hits real APIs.
"""

import asyncio
import csv
import io
import re
import defusedxml.ElementTree as ET
from datetime import datetime

import httpx

# -- News source configuration ------------------------------------------------

NEWS_SOURCES = {
    "rusi": {
        "url": "https://rusi.org/feed",
        "name": "RUSI",
        "color": "#1e3a5f",
    },
    "sipri": {
        "url": "https://www.sipri.org/rss.xml",
        "name": "SIPRI",
        "color": "#2d5016",
    },
    "aljazeera": {
        "url": "https://www.aljazeera.com/xml/rss/all.xml",
        "name": "Al Jazeera",
        "color": "#fa9800",
    },
    "reuters": {
        "url": "https://www.reutersagency.com/feed/",
        "name": "Reuters",
        "color": "#ff8000",
    },
}

_HTTP_HEADERS = {"User-Agent": "QuarkOrbit/1.0 (conflict monitor dashboard)"}


# -- RSS parser (matches space_agencies.py pattern) ----------------------------

async def _parse_rss(client: httpx.AsyncClient, url: str, limit: int = 10) -> list[dict]:
    """Parse RSS XML feed, return top N items as dicts."""
    try:
        resp = await client.get(url, timeout=15.0, follow_redirects=True)
        resp.raise_for_status()
        root = ET.fromstring(resp.text)

        items = []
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
                items.append({
                    "title": title,
                    "url": link,
                    "date": date_str,
                    "summary": desc,
                })
        return items
    except Exception as e:
        print(f"[conflict_monitor] RSS parse failed for {url}: {e}")
        return []


# -- ACLED fetcher -------------------------------------------------------------

async def _fetch_acled(client: httpx.AsyncClient) -> list[dict]:
    """Fetch recent conflict events from ACLED (public endpoint)."""
    try:
        url = "https://api.acleddata.com/acled/read"
        params = {"terms": "accept", "limit": 50}
        resp = await client.get(url, params=params, timeout=20.0)
        resp.raise_for_status()
        payload = resp.json()

        raw_events = payload.get("data", [])
        events = []
        for ev in raw_events:
            events.append({
                "event_date": ev.get("event_date", ""),
                "event_type": ev.get("event_type", ""),
                "sub_event_type": ev.get("sub_event_type", ""),
                "actor1": ev.get("actor1", ""),
                "actor2": ev.get("actor2", ""),
                "country": ev.get("country", ""),
                "region": ev.get("admin1", ""),
                "latitude": _safe_float(ev.get("latitude")),
                "longitude": _safe_float(ev.get("longitude")),
                "fatalities": _safe_int(ev.get("fatalities")),
                "notes": _truncate(ev.get("notes", ""), 300),
            })
        return events
    except Exception as e:
        print(f"[conflict_monitor] ACLED fetch failed: {e}")
        return []


# -- NASA FIRMS fetcher --------------------------------------------------------

async def _fetch_firms_hotspots(client: httpx.AsyncClient) -> list[dict]:
    """Fetch thermal hotspots from NASA FIRMS (24h global CSV)."""
    try:
        url = (
            "https://firms.modaps.eosdis.nasa.gov/active_fire/"
            "c6.1/text/MODIS_C6_1_Global_24h.csv"
        )
        resp = await client.get(url, timeout=30.0)
        resp.raise_for_status()

        reader = csv.DictReader(io.StringIO(resp.text))
        hotspots = []
        for row in reader:
            confidence = _safe_int(row.get("confidence"))
            if confidence < 80:
                continue
            hotspots.append({
                "latitude": _safe_float(row.get("latitude")),
                "longitude": _safe_float(row.get("longitude")),
                "brightness": _safe_float(row.get("brightness")),
                "confidence": confidence,
                "frp": _safe_float(row.get("frp")),
                "acq_date": row.get("acq_date", ""),
                "acq_time": row.get("acq_time", ""),
                "satellite": row.get("satellite", ""),
            })

        # Sort by fire radiative power descending, take top 100
        hotspots.sort(key=lambda h: h["frp"], reverse=True)
        return hotspots[:100]
    except Exception as e:
        print(f"[conflict_monitor] FIRMS fetch failed: {e}")
        return []


# -- News fetcher --------------------------------------------------------------

async def _fetch_conflict_news(
    client: httpx.AsyncClient, source_id: str
) -> list[dict]:
    """Fetch geopolitical news from a single RSS feed."""
    source = NEWS_SOURCES.get(source_id)
    if not source:
        return []
    return await _parse_rss(client, source["url"])


# -- Main entry point ----------------------------------------------------------

async def fetch_conflict_data() -> dict:
    """Fetch live conflict events, thermal anomalies, and news. NO CACHING."""
    try:
        async with httpx.AsyncClient(headers=_HTTP_HEADERS) as client:
            # Launch all fetches in parallel
            acled_task = _fetch_acled(client)
            firms_task = _fetch_firms_hotspots(client)
            news_tasks = {
                sid: _fetch_conflict_news(client, sid) for sid in NEWS_SOURCES
            }

            all_tasks = [acled_task, firms_task] + list(news_tasks.values())
            results = await asyncio.gather(*all_tasks, return_exceptions=True)

            # Unpack results
            conflicts = results[0] if not isinstance(results[0], Exception) else []
            hotspots = results[1] if not isinstance(results[1], Exception) else []

            news = {}
            for idx, sid in enumerate(news_tasks):
                result = results[2 + idx]
                if isinstance(result, Exception):
                    print(f"[conflict_monitor] News fetch failed for {sid}: {result}")
                    news[sid] = []
                else:
                    news[sid] = result

        sources = {
            sid: {"name": src["name"], "color": src["color"]}
            for sid, src in NEWS_SOURCES.items()
        }

        return {
            "conflicts": conflicts,
            "thermal_hotspots": hotspots,
            "conflict_count": len(conflicts),
            "hotspot_count": len(hotspots),
            "news": news,
            "sources": sources,
            "fetched_at": datetime.utcnow().isoformat() + "Z",
        }

    except Exception as e:
        print(f"[conflict_monitor] Critical error: {e}")
        return {
            "conflicts": [],
            "thermal_hotspots": [],
            "conflict_count": 0,
            "hotspot_count": 0,
            "news": {sid: [] for sid in NEWS_SOURCES},
            "sources": {
                sid: {"name": src["name"], "color": src["color"]}
                for sid, src in NEWS_SOURCES.items()
            },
            "fetched_at": datetime.utcnow().isoformat() + "Z",
            "error": str(e),
        }


# -- Helpers -------------------------------------------------------------------

def _safe_float(val) -> float:
    """Convert a value to float, returning 0.0 on failure."""
    try:
        return float(val)
    except (TypeError, ValueError):
        return 0.0


def _safe_int(val) -> int:
    """Convert a value to int, returning 0 on failure."""
    try:
        return int(val)
    except (TypeError, ValueError):
        return 0


def _truncate(text: str, max_len: int) -> str:
    """Truncate text to max_len characters."""
    if len(text) <= max_len:
        return text
    return text[:max_len] + "..."
