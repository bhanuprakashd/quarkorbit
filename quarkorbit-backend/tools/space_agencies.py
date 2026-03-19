"""
World Space Intelligence — scrape news from 7 major space agencies.
RSS feeds where available, HTML headline scraping as fallback.
All static mission/rocket/satellite data is hardcoded (changes rarely).
"""

import asyncio
import re
import time
import xml.etree.ElementTree as ET
from datetime import datetime

import httpx

# ── Agency metadata ──────────────────────────────────────────────────

AGENCIES = {
    "nasa": {"name": "NASA", "country": "United States", "color": "#0b3d91", "logo_emoji": "\U0001f1fa\U0001f1f8"},
    "esa": {"name": "ESA", "country": "Europe", "color": "#003da5", "logo_emoji": "\U0001f1ea\U0001f1fa"},
    "isro": {"name": "ISRO", "country": "India", "color": "#ff6f00", "logo_emoji": "\U0001f1ee\U0001f1f3"},
    "cnsa": {"name": "CNSA", "country": "China", "color": "#de2910", "logo_emoji": "\U0001f1e8\U0001f1f3"},
    "jaxa": {"name": "JAXA", "country": "Japan", "color": "#1a237e", "logo_emoji": "\U0001f1ef\U0001f1f5"},
    "cnes": {"name": "CNES", "country": "France", "color": "#002395", "logo_emoji": "\U0001f1eb\U0001f1f7"},
    "roscosmos": {"name": "Roscosmos", "country": "Russia", "color": "#d32f2f", "logo_emoji": "\U0001f1f7\U0001f1fa"},
}

# ── News source URLs ─────────────────────────────────────────────────

NEWS_SOURCES: dict[str, dict] = {
    "nasa": {"url": "https://www.nasa.gov/rss/dyn/breaking_news.xml", "type": "rss"},
    "esa": {"url": "https://www.esa.int/rssfeed/Our_Activities/Space_Science", "type": "rss"},
    "isro": {"url": "https://www.isro.gov.in/", "type": "html"},
    "jaxa": {"url": "https://global.jaxa.jp/press/", "type": "html"},
    "cnsa": {"url": "http://www.cnsa.gov.cn/english/n6465645/", "type": "html"},
    "cnes": {"url": "https://cnes.fr/en/news", "type": "html"},
    "roscosmos": {"url": "https://en.roscosmos.ru/", "type": "html"},
}

# ── Static data (missions, rockets, satellites) ──────────────────────

