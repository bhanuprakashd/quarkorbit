"""
Deep Space Network Live — Real-time monitoring of NASA's DSN antennas
communicating with spacecraft across the solar system.

Source: NASA DSN Now XML feed (free, no auth).
"""

import asyncio
import os
import time
import defusedxml.ElementTree as ET
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 30  # 30 seconds for near-real-time

DSN_XML_URL = "https://eyes.nasa.gov/dsn/data/dsn.xml"

# ── Spacecraft catalog (DSN target names → human-readable info) ──────

SPACECRAFT_INFO = {
    "VGR1": {"name": "Voyager 1", "mission": "Interstellar probe", "launched": 1977, "distance_au": 164.0},
    "VGR2": {"name": "Voyager 2", "mission": "Interstellar probe", "launched": 1977, "distance_au": 137.0},
    "MRO": {"name": "Mars Reconnaissance Orbiter", "mission": "Mars orbiter", "launched": 2005, "distance_au": 1.5},
    "MAVEN": {"name": "MAVEN", "mission": "Mars atmosphere study", "launched": 2013, "distance_au": 1.5},
    "MSL": {"name": "Curiosity Rover", "mission": "Mars surface exploration", "launched": 2011, "distance_au": 1.5},
    "M20": {"name": "Perseverance Rover", "mission": "Mars sample collection", "launched": 2020, "distance_au": 1.5},
    "NHPC": {"name": "New Horizons", "mission": "Kuiper Belt explorer", "launched": 2006, "distance_au": 58.0},
    "JNO": {"name": "Juno", "mission": "Jupiter orbiter", "launched": 2011, "distance_au": 5.2},
    "JUICE": {"name": "JUICE", "mission": "Jupiter icy moons explorer", "launched": 2023, "distance_au": 3.5},
    "PSYC": {"name": "Psyche", "mission": "Metal asteroid orbiter", "launched": 2023, "distance_au": 2.5},
    "LUCY": {"name": "Lucy", "mission": "Trojan asteroid explorer", "launched": 2021, "distance_au": 3.0},
    "SOHO": {"name": "SOHO", "mission": "Solar observatory", "launched": 1995, "distance_au": 0.01},
    "ACE": {"name": "ACE", "mission": "Solar wind monitor", "launched": 1997, "distance_au": 0.01},
    "SDO": {"name": "SDO", "mission": "Solar Dynamics Observatory", "launched": 2010, "distance_au": 0.0001},
    "JWST": {"name": "James Webb Space Telescope", "mission": "Infrared space telescope", "launched": 2021, "distance_au": 0.01},
    "CHDR": {"name": "Chandrayaan-3", "mission": "Lunar mission", "launched": 2023, "distance_au": 0.0026},
    "LRO": {"name": "Lunar Reconnaissance Orbiter", "mission": "Lunar mapping", "launched": 2009, "distance_au": 0.0026},
    "OSAP": {"name": "OSIRIS-APEX", "mission": "Asteroid sample return", "launched": 2016, "distance_au": 1.2},
    "EM1": {"name": "Artemis I Orion", "mission": "Lunar test flight", "launched": 2022, "distance_au": 0.0026},
    "DART": {"name": "DART", "mission": "Asteroid deflection test", "launched": 2021, "distance_au": 0.07},
    "CAPS": {"name": "Cassini (legacy)", "mission": "Saturn orbiter", "launched": 1997, "distance_au": 9.5},
    "SPP": {"name": "Parker Solar Probe", "mission": "Solar corona study", "launched": 2018, "distance_au": 0.05},
    "STER": {"name": "STEREO", "mission": "Solar observation", "launched": 2006, "distance_au": 1.0},
    "WIND": {"name": "Wind", "mission": "Solar wind study", "launched": 1994, "distance_au": 0.01},
    "EURC": {"name": "Europa Clipper", "mission": "Jupiter moon explorer", "launched": 2024, "distance_au": 4.0},
    "DSCO": {"name": "DSCOVR", "mission": "Earth/space weather monitor", "launched": 2015, "distance_au": 0.01},
}

