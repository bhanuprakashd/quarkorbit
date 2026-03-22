"""
SatNet Optimizer — Satellite constellation coverage analysis using real TLE data.
Computes coverage grids, gap analysis, and link budgets.
"""

import asyncio
import math
import time
from datetime import datetime

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 3600  # 1 hour for TLEs, coverage grids

EARTH_RADIUS_KM = 6371.0

# ── Constellation TLE sources (CelesTrak) ─────────────────────────────
CONSTELLATIONS = {
    "starlink": {
        "name": "Starlink",
        "operator": "SpaceX",
        "url": "https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle",
        "altitude_km": 550,
        "frequency_ghz": 12.0,
        "color": "#1e90ff",
        "min_elevation_deg": 25,
    },
    "oneweb": {
        "name": "OneWeb",
        "operator": "Eutelsat OneWeb",
        "url": "https://celestrak.org/NORAD/elements/gp.php?GROUP=oneweb&FORMAT=tle",
        "altitude_km": 1200,
        "frequency_ghz": 12.5,
        "color": "#ff6600",
        "min_elevation_deg": 30,
    },
    "gps": {
        "name": "GPS",
        "operator": "US Space Force",
        "url": "https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=tle",
        "altitude_km": 20200,
        "frequency_ghz": 1.575,
        "color": "#22c55e",
        "min_elevation_deg": 5,
    },
    "galileo": {
        "name": "Galileo",
        "operator": "ESA / EU",
        "url": "https://celestrak.org/NORAD/elements/gp.php?GROUP=galileo&FORMAT=tle",
        "altitude_km": 23222,
        "frequency_ghz": 1.575,
        "color": "#003da5",
        "min_elevation_deg": 5,
    },
    "glonass": {
        "name": "GLONASS",
        "operator": "Roscosmos",
        "url": "https://celestrak.org/NORAD/elements/gp.php?GROUP=glonass-ops&FORMAT=tle",
        "altitude_km": 19130,
        "frequency_ghz": 1.602,
        "color": "#d32f2f",
        "min_elevation_deg": 5,
    },
    "iridium": {
        "name": "Iridium NEXT",
        "operator": "Iridium Communications",
        "url": "https://celestrak.org/NORAD/elements/gp.php?GROUP=iridium-NEXT&FORMAT=tle",
        "altitude_km": 780,
        "frequency_ghz": 1.621,
        "color": "#7c3aed",
        "min_elevation_deg": 8,
    },
    "beidou": {
        "name": "BeiDou",
        "operator": "CNSA",
        "url": "https://celestrak.org/NORAD/elements/gp.php?GROUP=beidou&FORMAT=tle",
        "altitude_km": 21528,
        "frequency_ghz": 1.561,
        "color": "#de2910",
        "min_elevation_deg": 5,
    },
}


def _parse_tles(text: str) -> list[dict]:
    """Parse TLE text into satellite records with basic orbital elements."""
    lines = [l.strip() for l in text.strip().split("\n") if l.strip()]
    sats = []
    i = 0
    while i < len(lines) - 2:
        name = lines[i]
        line1 = lines[i + 1]
        line2 = lines[i + 2]
        if not line1.startswith("1") or not line2.startswith("2"):
            i += 1
            continue
        try:
            inclination = float(line2[8:16])
            raan = float(line2[17:25])
            eccentricity = float("0." + line2[26:33])
            arg_perigee = float(line2[34:42])
            mean_anomaly = float(line2[43:51])
            mean_motion = float(line2[52:63])  # revs/day

            # Compute semi-major axis from mean motion
            mu = 398600.4418  # km³/s²
            n = mean_motion * 2 * math.pi / 86400  # rad/s
            a = (mu / (n * n)) ** (1 / 3) if n > 0 else EARTH_RADIUS_KM + 500

            sats.append({
                "name": name.strip(),
                "inclination": inclination,
                "raan": raan,
                "eccentricity": eccentricity,
                "arg_perigee": arg_perigee,
                "mean_anomaly": mean_anomaly,
                "mean_motion": mean_motion,
                "semi_major_axis_km": round(a, 1),
                "altitude_km": round(a - EARTH_RADIUS_KM, 1),
            })
        except (ValueError, IndexError):
            pass
        i += 3
    return sats