STATIC_DATA: dict[str, dict] = {
    "nasa": {
        "active_missions": [
            {"name": "Artemis Program", "type": "crewed", "status": "active", "launched": "2022"},
            {"name": "International Space Station", "type": "crewed station", "status": "active", "launched": "1998"},
            {"name": "James Webb Space Telescope", "type": "telescope", "status": "active", "launched": "2021-12-25"},
            {"name": "Perseverance Rover", "type": "rover", "status": "active", "launched": "2020-07-30"},
            {"name": "Voyager 1 & 2", "type": "deep space probe", "status": "active", "launched": "1977"},
            {"name": "OSIRIS-APEX", "type": "asteroid probe", "status": "active", "launched": "2016-09-08"},
            {"name": "Juno", "type": "orbiter", "status": "active", "launched": "2011-08-05"},
        ],
        "upcoming_missions": [
            {"name": "Artemis III", "type": "crewed lunar landing", "launch_date": "2026"},
            {"name": "Europa Clipper", "type": "orbiter", "launch_date": "2024-10-14"},
            {"name": "Dragonfly", "type": "rotorcraft lander", "launch_date": "2028"},
            {"name": "Nancy Grace Roman Telescope", "type": "telescope", "launch_date": "2027"},
        ],
        "rockets": [
            {"name": "SLS (Space Launch System)", "type": "super-heavy", "status": "operational", "payload_leo_kg": 95000},
            {"name": "Falcon 9 (SpaceX partner)", "type": "medium-lift", "status": "operational", "payload_leo_kg": 22800},
            {"name": "Falcon Heavy (SpaceX partner)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 63800},
            {"name": "Vulcan Centaur (ULA)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 27200},
        ],
        "satellites": [
            {"name": "Hubble Space Telescope", "type": "telescope", "orbit": "LEO", "status": "active"},
            {"name": "TESS", "type": "exoplanet hunter", "orbit": "HEO", "status": "active"},
            {"name": "GOES-16/17/18", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "Landsat 9", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "ICESat-2", "type": "earth science", "orbit": "LEO", "status": "active"},
        ],
    },
    "esa": {
        "active_missions": [
            {"name": "Juice", "type": "Jupiter orbiter", "status": "en route", "launched": "2023-04-14"},
            {"name": "Euclid", "type": "space telescope", "status": "active", "launched": "2023-07-01"},
            {"name": "Solar Orbiter", "type": "solar probe", "status": "active", "launched": "2020-02-10"},
            {"name": "BepiColombo", "type": "Mercury orbiter", "status": "en route", "launched": "2018-10-20"},
            {"name": "Gaia", "type": "astrometry", "status": "active", "launched": "2013-12-19"},
            {"name": "Mars Express", "type": "orbiter", "status": "active", "launched": "2003-06-02"},
        ],
        "upcoming_missions": [
            {"name": "Hera", "type": "asteroid mission", "launch_date": "2024-10-07"},
            {"name": "LISA", "type": "gravitational wave detector", "launch_date": "2035"},
            {"name": "Comet Interceptor", "type": "flyby", "launch_date": "2029"},
            {"name": "PLATO", "type": "exoplanet telescope", "launch_date": "2026"},
        ],
        "rockets": [
            {"name": "Ariane 6", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 21650},
            {"name": "Vega-C", "type": "light-lift", "status": "operational", "payload_leo_kg": 2300},
        ],
        "satellites": [
            {"name": "Sentinel-1/2/3", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Aeolus-2", "type": "wind measurement", "orbit": "LEO", "status": "planned"},
            {"name": "XMM-Newton", "type": "X-ray telescope", "orbit": "HEO", "status": "active"},
            {"name": "INTEGRAL", "type": "gamma-ray observatory", "orbit": "HEO", "status": "active"},
        ],
    },
    "isro": {
        "active_missions": [
            {"name": "Chandrayaan-3 Propulsion Module", "type": "lunar orbiter", "status": "active", "launched": "2023-07-14"},
            {"name": "Aditya-L1", "type": "solar observatory", "status": "active", "launched": "2023-09-02"},
            {"name": "Mars Orbiter Mission 1", "type": "orbiter", "status": "completed", "launched": "2013-11-05"},
            {"name": "AstroSat", "type": "space telescope", "status": "active", "launched": "2015-09-28"},
        ],
        "upcoming_missions": [
            {"name": "Gaganyaan", "type": "crewed spacecraft", "launch_date": "2026"},
            {"name": "Chandrayaan-4", "type": "lunar sample return", "launch_date": "2028"},
            {"name": "Shukrayaan-1", "type": "Venus orbiter", "launch_date": "2028"},
            {"name": "NISAR", "type": "earth observation", "launch_date": "2025"},
        ],
        "rockets": [
            {"name": "PSLV", "type": "medium-lift", "status": "operational", "payload_leo_kg": 3800},
            {"name": "GSLV Mk III (LVM3)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 10000},
            {"name": "SSLV", "type": "small-lift", "status": "operational", "payload_leo_kg": 500},
            {"name": "NGLV (Next Gen)", "type": "heavy-lift reusable", "status": "in development", "payload_leo_kg": 30000},
        ],
        "satellites": [
            {"name": "INSAT Series", "type": "communication", "orbit": "GEO", "status": "active"},
            {"name": "IRNSS/NavIC", "type": "navigation", "orbit": "GEO/GSO", "status": "active"},
            {"name": "Cartosat-3", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "RISAT-2B", "type": "radar imaging", "orbit": "LEO", "status": "active"},
            {"name": "EOS-06 (Oceansat-3)", "type": "ocean monitoring", "orbit": "LEO", "status": "active"},
        ],
    },
    "cnsa": {
        "active_missions": [
            {"name": "Tiangong Space Station", "type": "crewed station", "status": "active", "launched": "2021-04-29"},
            {"name": "Chang'e-6", "type": "lunar sample return", "status": "completed", "launched": "2024-05-03"},
            {"name": "Tianwen-1 / Zhurong", "type": "Mars orbiter+rover", "status": "active/hibernating", "launched": "2020-07-23"},
            {"name": "Chang'e-4", "type": "lunar far-side lander", "status": "active", "launched": "2018-12-07"},
        ],
        "upcoming_missions": [
            {"name": "Chang'e-7", "type": "lunar south pole", "launch_date": "2026"},
            {"name": "Tianwen-2", "type": "asteroid sample return", "launch_date": "2025"},
            {"name": "Xuntian Space Telescope", "type": "space telescope", "launch_date": "2025"},
            {"name": "ILRS (Int'l Lunar Research Station)", "type": "lunar base", "launch_date": "2030s"},
        ],
        "rockets": [
            {"name": "Long March 5", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 25000},
            {"name": "Long March 5B", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 22000},
            {"name": "Long March 7", "type": "medium-lift", "status": "operational", "payload_leo_kg": 13500},
            {"name": "Long March 9", "type": "super-heavy", "status": "in development", "payload_leo_kg": 150000},
        ],
        "satellites": [
            {"name": "BeiDou-3", "type": "navigation", "orbit": "MEO/GEO", "status": "active"},
            {"name": "Fengyun-4", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "Gaofen Series", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Zhongxing Series", "type": "communication", "orbit": "GEO", "status": "active"},
        ],
    },
    "jaxa": {
        "active_missions": [
            {"name": "SLIM", "type": "lunar lander", "status": "completed", "launched": "2023-09-07"},
            {"name": "XRISM", "type": "X-ray telescope", "status": "active", "launched": "2023-09-07"},
            {"name": "Hayabusa2 Extended", "type": "asteroid flyby", "status": "active", "launched": "2014-12-03"},
            {"name": "JAXA ISS Module (Kibo)", "type": "station module", "status": "active", "launched": "2008"},
        ],
        "upcoming_missions": [
            {"name": "MMX (Martian Moons eXploration)", "type": "Phobos sample return", "launch_date": "2026"},
            {"name": "DESTINY+", "type": "asteroid flyby", "launch_date": "2025"},
            {"name": "LiteBIRD", "type": "CMB telescope", "launch_date": "2032"},
            {"name": "LUPEX", "type": "lunar polar rover", "launch_date": "2025"},
        ],
        "rockets": [
            {"name": "H3", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 6500},
            {"name": "Epsilon-S", "type": "small-lift", "status": "in development", "payload_leo_kg": 600},
        ],
        "satellites": [
            {"name": "Himawari-9", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "ALOS-4", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "QZSS (Michibiki)", "type": "navigation", "orbit": "QZO", "status": "active"},
            {"name": "GOSAT-GW", "type": "greenhouse gas monitor", "orbit": "LEO", "status": "active"},
        ],
    },
    "cnes": {
        "active_missions": [
            {"name": "SVOM", "type": "gamma-ray burst observatory", "status": "active", "launched": "2024-06-22"},
            {"name": "MicroCarb", "type": "CO2 monitor", "status": "active", "launched": "2024"},
            {"name": "CSO (Composante Spatiale Optique)", "type": "military observation", "status": "active", "launched": "2018"},
            {"name": "CFOSAT", "type": "ocean wind/wave", "status": "active", "launched": "2018-10-29"},
        ],
        "upcoming_missions": [
            {"name": "MERLIN", "type": "methane monitor", "launch_date": "2028"},
            {"name": "MicroCarb-2", "type": "CO2 monitor", "launch_date": "2027"},
            {"name": "Ariane 6 (shared w/ ESA)", "type": "launcher program", "launch_date": "operational"},
        ],
        "rockets": [
            {"name": "Ariane 6 (co-developed w/ ESA)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 21650},
            {"name": "Vega-C (co-developed w/ ESA)", "type": "light-lift", "status": "operational", "payload_leo_kg": 2300},
        ],
        "satellites": [
            {"name": "Pleiades Neo", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "SPOT-7", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Syracuse IV", "type": "military communication", "orbit": "GEO", "status": "active"},
        ],
    },
    "roscosmos": {
        "active_missions": [
            {"name": "ISS (Russian Segment)", "type": "crewed station", "status": "active", "launched": "1998"},
            {"name": "Spektr-RG", "type": "X-ray telescope", "status": "active", "launched": "2019-07-13"},
            {"name": "Elektro-L No.4", "type": "weather satellite", "status": "active", "launched": "2023-02-05"},
        ],
        "upcoming_missions": [
            {"name": "Luna-26 (Luna-Resurs Orbiter)", "type": "lunar orbiter", "launch_date": "2027"},
            {"name": "Luna-27 (Luna-Resurs Lander)", "type": "lunar lander", "launch_date": "2028"},
            {"name": "ROS (Russian Orbital Station)", "type": "space station", "launch_date": "2027"},
        ],
        "rockets": [
            {"name": "Soyuz-2", "type": "medium-lift", "status": "operational", "payload_leo_kg": 8200},
            {"name": "Proton-M", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 23000},
            {"name": "Angara A5", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 24500},
        ],
        "satellites": [
            {"name": "GLONASS", "type": "navigation", "orbit": "MEO", "status": "active"},
            {"name": "Elektro-L", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "Resurs-P", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Luch (Olymp)", "type": "data relay", "orbit": "GEO", "status": "active"},
        ],
    },
}

# ── Cache ─────────────────────────────────────────────────────────────

_cache: dict = {"data": None, "expires": 0.0}
_CACHE_TTL = 3600  # 1 hour


# ── RSS parser ────────────────────────────────────────────────────────

async def _parse_rss(client: httpx.AsyncClient, url: str, limit: int = 5) -> list[dict]:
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
                    for fmt in ("%a, %d %b %Y %H:%M:%S %z", "%a, %d %b %Y %H:%M:%S %Z",
                                "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%d"):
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
        print(f"[space_agencies] RSS parse failed for {url}: {e}")
        return []


# ── HTML headline scraper ─────────────────────────────────────────────

async def _scrape_headlines(client: httpx.AsyncClient, url: str, limit: int = 5) -> list[dict]:
    """Scrape headlines from an HTML page using regex. Best-effort."""
    try:
        resp = await client.get(url, timeout=15.0, follow_redirects=True)
        resp.raise_for_status()
        html = resp.text

        items = []
        # Try to find links with text content in common news patterns
        # Pattern: <a href="...">headline text</a>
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

        seen_titles = set()
        for pattern in patterns:
            for match in re.finditer(pattern, html, re.IGNORECASE | re.DOTALL):
                if len(items) >= limit:
                    break
                link = match.group(1).strip()
                title = match.group(2).strip()
                title = re.sub(r"\s+", " ", title)
                # Skip nav/footer links
                if any(skip in title.lower() for skip in [
                    "home", "contact", "about", "menu", "login", "search",
                    "cookie", "privacy", "terms", "sitemap", "subscribe",
                    "more", "read more", "click here",
                ]):
                    continue
                if title in seen_titles or len(title) < 10:
                    continue
                seen_titles.add(title)
                # Make absolute URL
                if link.startswith("/"):
                    from urllib.parse import urlparse
                    parsed = urlparse(url)
                    link = f"{parsed.scheme}://{parsed.netloc}{link}"
                items.append({"title": title, "url": link, "date": "", "summary": ""})
            if len(items) >= limit:
                break

        return items[:limit]
    except Exception as e:
        print(f"[space_agencies] HTML scrape failed for {url}: {e}")
        return []


# ── Per-agency news fetcher ───────────────────────────────────────────

async def _fetch_agency_news(client: httpx.AsyncClient, agency_id: str) -> list[dict]:
    """Fetch news for a single agency."""
    source = NEWS_SOURCES.get(agency_id)
    if not source:
        return []
    if source["type"] == "rss":
        return await _parse_rss(client, source["url"])
    else:
        return await _scrape_headlines(client, source["url"])


# ── Main entry point ──────────────────────────────────────────────────

async def fetch_all_agencies() -> dict:
    """Fetch all agency data. Returns cached result if within TTL."""
    now = time.time()
    if _cache["data"] and now < _cache["expires"]:
        return _cache["data"]

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (space dashboard)"},
        ) as client:
            # Parallel fetch all agency news
            tasks = {aid: _fetch_agency_news(client, aid) for aid in AGENCIES}
            results = await asyncio.gather(*tasks.values(), return_exceptions=True)
            news_map = {}
            for aid, result in zip(tasks.keys(), results):
                if isinstance(result, Exception):
                    print(f"[space_agencies] Failed to fetch {aid}: {result}")
                    news_map[aid] = []
                else:
                    news_map[aid] = result

        # Build response
        agencies = {}
        for aid, meta in AGENCIES.items():
            static = STATIC_DATA.get(aid, {})
            agencies[aid] = {
                **meta,
                "news": news_map.get(aid, []),
                "active_missions": static.get("active_missions", []),
                "upcoming_missions": static.get("upcoming_missions", []),
                "rockets": static.get("rockets", []),
                "satellites": static.get("satellites", []),
            }

        data = {
            "agencies": agencies,
            "cached_at": datetime.utcnow().isoformat() + "Z",
        }

        _cache["data"] = data
        _cache["expires"] = now + _CACHE_TTL
        return data

    except Exception as e:
        print(f"[space_agencies] Critical error: {e}")
        if _cache["data"]:
            return _cache["data"]
        # Return static data only
        agencies = {}
        for aid, meta in AGENCIES.items():
            static = STATIC_DATA.get(aid, {})
            agencies[aid] = {
                **meta,
                "news": [],
                "active_missions": static.get("active_missions", []),
                "upcoming_missions": static.get("upcoming_missions", []),
                "rockets": static.get("rockets", []),
                "satellites": static.get("satellites", []),
            }
        return {"agencies": agencies, "cached_at": datetime.utcnow().isoformat() + "Z", "error": str(e)}
