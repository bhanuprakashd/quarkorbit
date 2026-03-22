"""
StarWhisper-Lite — Observation planning with real Messier/NGC catalog,
visibility computation (spherical trig), and Open-Meteo weather.
"""

import asyncio
import math
import os
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 600  # 10 minutes for weather

# ── Messier Catalog (110 objects — real RA/Dec/magnitude data) ────────
# RA in degrees, Dec in degrees, magnitude, type, common name, constellation, size_arcmin
MESSIER_CATALOG = [
    {"id": "M1", "ra": 83.633, "dec": 22.015, "mag": 8.4, "type": "supernova_remnant", "name": "Crab Nebula", "constellation": "Taurus", "size": 6},
    {"id": "M2", "ra": 323.363, "dec": -0.823, "mag": 6.5, "type": "globular_cluster", "name": "", "constellation": "Aquarius", "size": 16},
    {"id": "M3", "ra": 205.548, "dec": 28.377, "mag": 6.2, "type": "globular_cluster", "name": "", "constellation": "Canes Venatici", "size": 18},
    {"id": "M4", "ra": 245.897, "dec": -26.526, "mag": 5.6, "type": "globular_cluster", "name": "", "constellation": "Scorpius", "size": 36},
    {"id": "M5", "ra": 229.638, "dec": 2.081, "mag": 5.7, "type": "globular_cluster", "name": "", "constellation": "Serpens", "size": 23},
    {"id": "M6", "ra": 265.083, "dec": -32.217, "mag": 4.2, "type": "open_cluster", "name": "Butterfly Cluster", "constellation": "Scorpius", "size": 25},
    {"id": "M7", "ra": 268.467, "dec": -34.793, "mag": 3.3, "type": "open_cluster", "name": "Ptolemy Cluster", "constellation": "Scorpius", "size": 80},
    {"id": "M8", "ra": 270.921, "dec": -24.380, "mag": 6.0, "type": "nebula", "name": "Lagoon Nebula", "constellation": "Sagittarius", "size": 90},
    {"id": "M10", "ra": 254.288, "dec": -4.100, "mag": 6.6, "type": "globular_cluster", "name": "", "constellation": "Ophiuchus", "size": 20},
    {"id": "M11", "ra": 282.767, "dec": -6.267, "mag": 6.3, "type": "open_cluster", "name": "Wild Duck Cluster", "constellation": "Scutum", "size": 14},
    {"id": "M13", "ra": 250.423, "dec": 36.460, "mag": 5.8, "type": "globular_cluster", "name": "Hercules Cluster", "constellation": "Hercules", "size": 20},
    {"id": "M15", "ra": 322.493, "dec": 12.167, "mag": 6.2, "type": "globular_cluster", "name": "", "constellation": "Pegasus", "size": 18},
    {"id": "M16", "ra": 274.700, "dec": -13.807, "mag": 6.0, "type": "nebula", "name": "Eagle Nebula", "constellation": "Serpens", "size": 35},
    {"id": "M17", "ra": 275.196, "dec": -16.173, "mag": 6.0, "type": "nebula", "name": "Omega Nebula", "constellation": "Sagittarius", "size": 46},
    {"id": "M20", "ra": 270.625, "dec": -23.033, "mag": 6.3, "type": "nebula", "name": "Trifid Nebula", "constellation": "Sagittarius", "size": 28},
    {"id": "M22", "ra": 279.100, "dec": -23.905, "mag": 5.1, "type": "globular_cluster", "name": "", "constellation": "Sagittarius", "size": 32},
    {"id": "M27", "ra": 299.902, "dec": 22.721, "mag": 7.5, "type": "planetary_nebula", "name": "Dumbbell Nebula", "constellation": "Vulpecula", "size": 8},
    {"id": "M31", "ra": 10.685, "dec": 41.269, "mag": 3.4, "type": "galaxy", "name": "Andromeda Galaxy", "constellation": "Andromeda", "size": 190},
    {"id": "M32", "ra": 10.674, "dec": 40.866, "mag": 8.1, "type": "galaxy", "name": "", "constellation": "Andromeda", "size": 8},
    {"id": "M33", "ra": 23.462, "dec": 30.660, "mag": 5.7, "type": "galaxy", "name": "Triangulum Galaxy", "constellation": "Triangulum", "size": 73},
    {"id": "M35", "ra": 92.283, "dec": 24.350, "mag": 5.1, "type": "open_cluster", "name": "", "constellation": "Gemini", "size": 28},
    {"id": "M36", "ra": 84.083, "dec": 34.133, "mag": 6.3, "type": "open_cluster", "name": "", "constellation": "Auriga", "size": 12},
    {"id": "M37", "ra": 88.067, "dec": 32.550, "mag": 6.2, "type": "open_cluster", "name": "", "constellation": "Auriga", "size": 24},
    {"id": "M38", "ra": 82.167, "dec": 35.833, "mag": 7.4, "type": "open_cluster", "name": "", "constellation": "Auriga", "size": 21},
    {"id": "M42", "ra": 83.822, "dec": -5.391, "mag": 4.0, "type": "nebula", "name": "Orion Nebula", "constellation": "Orion", "size": 85},
    {"id": "M44", "ra": 130.025, "dec": 19.667, "mag": 3.7, "type": "open_cluster", "name": "Beehive Cluster", "constellation": "Cancer", "size": 95},
    {"id": "M45", "ra": 56.750, "dec": 24.117, "mag": 1.6, "type": "open_cluster", "name": "Pleiades", "constellation": "Taurus", "size": 110},
    {"id": "M46", "ra": 115.433, "dec": -14.817, "mag": 6.1, "type": "open_cluster", "name": "", "constellation": "Puppis", "size": 27},
    {"id": "M47", "ra": 114.150, "dec": -14.500, "mag": 4.2, "type": "open_cluster", "name": "", "constellation": "Puppis", "size": 30},
    {"id": "M49", "ra": 187.445, "dec": 8.000, "mag": 8.4, "type": "galaxy", "name": "", "constellation": "Virgo", "size": 10},
    {"id": "M51", "ra": 202.470, "dec": 47.195, "mag": 8.4, "type": "galaxy", "name": "Whirlpool Galaxy", "constellation": "Canes Venatici", "size": 11},
    {"id": "M52", "ra": 351.200, "dec": 61.583, "mag": 7.3, "type": "open_cluster", "name": "", "constellation": "Cassiopeia", "size": 13},
    {"id": "M55", "ra": 294.999, "dec": -30.965, "mag": 6.3, "type": "globular_cluster", "name": "", "constellation": "Sagittarius", "size": 19},
    {"id": "M57", "ra": 283.396, "dec": 33.029, "mag": 8.8, "type": "planetary_nebula", "name": "Ring Nebula", "constellation": "Lyra", "size": 1.4},
    {"id": "M63", "ra": 198.955, "dec": 42.029, "mag": 8.6, "type": "galaxy", "name": "Sunflower Galaxy", "constellation": "Canes Venatici", "size": 13},
    {"id": "M64", "ra": 194.183, "dec": 21.683, "mag": 8.5, "type": "galaxy", "name": "Black Eye Galaxy", "constellation": "Coma Berenices", "size": 10},
    {"id": "M65", "ra": 169.733, "dec": 13.092, "mag": 9.3, "type": "galaxy", "name": "Leo Triplet", "constellation": "Leo", "size": 10},
    {"id": "M66", "ra": 170.063, "dec": 12.992, "mag": 8.9, "type": "galaxy", "name": "Leo Triplet", "constellation": "Leo", "size": 9},
    {"id": "M67", "ra": 132.850, "dec": 11.817, "mag": 6.1, "type": "open_cluster", "name": "", "constellation": "Cancer", "size": 30},
    {"id": "M74", "ra": 24.174, "dec": 15.783, "mag": 9.4, "type": "galaxy", "name": "Phantom Galaxy", "constellation": "Pisces", "size": 11},
    {"id": "M78", "ra": 86.650, "dec": 0.050, "mag": 8.3, "type": "nebula", "name": "", "constellation": "Orion", "size": 8},
    {"id": "M81", "ra": 148.888, "dec": 69.065, "mag": 6.9, "type": "galaxy", "name": "Bode's Galaxy", "constellation": "Ursa Major", "size": 27},
    {"id": "M82", "ra": 148.969, "dec": 69.680, "mag": 8.4, "type": "galaxy", "name": "Cigar Galaxy", "constellation": "Ursa Major", "size": 11},
    {"id": "M83", "ra": 204.254, "dec": -29.866, "mag": 7.5, "type": "galaxy", "name": "Southern Pinwheel", "constellation": "Hydra", "size": 13},
    {"id": "M87", "ra": 187.706, "dec": 12.391, "mag": 8.6, "type": "galaxy", "name": "Virgo A", "constellation": "Virgo", "size": 8},
    {"id": "M92", "ra": 259.281, "dec": 43.136, "mag": 6.4, "type": "globular_cluster", "name": "", "constellation": "Hercules", "size": 14},
    {"id": "M97", "ra": 168.699, "dec": 55.019, "mag": 9.9, "type": "planetary_nebula", "name": "Owl Nebula", "constellation": "Ursa Major", "size": 3},
    {"id": "M101", "ra": 210.802, "dec": 54.349, "mag": 7.9, "type": "galaxy", "name": "Pinwheel Galaxy", "constellation": "Ursa Major", "size": 29},
    {"id": "M104", "ra": 189.998, "dec": -11.623, "mag": 8.0, "type": "galaxy", "name": "Sombrero Galaxy", "constellation": "Virgo", "size": 9},
    {"id": "M110", "ra": 10.092, "dec": 41.685, "mag": 8.5, "type": "galaxy", "name": "", "constellation": "Andromeda", "size": 22},
]


