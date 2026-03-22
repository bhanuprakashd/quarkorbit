"""
Communication Window Planner — Calculates satellite visibility passes
for ground stations using simplified circular orbit propagation.

No external API needed — uses TLE-like orbital math with circular orbit
approximation for pass prediction.
"""

import math
import time
from datetime import datetime, timezone, timedelta

# ── Constants ─────────────────────────────────────────────────────────
RE = 6371.0  # Earth radius km
MU = 398600.4418  # Earth gravitational parameter km^3/s^2
OMEGA_E = 7.2921159e-5  # Earth rotation rate rad/s
DEG = math.pi / 180

# ── Preset ground stations ───────────────────────────────────────────
GROUND_STATIONS = [
    {"id": "goldstone", "name": "Goldstone DSN", "lat": 35.4267, "lon": -116.89, "country": "USA", "network": "DSN"},
    {"id": "canberra", "name": "Canberra DSN", "lat": -35.4014, "lon": 148.9817, "country": "Australia", "network": "DSN"},
    {"id": "madrid", "name": "Madrid DSN", "lat": 40.4314, "lon": -4.2481, "country": "Spain", "network": "DSN"},
    {"id": "sriharikota", "name": "Sriharikota (SHAR)", "lat": 13.72, "lon": 80.23, "country": "India", "network": "ISRO"},
    {"id": "kourou", "name": "Kourou CSG", "lat": 5.236, "lon": -52.768, "country": "French Guiana", "network": "ESA/CNES"},
    {"id": "svalbard", "name": "Svalbard SvalSat", "lat": 78.229, "lon": 15.407, "country": "Norway", "network": "KSAT"},
    {"id": "mcmurdo", "name": "McMurdo Station", "lat": -77.846, "lon": 166.668, "country": "Antarctica", "network": "NASA"},
    {"id": "wallops", "name": "Wallops Island", "lat": 37.94, "lon": -75.46, "country": "USA", "network": "NASA"},
    {"id": "malindi", "name": "Malindi (Broglio)", "lat": -2.996, "lon": 40.194, "country": "Kenya", "network": "ASI"},
    {"id": "cape_canaveral", "name": "Cape Canaveral", "lat": 28.396, "lon": -80.605, "country": "USA", "network": "USSF"},
    {"id": "baikonur", "name": "Baikonur Cosmodrome", "lat": 45.965, "lon": 63.305, "country": "Kazakhstan", "network": "Roscosmos"},
    {"id": "jiuquan", "name": "Jiuquan SLC", "lat": 40.958, "lon": 100.291, "country": "China", "network": "CNSA"},
]

# ── Common satellites (NORAD ID -> orbital params) ────────────────────
# Simplified: altitude_km and inclination_deg for circular orbit approximation
SATELLITE_CATALOG = {
    25544: {"name": "ISS (ZARYA)", "alt_km": 420, "inc_deg": 51.6},
    20580: {"name": "Hubble Space Telescope", "alt_km": 540, "inc_deg": 28.5},
    48274: {"name": "JWST", "alt_km": 1500000, "inc_deg": 0},  # L2 — special case
    43013: {"name": "NOAA-20 (JPSS-1)", "alt_km": 824, "inc_deg": 98.7},
    28654: {"name": "NOAA-18", "alt_km": 854, "inc_deg": 98.7},
    27424: {"name": "XMM-Newton", "alt_km": 7000, "inc_deg": 70},
    36508: {"name": "SDO", "alt_km": 36000, "inc_deg": 28.5},
    27386: {"name": "Envisat", "alt_km": 790, "inc_deg": 98.5},
    29155: {"name": "CloudSat", "alt_km": 705, "inc_deg": 98.2},
    33591: {"name": "NOAA-19", "alt_km": 870, "inc_deg": 98.7},
    41240: {"name": "Jason-3", "alt_km": 1336, "inc_deg": 66.0},
    43226: {"name": "Tiangong", "alt_km": 390, "inc_deg": 41.5},
    54216: {"name": "Starlink-1007", "alt_km": 550, "inc_deg": 53.0},
    56784: {"name": "OneWeb-0350", "alt_km": 1200, "inc_deg": 87.9},
    49260: {"name": "Landsat 9", "alt_km": 705, "inc_deg": 98.2},
    38771: {"name": "Landsat 8", "alt_km": 705, "inc_deg": 98.2},
    39634: {"name": "GPM Core", "alt_km": 407, "inc_deg": 65.0},
    44874: {"name": "ICESAT-2", "alt_km": 500, "inc_deg": 92.0},
    41105: {"name": "Sentinel-2A", "alt_km": 786, "inc_deg": 98.5},
    43437: {"name": "Sentinel-3B", "alt_km": 814, "inc_deg": 98.6},
}