# ── DSN Complex info ──────────────────────────────────────────────────

DSN_COMPLEXES = {
    "gdscc": {
        "name": "Goldstone",
        "location": "California, USA",
        "lat": 35.4267,
        "lng": -116.89,
        "timezone": "America/Los_Angeles",
    },
    "cdscc": {
        "name": "Canberra",
        "location": "ACT, Australia",
        "lat": -35.4014,
        "lng": 148.9817,
        "timezone": "Australia/Sydney",
    },
    "mdscc": {
        "name": "Madrid",
        "location": "Robledo, Spain",
        "lat": 40.4314,
        "lng": -4.2481,
        "timezone": "Europe/Madrid",
    },
}

# ── Parse DSN XML feed ────────────────────────────────────────────────

async def _fetch_dsn_data(client: httpx.AsyncClient) -> dict:
    """Fetch and parse NASA DSN Now XML feed."""
    try:
        resp = await client.get(DSN_XML_URL, timeout=15.0)
        resp.raise_for_status()
        root = ET.fromstring(resp.text)

        stations = []
        active_links = []
        timestamp = root.get("time", "")

        for dish in root.findall(".//dish"):
            dish_name = dish.get("name", "")
            azimuth = float(dish.get("azimuthAngle", 0))
            elevation = float(dish.get("elevationAngle", 0))
            wind_speed = float(dish.get("windSpeed", 0))
            is_active = False

            # Check for active signals (uplink/downlink)
            targets = []
            for signal in dish.findall(".//downSignal"):
                spacecraft = signal.get("spacecraft", "")
                if spacecraft and spacecraft != "NONE":
                    data_rate = float(signal.get("dataRate", 0))
                    frequency = float(signal.get("frequency", 0))
                    power = float(signal.get("power", 0))
                    signal_type = signal.get("signalType", "")

                    sc_info = SPACECRAFT_INFO.get(spacecraft, {})
                    target = {
                        "spacecraft_id": spacecraft,
                        "spacecraft_name": sc_info.get("name", spacecraft),
                        "mission": sc_info.get("mission", ""),
                        "distance_au": sc_info.get("distance_au"),
                        "data_rate_bps": data_rate,
                        "frequency_hz": frequency,
                        "power_dbm": power,
                        "signal_type": signal_type,
                        "direction": "downlink",
                    }
                    targets.append(target)
                    is_active = True

            for signal in dish.findall(".//upSignal"):
                spacecraft = signal.get("spacecraft", "")
                if spacecraft and spacecraft != "NONE":
                    data_rate = float(signal.get("dataRate", 0))
                    frequency = float(signal.get("frequency", 0))
                    power = float(signal.get("power", 0))

                    sc_info = SPACECRAFT_INFO.get(spacecraft, {})
                    target = {
                        "spacecraft_id": spacecraft,
                        "spacecraft_name": sc_info.get("name", spacecraft),
                        "mission": sc_info.get("mission", ""),
                        "distance_au": sc_info.get("distance_au"),
                        "data_rate_bps": data_rate,
                        "frequency_hz": frequency,
                        "power_dbm": power,
                        "direction": "uplink",
                    }
                    targets.append(target)
                    is_active = True

            station = {
                "name": dish_name,
                "azimuth_deg": round(azimuth, 1),
                "elevation_deg": round(elevation, 1),
                "wind_speed_mph": round(wind_speed, 1),
                "is_active": is_active,
                "targets": targets,
            }
            stations.append(station)

            for t in targets:
                active_links.append({
                    **t,
                    "antenna": dish_name,
                })

        # Group stations by complex
        complexes = {}
        for cid, cinfo in DSN_COMPLEXES.items():
            prefix_map = {"gdscc": "DSS", "cdscc": "DSS", "mdscc": "DSS"}
            # Goldstone: DSS-14, DSS-24, DSS-25, DSS-26
            # Canberra: DSS-34, DSS-35, DSS-36, DSS-43
            # Madrid: DSS-54, DSS-55, DSS-56, DSS-63, DSS-65
            complex_stations = []
            for s in stations:
                name = s["name"]
                # Map by DSS number ranges
                dss_num = 0
                if name.startswith("DSS"):
                    try:
                        dss_num = int(name.replace("DSS", "").replace("-", "").strip())
                    except ValueError:
                        pass

                if cid == "gdscc" and 10 <= dss_num <= 29:
                    complex_stations.append(s)
                elif cid == "cdscc" and 30 <= dss_num <= 49:
                    complex_stations.append(s)
                elif cid == "mdscc" and 50 <= dss_num <= 69:
                    complex_stations.append(s)

            complexes[cid] = {
                **cinfo,
                "stations": complex_stations,
                "active_count": sum(1 for s in complex_stations if s["is_active"]),
            }

        return {
            "timestamp": timestamp,
            "complexes": complexes,
            "active_links": active_links,
            "total_stations": len(stations),
            "total_active": sum(1 for s in stations if s["is_active"]),
            "spacecraft_contacted": list(set(t["spacecraft_name"] for t in active_links)),
        }

    except Exception as e:
        print(f"[dsn_live] DSN fetch failed: {e}")
        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "complexes": {},
            "active_links": [],
            "total_stations": 0,
            "total_active": 0,
            "spacecraft_contacted": [],
            "error": str(e),
        }


