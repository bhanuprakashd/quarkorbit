"""
Gravitational Wave Explorer — GWTC event catalog with AI narratives.
Uses GWOSC (Gravitational Wave Open Science Center) public API.
"""

import math
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 3600  # 1 hour

GWOSC_URL = "https://gwosc.org/eventapi/json/allevents/"

# Mass threshold for classification (solar masses)
NS_MAX_MASS = 3.0  # Neutron star upper limit


def _classify_event(m1: float | None, m2: float | None) -> str:
    """Classify merger type from component masses."""
    if m1 is None or m2 is None:
        return "Unknown"
    if m1 > NS_MAX_MASS and m2 > NS_MAX_MASS:
        return "BBH"  # Binary Black Hole
    if m1 <= NS_MAX_MASS and m2 <= NS_MAX_MASS:
        return "BNS"  # Binary Neutron Star
    return "NSBH"  # Neutron Star - Black Hole


def _gps_to_utc(gps_time: float) -> str:
    """Convert GPS time to UTC ISO string."""
    # GPS epoch: Jan 6, 1980 00:00:00 UTC
    # GPS-UTC offset: 18 leap seconds as of 2017+
    gps_epoch = 315964800  # Unix timestamp of GPS epoch
    leap_seconds = 18
    unix_time = gps_time + gps_epoch - leap_seconds
    try:
        dt = datetime.fromtimestamp(unix_time, tz=timezone.utc)
        return dt.strftime("%Y-%m-%d %H:%M:%S UTC")
    except (OSError, ValueError):
        return "Unknown"


def _generate_narrative(event: dict) -> str:
    """Generate a human-readable narrative for a GW event."""
    name = event["name"]
    etype = event["type"]
    m1 = event.get("mass_1")
    m2 = event.get("mass_2")
    dist = event.get("distance_mpc")
    redshift = event.get("redshift")
    final_mass = event.get("final_mass")
    chirp = event.get("chirp_mass")
    snr = event.get("snr")
    date = event.get("date_utc", "an unknown date")

    parts = [f"{name} was detected on {date}."]

    if etype == "BBH" and m1 and m2:
        parts.append(f"Two black holes — {m1:.1f} and {m2:.1f} solar masses — spiraled into each other and merged.")
        if final_mass:
            radiated = (m1 + m2) - final_mass
            parts.append(f"The collision produced a {final_mass:.1f} solar mass remnant black hole, radiating {radiated:.1f} solar masses of pure energy as gravitational waves.")
    elif etype == "BNS" and m1 and m2:
        parts.append(f"Two neutron stars — {m1:.1f} and {m2:.1f} solar masses — merged in a cataclysmic collision.")
        parts.append("This type of event can produce electromagnetic counterparts like kilonovae and short gamma-ray bursts.")
    elif etype == "NSBH" and m1 and m2:
        heavy, light = (m1, m2) if m1 > m2 else (m2, m1)
        parts.append(f"A {heavy:.1f} solar mass black hole consumed a {light:.1f} solar mass neutron star.")
    elif m1 and m2:
        parts.append(f"Two compact objects of {m1:.1f} and {m2:.1f} solar masses merged.")

    if dist:
        ly = dist * 3.2616e6  # Mpc to light-years
        if ly > 1e9:
            parts.append(f"The event occurred {dist:,.0f} Mpc ({ly / 1e9:.1f} billion light-years) away.")
        else:
            parts.append(f"The event occurred {dist:,.0f} Mpc ({ly / 1e6:.0f} million light-years) away.")

    if redshift:
        lookback_approx = redshift * 13.8 / (1 + redshift)  # Rough approximation
        parts.append(f"At redshift z={redshift:.2f}, we're seeing this merger as it happened roughly {lookback_approx:.1f} billion years ago.")

    if snr:
        if snr > 20:
            parts.append(f"With a network SNR of {snr:.1f}, this was a loud, high-confidence detection.")
        elif snr > 10:
            parts.append(f"Detected with a network SNR of {snr:.1f}.")

    if chirp:
        parts.append(f"The chirp mass — the key parameter governing the gravitational wave signal — was {chirp:.1f} solar masses.")

    return " ".join(parts)