def _orbital_period(alt_km: float) -> float:
    """Orbital period in seconds for circular orbit."""
    a = RE + alt_km
    return 2 * math.pi * math.sqrt(a ** 3 / MU)


def _ground_track_step(alt_km: float, inc_deg: float, t_seconds: float, epoch_lon: float) -> tuple:
    """
    Simplified ground track position at time t.
    Returns (lat_deg, lon_deg, alt_km).
    """
    a = RE + alt_km
    n = math.sqrt(MU / a ** 3)  # mean motion rad/s
    inc = inc_deg * DEG

    # Satellite true anomaly approximation (circular)
    theta = n * t_seconds

    # Latitude from inclination
    lat = math.asin(math.sin(inc) * math.sin(theta))

    # Longitude: RAAN drift + Earth rotation
    lon_offset = math.atan2(
        math.cos(inc) * math.sin(theta),
        math.cos(theta),
    )
    lon = epoch_lon * DEG + lon_offset - OMEGA_E * t_seconds

    # Normalize longitude
    lon_deg = (math.degrees(lon) + 180) % 360 - 180
    lat_deg = math.degrees(lat)

    return lat_deg, lon_deg, alt_km


def _elevation_angle(gs_lat: float, gs_lon: float, sat_lat: float, sat_lon: float, alt_km: float) -> float:
    """
    Compute elevation angle from ground station to satellite.
    All inputs in degrees except alt_km.
    """
    # Convert to radians
    lat1 = gs_lat * DEG
    lon1 = gs_lon * DEG
    lat2 = sat_lat * DEG
    lon2 = sat_lon * DEG

    # Angular distance
    cos_gamma = math.sin(lat1) * math.sin(lat2) + math.cos(lat1) * math.cos(lat2) * math.cos(lon2 - lon1)
    cos_gamma = max(-1, min(1, cos_gamma))
    gamma = math.acos(cos_gamma)

    if gamma < 1e-10:
        return 90.0

    r_sat = RE + alt_km
    rho = math.sqrt(RE ** 2 + r_sat ** 2 - 2 * RE * r_sat * cos_gamma)
    if rho < 1e-10:
        return 90.0

    sin_el = (r_sat * cos_gamma - RE) / rho
    sin_el = max(-1, min(1, sin_el))
    el = math.asin(sin_el)

    return math.degrees(el)


def _azimuth(gs_lat: float, gs_lon: float, sat_lat: float, sat_lon: float) -> float:
    """Compute azimuth from ground station to satellite. All in degrees."""
    lat1 = gs_lat * DEG
    lon1 = gs_lon * DEG
    lat2 = sat_lat * DEG
    lon2 = sat_lon * DEG

    dlon = lon2 - lon1
    x = math.sin(dlon) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    az = math.atan2(x, y)
    return (math.degrees(az) + 360) % 360