def _compute_coverage_footprint_radius_km(altitude_km: float, min_elevation_deg: float = 10) -> float:
    """Compute ground coverage radius for a satellite at given altitude."""
    el = math.radians(min_elevation_deg)
    # Earth central angle to horizon at min elevation
    rho = math.asin(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + altitude_km) * math.cos(el)) - el
    return EARTH_RADIUS_KM * rho


def _propagate_simple(sat: dict, t_minutes: float) -> tuple[float, float]:
    """Simple propagation: compute sub-satellite lat/lon at time offset."""
    # This is an approximation using mean elements
    n = sat["mean_motion"] * 360 / 1440  # degrees per minute
    M = (sat["mean_anomaly"] + n * t_minutes) % 360

    # Approximate true anomaly (for low eccentricity)
    E = M + math.degrees(sat["eccentricity"] * math.sin(math.radians(M)))
    nu = E  # For small eccentricity

    # Argument of latitude
    u = (sat["arg_perigee"] + nu) % 360

    # Sub-satellite point
    inc = math.radians(sat["inclination"])
    raan_rate = -0.0  # Simplified, ignoring J2 for coverage grid
    raan = (sat["raan"] + raan_rate * t_minutes) % 360

    lat = math.degrees(math.asin(math.sin(inc) * math.sin(math.radians(u))))

    # Longitude (accounting for Earth rotation)
    earth_rot = 360 / 1440  # degrees per minute
    lon_inertial = math.degrees(
        math.atan2(
            math.cos(inc) * math.sin(math.radians(u)),
            math.cos(math.radians(u))
        )
    )
    lon = (raan + lon_inertial - earth_rot * t_minutes) % 360
    if lon > 180:
        lon -= 360

    return lat, lon


def _compute_coverage_grid(sats: list[dict], config: dict, grid_resolution: int = 10) -> dict:
    """Compute coverage grid for a constellation at current time."""
    altitude = config["altitude_km"]
    min_el = config.get("min_elevation_deg", 10)
    footprint_radius_km = _compute_coverage_footprint_radius_km(altitude, min_el)
    footprint_deg = footprint_radius_km / 111.32  # approximate deg

    # Create lat/lon grid
    lats = list(range(-90, 91, grid_resolution))
    lons = list(range(-180, 181, grid_resolution))

    # Propagate all satellites to current positions
    positions = []
    for sat in sats:
        lat, lon = _propagate_simple(sat, 0)
        positions.append((lat, lon))

    # Count visible satellites at each grid point
    grid = []
    total_covered = 0
    total_points = 0
    gap_regions = []

    for lat in lats:
        for lon in lons:
            count = 0
            for slat, slon in positions:
                # Great circle distance approximation
                dlat = lat - slat
                dlon = lon - slon
                if abs(dlon) > 180:
                    dlon = 360 - abs(dlon)
                dist_deg = math.sqrt(dlat ** 2 + (dlon * math.cos(math.radians(lat))) ** 2)
                if dist_deg < footprint_deg:
                    count += 1
            grid.append({"lat": lat, "lon": lon, "count": count})
            total_points += 1
            if count > 0:
                total_covered += 1
            elif abs(lat) < 70:  # Only report gaps outside polar regions
                gap_regions.append({"lat": lat, "lon": lon})

    coverage_pct = round(total_covered / max(total_points, 1) * 100, 1)

    return {
        "grid": grid,
        "coverage_percent": coverage_pct,
        "gap_regions": gap_regions[:20],
        "footprint_radius_km": round(footprint_radius_km, 1),
        "total_satellites": len(sats),
    }