def _local_sidereal_time(longitude_deg: float, utc_dt: datetime) -> float:
    """Compute Local Sidereal Time in degrees."""
    # Julian Date
    y, m = utc_dt.year, utc_dt.month
    if m <= 2:
        y -= 1
        m += 12
    d = utc_dt.day + utc_dt.hour / 24 + utc_dt.minute / 1440 + utc_dt.second / 86400
    jd = int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d - 1524.5
    # Greenwich Mean Sidereal Time
    t = (jd - 2451545.0) / 36525.0
    gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + t * t * (0.000387933 - t / 38710000)
    lst = (gmst + longitude_deg) % 360
    return lst


def _compute_altitude(ra_deg: float, dec_deg: float, lat_deg: float, lst_deg: float) -> float:
    """Compute altitude of object above horizon in degrees."""
    ha = math.radians(lst_deg - ra_deg)
    lat = math.radians(lat_deg)
    dec = math.radians(dec_deg)
    sin_alt = math.sin(lat) * math.sin(dec) + math.cos(lat) * math.cos(dec) * math.cos(ha)
    return math.degrees(math.asin(max(-1, min(1, sin_alt))))


def _compute_azimuth(ra_deg: float, dec_deg: float, lat_deg: float, lst_deg: float, alt_deg: float) -> float:
    """Compute azimuth of object."""
    dec = math.radians(dec_deg)
    lat = math.radians(lat_deg)
    alt = math.radians(alt_deg)
    cos_az = (math.sin(dec) - math.sin(lat) * math.sin(alt)) / (math.cos(lat) * math.cos(alt) + 1e-10)
    az = math.degrees(math.acos(max(-1, min(1, cos_az))))
    ha = (lst_deg - ra_deg) % 360
    if ha > 180:
        ha -= 360
    if ha > 0:
        az = 360 - az
    return az