# ── AI Narrative ──────────────────────────────────────────────────────

async def _generate_dsn_narrative(active_links: list[dict]) -> str:
    """Generate AI narrative about current DSN activity."""
    if not active_links:
        return "The Deep Space Network is currently quiet — no active spacecraft communications detected."

    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        # Fallback narrative
        names = list(set(l["spacecraft_name"] for l in active_links))
        return f"NASA's Deep Space Network is currently communicating with {len(names)} spacecraft: {', '.join(names)}."

    spacecraft_list = []
    for l in active_links:
        rate = l.get("data_rate_bps", 0)
        rate_str = f"{rate:.0f} bps" if rate < 1000 else f"{rate/1000:.1f} kbps" if rate < 1e6 else f"{rate/1e6:.1f} Mbps"
        dist = l.get("distance_au")
        dist_str = f"{dist:.1f} AU away" if dist and dist > 0.01 else "near Earth"
        spacecraft_list.append(f"{l['spacecraft_name']} ({l['mission']}, {dist_str}, {l['direction']} at {rate_str})")

    prompt = f"""You are a space communications expert. Based on the current NASA Deep Space Network activity, write a 2-3 sentence summary for a general audience.

Currently active links:
{chr(10).join('- ' + s for s in spacecraft_list)}

Be specific about what each spacecraft is doing and why the communication is interesting. Mention distances when dramatic (e.g., Voyager). Keep it engaging."""

    try:
        model = os.environ.get("OPENROUTER_MODEL", "mistralai/mistral-small-2603")
        async with httpx.AsyncClient(timeout=15.0) as ai_client:
            resp = await ai_client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 200,
                    "temperature": 0.6,
                },
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"].strip()
    except Exception as e:
        print(f"[dsn_live] AI narrative failed: {e}")
        names = list(set(l["spacecraft_name"] for l in active_links))
        return f"NASA's Deep Space Network is actively communicating with {len(names)} spacecraft: {', '.join(names)}."


# ── Main entry point ──────────────────────────────────────────────────

async def get_dsn_live() -> dict:
    """Get current DSN status with AI narrative. Cached 30 seconds."""
    cache_key = "dsn_live"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    async with httpx.AsyncClient(
        headers={"User-Agent": "QuarkOrbit/1.0 (DSN monitor)"},
    ) as client:
        dsn_data = await _fetch_dsn_data(client)

    # Generate narrative (has its own caching via AI digest)
    narrative = await _generate_dsn_narrative(dsn_data.get("active_links", []))

    data = {
        **dsn_data,
        "narrative": narrative,
        "cached_at": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data