async def fetch_constellation_data(constellation_id: str) -> dict:
    """Fetch TLE data for a constellation and compute coverage."""
    cache_key = f"constellation:{constellation_id}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    config = CONSTELLATIONS.get(constellation_id)
    if not config:
        return {"error": f"Unknown constellation: {constellation_id}"}

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(config["url"])
            resp.raise_for_status()
            sats = _parse_tles(resp.text)

        # Limit for coverage computation (Starlink has 7000+)
        sats_for_coverage = sats[:500]  # Use first 500 for grid computation
        coverage = _compute_coverage_grid(sats_for_coverage, config)

        # Link budget at various elevations
        link_budget = []
        for el in [5, 10, 20, 30, 45, 60, 90]:
            slant_range = config["altitude_km"] / math.sin(math.radians(el))
            fspl = 20 * math.log10(slant_range * 1000) + 20 * math.log10(config["frequency_ghz"] * 1e9) + 20 * math.log10(4 * math.pi / 3e8)
            link_budget.append({
                "elevation_deg": el,
                "slant_range_km": round(slant_range, 1),
                "free_space_path_loss_db": round(fspl, 1),
            })

        # Orbital stats
        altitudes = [s["altitude_km"] for s in sats]
        inclinations = [s["inclination"] for s in sats]

        data = {
            "constellation": {
                "id": constellation_id,
                **config,
                "url": None,  # Don't expose internal URL
            },
            "total_satellites": len(sats),
            "orbital_stats": {
                "avg_altitude_km": round(sum(altitudes) / max(len(altitudes), 1), 1),
                "min_altitude_km": round(min(altitudes)) if altitudes else 0,
                "max_altitude_km": round(max(altitudes)) if altitudes else 0,
                "avg_inclination": round(sum(inclinations) / max(len(inclinations), 1), 1),
            },
            "coverage": coverage,
            "link_budget": link_budget,
            "cached_at": datetime.utcnow().isoformat() + "Z",
        }

        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[satnet] Failed to fetch {constellation_id}: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {"error": str(e), "constellation": {"id": constellation_id, **config, "url": None}}


async def get_all_constellations_summary() -> dict:
    """Get summary data for all constellations (without coverage grids)."""
    cache_key = "all_summary"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    summaries = {}
    for cid, config in CONSTELLATIONS.items():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(config["url"])
                resp.raise_for_status()
                sats = _parse_tles(resp.text)

            altitudes = [s["altitude_km"] for s in sats]
            summaries[cid] = {
                "name": config["name"],
                "operator": config["operator"],
                "color": config["color"],
                "total_satellites": len(sats),
                "altitude_km": config["altitude_km"],
                "frequency_ghz": config["frequency_ghz"],
                "avg_altitude_km": round(sum(altitudes) / max(len(altitudes), 1), 1) if altitudes else config["altitude_km"],
            }
        except Exception as e:
            print(f"[satnet] Summary fetch failed for {cid}: {e}")
            summaries[cid] = {
                "name": config["name"],
                "operator": config["operator"],
                "color": config["color"],
                "total_satellites": 0,
                "altitude_km": config["altitude_km"],
                "frequency_ghz": config["frequency_ghz"],
                "error": str(e),
            }

    data = {"constellations": summaries, "cached_at": datetime.utcnow().isoformat() + "Z"}
    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data


