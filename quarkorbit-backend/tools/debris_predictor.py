"""
NASA NeoWs debris/NEO fetcher with in-memory cache.
Fetches close-approach data for the next 7 days and transforms
it into the DebrisObject schema expected by the frontend.
"""

import logging
import math
import os
import time
from datetime import date, timedelta
from typing import Optional

import requests

logger = logging.getLogger(__name__)

_CACHE_TTL = 3600  # seconds
_cache: dict = {"data": None, "expires": 0.0}

NASA_NEOWS_URL = "https://api.nasa.gov/neo/rest/v1/feed"


def compute_trajectory(neo_id: str, miss_distance_au: float, inclination: float = 0.0) -> list:
    """Compute 20 AU-scale trajectory points for a NEO approaching Earth (origin)."""
    angle = (hash(neo_id) % 360) * math.pi / 180
    inc = math.radians(inclination * 0.1)

    start = [
        miss_distance_au * 3 * math.cos(angle),
        miss_distance_au * 3 * math.sin(angle),
        miss_distance_au * math.sin(inc),
    ]
    end = [
        -miss_distance_au * math.cos(angle),
        -miss_distance_au * math.sin(angle),
        0.0,
    ]

    return [
        [
            start[0] + (end[0] - start[0]) * i / 19,
            start[1] + (end[1] - start[1]) * i / 19,
            start[2] + (end[2] - start[2]) * i / 19,
        ]
        for i in range(20)
    ]


def compute_risk_score(diameter_m: float, miss_distance_km: float) -> int:
    """Score 0-100 based on size and proximity. >50=HIGH, >30=MEDIUM, <=30=LOW."""
    size_score = min(50.0, diameter_m * 0.05)
    proximity_score = min(50.0, (1.0 / max(miss_distance_km, 1)) * 5e6)
    return min(100, int(size_score + proximity_score))


def transform_neo(neo: dict) -> Optional[dict]:
    """Transform a NASA NeoWs NEO object to the frontend DebrisObject schema.
    Returns None if the NEO lacks required orbital data."""
    if "orbital_data" not in neo:
        return None

    try:
        approach = neo["close_approach_data"][0]
        diam = neo["estimated_diameter"]["meters"]
        diameter_m = (diam["estimated_diameter_min"] + diam["estimated_diameter_max"]) / 2
        miss_km = float(approach["miss_distance"]["kilometers"])
        miss_au = float(approach["miss_distance"]["astronomical"])
        velocity = float(approach["relative_velocity"]["kilometers_per_second"])
        inclination = float(neo["orbital_data"].get("inclination", "0"))

        return {
            "id": neo["id"],
            "name": neo["name"],
            "diameter_m": round(diameter_m, 2),
            "velocity_km_s": round(velocity, 3),
            "miss_distance_km": round(miss_km, 1),
            "distance_au": round(miss_au, 6),
            "impact_probability": 0.001 if neo.get("is_potentially_hazardous_asteroid") else 0.0001,
            "risk_score": compute_risk_score(diameter_m, miss_km),
            "close_approach_date": approach["close_approach_date"],
            "orbit_class": neo["orbital_data"]["orbit_class"]["orbit_class_type"],
            "h_mag": float(neo.get("absolute_magnitude_h", 0)),
            "trajectory": compute_trajectory(neo["id"], miss_au, inclination),
        }
    except (KeyError, IndexError, ValueError, ZeroDivisionError) as exc:
        logger.warning("Skipping NEO %s: %s", neo.get("id", "?"), exc)
        return None


def fetch_debris() -> dict:
    """Fetch NEO close-approach data from NASA NeoWs. Cached for 1 hour."""
    now = time.time()
    if _cache["data"] is not None and now < _cache["expires"]:
        return _cache["data"]

    api_key = os.environ.get("NASA_API_KEY", "")
    if not api_key:
        return {
            "debris": [],
            "summary": {"total_objects": 0, "high_risk": 0, "medium_risk": 0, "low_risk": 0, "next_close_approach": ""},
            "error": "NASA_API_KEY not configured",
        }

    start = date.today()
    end = start + timedelta(days=7)

    try:
        resp = requests.get(
            NASA_NEOWS_URL,
            params={
                "start_date": start.isoformat(),
                "end_date": end.isoformat(),
                "api_key": api_key,
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
    except Exception as exc:
        logger.error("NASA NeoWs fetch failed: %s", exc)
        return {
            "debris": [],
            "summary": {"total_objects": 0, "high_risk": 0, "medium_risk": 0, "low_risk": 0, "next_close_approach": ""},
            "error": str(exc),
        }

    # Flatten all NEOs across all dates
    all_neos = []
    for daily_list in data.get("near_earth_objects", {}).values():
        for neo in daily_list:
            obj = transform_neo(neo)
            if obj is not None:
                all_neos.append(obj)

    # Sort by risk_score descending, take top 20
    all_neos.sort(key=lambda x: x["risk_score"], reverse=True)
    top = all_neos[:20]

    high = sum(1 for o in top if o["risk_score"] > 50)
    medium = sum(1 for o in top if 30 < o["risk_score"] <= 50)
    low = sum(1 for o in top if o["risk_score"] <= 30)

    sorted_by_date = sorted(top, key=lambda x: x["close_approach_date"])
    next_approach = sorted_by_date[0]["close_approach_date"] if sorted_by_date else ""

    result = {
        "debris": top,
        "summary": {
            "total_objects": len(top),
            "high_risk": high,
            "medium_risk": medium,
            "low_risk": low,
            "next_close_approach": next_approach,
        },
    }

    _cache["data"] = result
    _cache["expires"] = now + _CACHE_TTL
    return result