def _parse_events(raw: dict) -> list[dict]:
    """Parse GWOSC events into clean format."""
    events_raw = raw.get("events", {})
    events = []
    seen_names = set()

    for key, ev in events_raw.items():
        name = ev.get("commonName", key.split("-v")[0])
        # Deduplicate: keep highest version per event name
        if name in seen_names:
            continue
        seen_names.add(name)

        catalog = ev.get("catalog.shortName", "")
        # Skip marginal detections for cleaner UX
        if "marginal" in catalog.lower():
            continue

        m1 = ev.get("mass_1_source")
        m2 = ev.get("mass_2_source")
        total_mass = ev.get("total_mass_source")
        final_mass = ev.get("final_mass_source")
        chirp_mass = ev.get("chirp_mass_source")
        distance = ev.get("luminosity_distance")
        redshift = ev.get("redshift")
        chi_eff = ev.get("chi_eff")
        snr = ev.get("network_matched_filter_snr")
        gps = ev.get("GPS")

        etype = _classify_event(m1, m2)
        date_utc = _gps_to_utc(gps) if gps else None

        event = {
            "name": name,
            "type": etype,
            "catalog": catalog,
            "gps_time": gps,
            "date_utc": date_utc,
            "mass_1": round(m1, 1) if m1 else None,
            "mass_2": round(m2, 1) if m2 else None,
            "total_mass": round(total_mass, 1) if total_mass else None,
            "final_mass": round(final_mass, 1) if final_mass else None,
            "chirp_mass": round(chirp_mass, 1) if chirp_mass else None,
            "distance_mpc": round(distance, 1) if distance else None,
            "redshift": round(redshift, 3) if redshift else None,
            "chi_eff": round(chi_eff, 2) if chi_eff else None,
            "snr": round(snr, 1) if snr else None,
            # Uncertainties
            "mass_1_upper": ev.get("mass_1_source_upper"),
            "mass_1_lower": ev.get("mass_1_source_lower"),
            "mass_2_upper": ev.get("mass_2_source_upper"),
            "mass_2_lower": ev.get("mass_2_source_lower"),
            "distance_upper": ev.get("luminosity_distance_upper"),
            "distance_lower": ev.get("luminosity_distance_lower"),
        }
        event["narrative"] = _generate_narrative(event)
        events.append(event)

    # Sort by GPS time (most recent first)
    events.sort(key=lambda e: e.get("gps_time") or 0, reverse=True)
    return events


async def get_gw_events() -> dict:
    """Fetch and parse all gravitational wave events."""
    cache_key = "gw_events"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(GWOSC_URL)
            resp.raise_for_status()
            raw = resp.json()

        events = _parse_events(raw)

        # Stats
        types = {}
        masses = []
        distances = []
        for e in events:
            t = e["type"]
            types[t] = types.get(t, 0) + 1
            if e["mass_1"]:
                masses.append(e["mass_1"])
            if e["mass_2"]:
                masses.append(e["mass_2"])
            if e["distance_mpc"]:
                distances.append(e["distance_mpc"])

        data = {
            "events": events,
            "stats": {
                "total_events": len(events),
                "by_type": types,
                "mass_range": {
                    "min": round(min(masses), 1) if masses else 0,
                    "max": round(max(masses), 1) if masses else 0,
                    "median": round(sorted(masses)[len(masses) // 2], 1) if masses else 0,
                },
                "distance_range": {
                    "min_mpc": round(min(distances), 1) if distances else 0,
                    "max_mpc": round(max(distances), 1) if distances else 0,
                },
                "catalogs": list(set(e["catalog"] for e in events if e["catalog"])),
            },
            "cached_at": datetime.utcnow().isoformat() + "Z",
        }

        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[gw_explorer] Failed: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {"error": str(e), "events": [], "stats": {}}