def _great_circle_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Haversine great-circle distance in km."""
    r = EARTH_RADIUS_KM
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _compute_elevation_deg(observer_lat: float, observer_lon: float, sat_lat: float, sat_lon: float, altitude_km: float) -> float:
    """Approximate elevation angle from observer to satellite."""
    d = _great_circle_distance_km(observer_lat, observer_lon, sat_lat, sat_lon)
    if d < 1:
        return 90.0
    gamma = d / EARTH_RADIUS_KM  # Earth central angle in radians
    h = altitude_km
    R = EARTH_RADIUS_KM
    el = math.atan2(math.cos(gamma) - R / (R + h), math.sin(gamma))
    return math.degrees(el)


async def analyze_location(lat: float, lon: float) -> dict:
    """Analyze satellite coverage at a specific location across all constellations."""
    cache_key = f"location:{round(lat, 1)}:{round(lon, 1)}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    results = {}

    async with httpx.AsyncClient(timeout=30.0) as client:
        for cid, config in CONSTELLATIONS.items():
            try:
                # Check TLE cache first
                tle_key = f"tle:{cid}"
                if tle_key in _cache and now < _cache[tle_key]["expires"]:
                    sats = _cache[tle_key]["data"]
                else:
                    resp = await client.get(config["url"])
                    resp.raise_for_status()
                    sats = _parse_tles(resp.text)
                    _cache[tle_key] = {"data": sats, "expires": now + _CACHE_TTL}

                altitude = config["altitude_km"]
                min_el = config.get("min_elevation_deg", 10)
                footprint_km = _compute_coverage_footprint_radius_km(altitude, min_el)

                # Propagate all sats and find visible ones
                visible = []
                best_elevation = -90.0
                for sat in sats[:600]:  # Limit for perf
                    slat, slon = _propagate_simple(sat, 0)
                    dist_km = _great_circle_distance_km(lat, lon, slat, slon)
                    if dist_km < footprint_km * 1.2:
                        el = _compute_elevation_deg(lat, lon, slat, slon, altitude)
                        if el >= min_el:
                            slant_range = altitude / math.sin(math.radians(max(el, 1)))
                            fspl = 20 * math.log10(slant_range * 1000) + 20 * math.log10(config["frequency_ghz"] * 1e9) + 20 * math.log10(4 * math.pi / 3e8)
                            visible.append({
                                "name": sat["name"],
                                "elevation_deg": round(el, 1),
                                "distance_km": round(dist_km, 1),
                                "slant_range_km": round(slant_range, 1),
                                "path_loss_db": round(fspl, 1),
                            })
                            if el > best_elevation:
                                best_elevation = el

                visible.sort(key=lambda v: -v["elevation_deg"])

                # Signal quality score (0-100)
                if len(visible) == 0:
                    signal_score = 0
                else:
                    # Based on best elevation and redundancy
                    el_score = min(best_elevation / 60, 1.0) * 60  # up to 60 pts for elevation
                    redundancy_score = min(len(visible) / 6, 1.0) * 40  # up to 40 pts for redundancy
                    signal_score = round(el_score + redundancy_score)

                # 24h coverage timeline (check every 30 min)
                timeline = []
                for t_min in range(0, 1440, 30):
                    vis_count = 0
                    for sat in sats[:400]:
                        slat, slon = _propagate_simple(sat, t_min)
                        dist_km = _great_circle_distance_km(lat, lon, slat, slon)
                        if dist_km < footprint_km:
                            vis_count += 1
                    timeline.append({
                        "t_minutes": t_min,
                        "visible_count": vis_count,
                    })

                results[cid] = {
                    "name": config["name"],
                    "operator": config["operator"],
                    "color": config["color"],
                    "altitude_km": altitude,
                    "frequency_ghz": config["frequency_ghz"],
                    "total_in_constellation": len(sats),
                    "visible_now": len(visible),
                    "best_elevation_deg": round(best_elevation, 1) if visible else None,
                    "signal_quality_score": signal_score,
                    "visible_satellites": visible[:10],  # Top 10 by elevation
                    "timeline_24h": timeline,
                }
            except Exception as e:
                print(f"[satnet] Location analysis failed for {cid}: {e}")
                results[cid] = {
                    "name": config["name"],
                    "operator": config["operator"],
                    "color": config["color"],
                    "altitude_km": config["altitude_km"],
                    "frequency_ghz": config["frequency_ghz"],
                    "total_in_constellation": 0,
                    "visible_now": 0,
                    "best_elevation_deg": None,
                    "signal_quality_score": 0,
                    "visible_satellites": [],
                    "timeline_24h": [],
                    "error": str(e),
                }

    data = {
        "location": {"lat": lat, "lon": lon},
        "constellations": results,
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }
    _cache[cache_key] = {"data": data, "expires": now + 300}  # 5 min cache for location
    return data