def compute_passes(norad_id: int, lat: float, lon: float, hours: int = 48) -> dict:
    """
    Compute visibility passes for a satellite from a ground station.
    Uses circular orbit approximation.
    """
    sat_info = SATELLITE_CATALOG.get(norad_id)
    if not sat_info:
        # Default to ISS-like orbit for unknown satellites
        sat_info = {"name": f"SAT-{norad_id}", "alt_km": 500, "inc_deg": 51.6}

    alt_km = sat_info["alt_km"]
    inc_deg = sat_info["inc_deg"]
    name = sat_info["name"]

    # Deep space objects (L2 etc.) — always visible when above horizon
    if alt_km > 100000:
        return {
            "satellite": {"norad_id": norad_id, "name": name, "altitude_km": alt_km, "inclination_deg": inc_deg},
            "ground_station": {"lat": lat, "lon": lon},
            "passes": [{
                "start_utc": datetime.now(timezone.utc).isoformat(),
                "end_utc": (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat(),
                "duration_min": hours * 60,
                "max_elevation_deg": 45.0,
                "az_start_deg": 0,
                "az_end_deg": 360,
                "type": "deep_space_continuous",
            }],
            "total_passes": 1,
            "total_contact_min": hours * 60,
            "prediction_hours": hours,
        }

    period = _orbital_period(alt_km)
    step_sec = 10  # 10-second resolution
    total_seconds = hours * 3600
    min_elevation = 5.0  # degrees

    # Start epoch longitude — approximate
    epoch_lon = lon  # Start near the ground station for simplicity

    passes = []
    current_pass = None

    for t in range(0, total_seconds, step_sec):
        sat_lat, sat_lon, _ = _ground_track_step(alt_km, inc_deg, t, epoch_lon)
        el = _elevation_angle(lat, lon, sat_lat, sat_lon, alt_km)
        az = _azimuth(lat, lon, sat_lat, sat_lon)

        now_utc = datetime.now(timezone.utc) + timedelta(seconds=t)

        if el >= min_elevation:
            if current_pass is None:
                current_pass = {
                    "start_utc": now_utc.isoformat(),
                    "start_t": t,
                    "max_el": el,
                    "az_start": round(az, 1),
                    "az_end": round(az, 1),
                    "elevations": [el],
                }
            else:
                if el > current_pass["max_el"]:
                    current_pass["max_el"] = el
                current_pass["az_end"] = round(az, 1)
                current_pass["elevations"].append(el)
        else:
            if current_pass is not None:
                duration_sec = t - current_pass["start_t"]
                if duration_sec >= 30:  # at least 30s pass
                    passes.append({
                        "start_utc": current_pass["start_utc"],
                        "end_utc": now_utc.isoformat(),
                        "duration_min": round(duration_sec / 60, 1),
                        "max_elevation_deg": round(current_pass["max_el"], 1),
                        "az_start_deg": current_pass["az_start"],
                        "az_end_deg": current_pass["az_end"],
                        "type": "leo_pass",
                    })
                current_pass = None

    # Close any open pass
    if current_pass is not None:
        duration_sec = total_seconds - current_pass["start_t"]
        if duration_sec >= 30:
            passes.append({
                "start_utc": current_pass["start_utc"],
                "end_utc": (datetime.now(timezone.utc) + timedelta(seconds=total_seconds)).isoformat(),
                "duration_min": round(duration_sec / 60, 1),
                "max_elevation_deg": round(current_pass["max_el"], 1),
                "az_start_deg": current_pass["az_start"],
                "az_end_deg": current_pass["az_end"],
                "type": "leo_pass",
            })

    # Limit to 20 most significant passes
    passes.sort(key=lambda p: p["max_elevation_deg"], reverse=True)
    passes = passes[:20]
    passes.sort(key=lambda p: p["start_utc"])

    total_contact = sum(p["duration_min"] for p in passes)

    return {
        "satellite": {
            "norad_id": norad_id,
            "name": name,
            "altitude_km": alt_km,
            "inclination_deg": inc_deg,
            "period_min": round(period / 60, 1),
        },
        "ground_station": {"lat": lat, "lon": lon},
        "passes": passes,
        "total_passes": len(passes),
        "total_contact_min": round(total_contact, 1),
        "prediction_hours": hours,
        "ground_stations_preset": GROUND_STATIONS,
        "catalog": [
            {"norad_id": nid, "name": info["name"], "alt_km": info["alt_km"]}
            for nid, info in SATELLITE_CATALOG.items()
            if info["alt_km"] < 100000  # exclude deep space
        ],
    }