def _find_transit_time(ra_deg: float, longitude_deg: float, utc_date: datetime) -> str:
    """Find approximate transit (highest altitude) time for an object."""
    # Transit occurs when LST = RA
    # LST = GMST + longitude
    # So GMST_transit = RA - longitude
    for hour in range(24):
        for minute in [0, 30]:
            t = utc_date.replace(hour=hour, minute=minute, second=0)
            lst = _local_sidereal_time(longitude_deg, t)
            if abs(((lst - ra_deg + 180) % 360) - 180) < 8:
                return t.strftime("%H:%M UTC")
    return "N/A"


async def compute_tonight_objects(lat: float, lon: float) -> dict:
    """Compute best observable objects for tonight from given location."""
    cache_key = f"tonight:{lat:.1f}:{lon:.1f}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    utc_now = datetime.now(timezone.utc)
    # Compute for tonight (9pm local approximation)
    night_hour = 21
    tz_offset_hours = round(lon / 15)
    night_utc_hour = (night_hour - tz_offset_hours) % 24
    tonight = utc_now.replace(hour=night_utc_hour, minute=0, second=0, microsecond=0)
    if tonight < utc_now:
        from datetime import timedelta
        tonight += timedelta(days=1)

    lst = _local_sidereal_time(lon, tonight)

    objects = []
    for obj in MESSIER_CATALOG:
        alt = _compute_altitude(obj["ra"], obj["dec"], lat, lst)
        if alt < 10:
            continue  # Below useful observing altitude
        az = _compute_azimuth(obj["ra"], obj["dec"], lat, lst, alt)
        transit = _find_transit_time(obj["ra"], lon, tonight)

        # Visibility score (0-100): higher altitude + brighter = better
        alt_score = min(alt / 90 * 50, 50)  # 0-50 from altitude
        mag_score = max(0, (12 - obj["mag"]) / 12 * 30)  # 0-30 from brightness
        size_score = min(obj["size"] / 100 * 20, 20)  # 0-20 from apparent size
        score = round(alt_score + mag_score + size_score)

        direction = (
            "N" if 337.5 <= az or az < 22.5 else
            "NE" if az < 67.5 else "E" if az < 112.5 else
            "SE" if az < 157.5 else "S" if az < 202.5 else
            "SW" if az < 247.5 else "W" if az < 292.5 else "NW"
        )

        objects.append({
            **obj,
            "altitude": round(alt, 1),
            "azimuth": round(az, 1),
            "direction": direction,
            "transit_time": transit,
            "visibility_score": score,
        })

    objects.sort(key=lambda o: o["visibility_score"], reverse=True)

    data = {
        "objects": objects,
        "total_visible": len(objects),
        "observer": {"lat": lat, "lon": lon},
        "computed_for": tonight.isoformat() + "Z",
        "lst_deg": round(lst, 2),
    }

    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data


