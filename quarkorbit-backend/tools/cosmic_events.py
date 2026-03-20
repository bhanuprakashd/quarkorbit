"""
Cosmic Event Detector — Live feeds from GraceDB (gravitational waves),
NASA DONKI (solar flares/CMEs), NeoWs (asteroids), and ATel (transients).
All sources are free and public.
"""

import asyncio
import re
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 1800  # 30 minutes

NASA_API_KEY_DEFAULT = "DEMO_KEY"


async def _fetch_gracedb_events(client: httpx.AsyncClient) -> list[dict]:
    """Fetch recent gravitational wave candidates from LIGO/Virgo GraceDB."""
    try:
        resp = await client.get(
            "https://gracedb.ligo.org/api/superevents/?format=json",
            params={"sort": "-created", "count": 10},
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()
        events = []
        for e in data.get("superevents", [])[:10]:
            events.append({
                "id": e.get("superevent_id", ""),
                "category": "gravitational_wave",
                "title": f"Gravitational Wave Candidate {e.get('superevent_id', '')}",
                "date": e.get("created", ""),
                "url": f"https://gracedb.ligo.org/superevents/{e.get('superevent_id', '')}/view/",
                "severity": "high",
                "details": {
                    "far": e.get("far"),
                    "preferred_event": e.get("preferred_event"),
                    "category": e.get("category", ""),
                    "labels": e.get("labels", []),
                },
                "source": "LIGO/Virgo/KAGRA GraceDB",
            })
        return events
    except Exception as e:
        print(f"[cosmic_events] GraceDB fetch failed: {e}")
        return []


async def _fetch_donki_flares(client: httpx.AsyncClient, api_key: str) -> list[dict]:
    """Fetch recent solar flares from NASA DONKI."""
    try:
        end = datetime.utcnow()
        start = end - timedelta(days=7)
        resp = await client.get(
            "https://api.nasa.gov/DONKI/FLR",
            params={
                "startDate": start.strftime("%Y-%m-%d"),
                "endDate": end.strftime("%Y-%m-%d"),
                "api_key": api_key,
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        flares = resp.json()
        events = []
        for f in (flares or [])[:10]:
            class_type = f.get("classType", "")
            severity = "critical" if class_type.startswith("X") else (
                "high" if class_type.startswith("M") else (
                    "medium" if class_type.startswith("C") else "low"
                )
            )
            events.append({
                "id": f"FLR-{f.get('flrID', '')}",
                "category": "solar_flare",
                "title": f"Solar Flare {class_type}",
                "date": f.get("beginTime", ""),
                "url": f.get("link", "https://kauai.ccmc.gsfc.nasa.gov/DONKI/"),
                "severity": severity,
                "details": {
                    "class": class_type,
                    "peak_time": f.get("peakTime"),
                    "end_time": f.get("endTime"),
                    "source_location": f.get("sourceLocation"),
                    "active_region": f.get("activeRegionNum"),
                },
                "source": "NASA DONKI",
            })
        return events
    except Exception as e:
        print(f"[cosmic_events] DONKI flares fetch failed: {e}")
        return []


async def _fetch_donki_cmes(client: httpx.AsyncClient, api_key: str) -> list[dict]:
    """Fetch recent coronal mass ejections from NASA DONKI."""
    try:
        end = datetime.utcnow()
        start = end - timedelta(days=14)
        resp = await client.get(
            "https://api.nasa.gov/DONKI/CME",
            params={
                "startDate": start.strftime("%Y-%m-%d"),
                "endDate": end.strftime("%Y-%m-%d"),
                "api_key": api_key,
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        cmes = resp.json()
        events = []
        for c in (cmes or [])[:10]:
            speed = 0
            if c.get("cmeAnalyses"):
                speed = c["cmeAnalyses"][0].get("speed", 0) if c["cmeAnalyses"] else 0
            severity = "critical" if speed > 1500 else "high" if speed > 1000 else "medium" if speed > 500 else "low"
            events.append({
                "id": f"CME-{c.get('activityID', '')}",
                "category": "cme",
                "title": f"Coronal Mass Ejection ({speed} km/s)" if speed else "Coronal Mass Ejection",
                "date": c.get("startTime", ""),
                "url": c.get("link", "https://kauai.ccmc.gsfc.nasa.gov/DONKI/"),
                "severity": severity,
                "details": {
                    "speed_km_s": speed,
                    "note": c.get("note", ""),
                    "source_location": c.get("sourceLocation"),
                },
                "source": "NASA DONKI",
            })
        return events
    except Exception as e:
        print(f"[cosmic_events] DONKI CME fetch failed: {e}")
        return []


async def _fetch_donki_storms(client: httpx.AsyncClient, api_key: str) -> list[dict]:
    """Fetch geomagnetic storms from NASA DONKI."""
    try:
        end = datetime.utcnow()
        start = end - timedelta(days=30)
        resp = await client.get(
            "https://api.nasa.gov/DONKI/GST",
            params={
                "startDate": start.strftime("%Y-%m-%d"),
                "endDate": end.strftime("%Y-%m-%d"),
                "api_key": api_key,
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        storms = resp.json()
        events = []
        for s in (storms or [])[:10]:
            kp_index = 0
            if s.get("allKpIndex"):
                kp_index = max((k.get("kpIndex", 0) for k in s["allKpIndex"]), default=0)
            severity = "critical" if kp_index >= 8 else "high" if kp_index >= 6 else "medium" if kp_index >= 4 else "low"
            events.append({
                "id": f"GST-{s.get('gstID', '')}",
                "category": "geomagnetic_storm",
                "title": f"Geomagnetic Storm (Kp {kp_index})",
                "date": s.get("startTime", ""),
                "url": s.get("link", "https://kauai.ccmc.gsfc.nasa.gov/DONKI/"),
                "severity": severity,
                "details": {"kp_index": kp_index},
                "source": "NASA DONKI",
            })
        return events
    except Exception as e:
        print(f"[cosmic_events] DONKI storms fetch failed: {e}")
        return []


async def _fetch_neo_approaches(client: httpx.AsyncClient, api_key: str) -> list[dict]:
    """Fetch near-Earth object close approaches from NASA NeoWs."""
    try:
        today = datetime.utcnow()
        resp = await client.get(
            "https://api.nasa.gov/neo/rest/v1/feed",
            params={
                "start_date": today.strftime("%Y-%m-%d"),
                "end_date": (today + timedelta(days=7)).strftime("%Y-%m-%d"),
                "api_key": api_key,
            },
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()
        events = []
        for date_str, neos in data.get("near_earth_objects", {}).items():
            for neo in neos:
                hazardous = neo.get("is_potentially_hazardous_asteroid", False)
                approach = neo.get("close_approach_data", [{}])[0] if neo.get("close_approach_data") else {}
                miss_km = float(approach.get("miss_distance", {}).get("kilometers", 0))
                diameter = neo.get("estimated_diameter", {}).get("meters", {})
                max_diam = diameter.get("estimated_diameter_max", 0)
                severity = "critical" if hazardous and miss_km < 5_000_000 else (
                    "high" if hazardous else "medium" if miss_km < 10_000_000 else "low"
                )
                events.append({
                    "id": f"NEO-{neo.get('id', '')}",
                    "category": "neo_approach",
                    "title": f"NEO {neo.get('name', 'Unknown')} Close Approach",
                    "date": approach.get("close_approach_date_full", date_str),
                    "url": neo.get("nasa_jpl_url", ""),
                    "severity": severity,
                    "details": {
                        "name": neo.get("name"),
                        "hazardous": hazardous,
                        "miss_distance_km": round(miss_km),
                        "velocity_km_s": round(float(approach.get("relative_velocity", {}).get("kilometers_per_second", 0)), 1),
                        "diameter_m": round(max_diam, 1),
                    },
                    "source": "NASA NeoWs",
                })
        # Sort by severity
        sev_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
        events.sort(key=lambda e: sev_order.get(e["severity"], 4))
        return events[:15]
    except Exception as e:
        print(f"[cosmic_events] NeoWs fetch failed: {e}")
        return []


async def _fetch_atel_alerts(client: httpx.AsyncClient) -> list[dict]:
    """Fetch recent astronomical telegrams (supernovae, FRBs, etc.)."""
    try:
        resp = await client.get(
            "https://www.astronomerstelegram.org/?rss+page",
            timeout=15.0,
        )
        resp.raise_for_status()
        root = ET.fromstring(resp.text)
        events = []
        for item in root.findall(".//item")[:10]:
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            desc = (item.findtext("description") or "").strip()
            desc = re.sub(r"<[^>]+>", "", desc).strip()
            if len(desc) > 200:
                desc = desc[:200] + "..."

            # Detect event type from title
            title_lower = title.lower()
            if any(w in title_lower for w in ["supernova", "sn ", "sn2"]):
                cat = "supernova"
            elif any(w in title_lower for w in ["frb", "fast radio burst"]):
                cat = "fast_radio_burst"
            elif any(w in title_lower for w in ["grb", "gamma-ray burst"]):
                cat = "gamma_ray_burst"
            elif any(w in title_lower for w in ["nova", "outburst", "eruption"]):
                cat = "nova"
            elif any(w in title_lower for w in ["tde", "tidal disruption"]):
                cat = "tidal_disruption"
            else:
                cat = "transient"

            date_str = ""
            if pub_date:
                for fmt in ("%a, %d %b %Y %H:%M:%S %z", "%a, %d %b %Y %H:%M:%S %Z"):
                    try:
                        dt = datetime.strptime(pub_date.strip(), fmt)
                        date_str = dt.strftime("%Y-%m-%dT%H:%M:%SZ")
                        break
                    except ValueError:
                        continue

            if title:
                events.append({
                    "id": f"ATel-{link.split('=')[-1] if '=' in link else len(events)}",
                    "category": cat,
                    "title": title,
                    "date": date_str,
                    "url": link,
                    "severity": "medium",
                    "details": {"summary": desc},
                    "source": "ATel",
                })
        return events
    except Exception as e:
        print(f"[cosmic_events] ATel fetch failed: {e}")
        return []


async def fetch_all_events() -> dict:
    """Fetch all cosmic events from all sources. Cached 30 minutes."""
    import os
    cache_key = "all_events"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    api_key = os.environ.get("NASA_API_KEY", NASA_API_KEY_DEFAULT)

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (cosmic event detector)"},
        ) as client:
            results = await asyncio.gather(
                _fetch_gracedb_events(client),
                _fetch_donki_flares(client, api_key),
                _fetch_donki_cmes(client, api_key),
                _fetch_donki_storms(client, api_key),
                _fetch_neo_approaches(client, api_key),
                _fetch_atel_alerts(client),
                return_exceptions=True,
            )

        all_events = []
        source_stats = {}
        sources = ["gracedb", "solar_flares", "cmes", "geomagnetic", "neo", "atel"]
        for source_name, result in zip(sources, results):
            if isinstance(result, Exception):
                print(f"[cosmic_events] {source_name} failed: {result}")
                source_stats[source_name] = 0
            else:
                all_events.extend(result)
                source_stats[source_name] = len(result)

        # Sort by date (most recent first)
        all_events.sort(key=lambda e: e.get("date", ""), reverse=True)

        # Summary stats
        severity_counts = {}
        category_counts = {}
        for e in all_events:
            sev = e.get("severity", "unknown")
            cat = e.get("category", "unknown")
            severity_counts[sev] = severity_counts.get(sev, 0) + 1
            category_counts[cat] = category_counts.get(cat, 0) + 1

        data = {
            "events": all_events,
            "total": len(all_events),
            "sources": source_stats,
            "severity_summary": severity_counts,
            "category_summary": category_counts,
            "cached_at": datetime.utcnow().isoformat() + "Z",
        }

        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[cosmic_events] Critical error: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {"events": [], "total": 0, "error": str(e)}