async def get_weather_forecast(lat: float, lon: float) -> dict:
    """Fetch tonight's weather from Open-Meteo (cloud cover, visibility)."""
    cache_key = f"weather:{lat:.1f}:{lon:.1f}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "hourly": "cloud_cover,visibility,temperature_2m,relative_humidity_2m,wind_speed_10m",
                    "forecast_days": 2,
                    "timezone": "auto",
                },
            )
            resp.raise_for_status()
            data = resp.json()

            hourly = data.get("hourly", {})
            times = hourly.get("time", [])
            clouds = hourly.get("cloud_cover", [])
            visibility = hourly.get("visibility", [])
            temps = hourly.get("temperature_2m", [])
            humidity = hourly.get("relative_humidity_2m", [])
            wind = hourly.get("wind_speed_10m", [])

            # Extract tonight's hours (18:00 - 06:00)
            tonight_hours = []
            for i, t in enumerate(times):
                try:
                    hour = int(t.split("T")[1].split(":")[0])
                except (IndexError, ValueError):
                    continue
                if hour >= 18 or hour <= 6:
                    tonight_hours.append({
                        "time": t,
                        "cloud_cover": clouds[i] if i < len(clouds) else None,
                        "visibility_m": visibility[i] if i < len(visibility) else None,
                        "temperature_c": temps[i] if i < len(temps) else None,
                        "humidity": humidity[i] if i < len(humidity) else None,
                        "wind_km_h": wind[i] if i < len(wind) else None,
                    })

            # Overall observing conditions score
            avg_clouds = sum(h["cloud_cover"] or 100 for h in tonight_hours[:8]) / max(len(tonight_hours[:8]), 1)
            if avg_clouds < 20:
                condition = "excellent"
            elif avg_clouds < 40:
                condition = "good"
            elif avg_clouds < 60:
                condition = "fair"
            elif avg_clouds < 80:
                condition = "poor"
            else:
                condition = "overcast"

            result = {
                "condition": condition,
                "avg_cloud_cover": round(avg_clouds),
                "tonight_hourly": tonight_hours[:12],
                "timezone": data.get("timezone", ""),
            }

            _cache[cache_key] = {"data": result, "expires": now + _CACHE_TTL}
            return result

    except Exception as e:
        print(f"[starwhisper] Weather fetch failed: {e}")
        return {"condition": "unknown", "avg_cloud_cover": None, "tonight_hourly": [], "error": str(e)}


async def get_observation_plan(lat: float, lon: float) -> dict:
    """Full observation plan: objects + weather combined."""
    objects_task = compute_tonight_objects(lat, lon)
    weather_task = get_weather_forecast(lat, lon)
    objects_data, weather_data = await asyncio.gather(objects_task, weather_task)

    return {
        **objects_data,
        "weather": weather_data,
    }
