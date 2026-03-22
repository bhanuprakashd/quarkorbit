"""
Solar Observatory Dashboard — Real-time solar imagery and space weather
from NASA SDO/SOHO (direct image URLs) and NOAA SWPC (free JSON APIs).
No API keys required.
"""

import asyncio
import time
from datetime import datetime

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 600  # 10 minutes — solar data changes frequently


# ── Solar Image Catalog ──────────────────────────────────────────────

_SOLAR_IMAGES = [
    {
        "id": "aia_171",
        "name": "SDO AIA 171\u00c5",
        "description": "Solar corona (Fe IX, ~600,000 K)",
        "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0171.jpg",
        "wavelength": "171\u00c5",
        "instrument": "SDO/AIA",
    },
    {
        "id": "aia_193",
        "name": "SDO AIA 193\u00c5",
        "description": "Corona and hot flare plasma (Fe XII/XXIV, ~1.2M K)",
        "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0193.jpg",
        "wavelength": "193\u00c5",
        "instrument": "SDO/AIA",
    },
    {
        "id": "aia_304",
        "name": "SDO AIA 304\u00c5",
        "description": "Chromosphere and transition region (He II, ~50,000 K)",
        "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg",
        "wavelength": "304\u00c5",
        "instrument": "SDO/AIA",
    },
    {
        "id": "aia_211",
        "name": "SDO AIA 211\u00c5",
        "description": "Active regions in corona (Fe XIV, ~2M K)",
        "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0211.jpg",
        "wavelength": "211\u00c5",
        "instrument": "SDO/AIA",
    },
    {
        "id": "hmi_mag",
        "name": "SDO HMI Magnetogram",
        "description": "Photospheric magnetic field — white/black show polarity",
        "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIB.jpg",
        "wavelength": "6173\u00c5",
        "instrument": "SDO/HMI",
    },
    {
        "id": "hmi_int",
        "name": "SDO HMI Intensitygram",
        "description": "Visible-light photosphere — sunspots visible",
        "url": "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg",
        "wavelength": "6173\u00c5",
        "instrument": "SDO/HMI",
    },
    {
        "id": "lasco_c2",
        "name": "SOHO LASCO C2",
        "description": "Inner coronagraph (1.5\u20136 solar radii) — CME detection",
        "url": "https://soho.nascom.nasa.gov/data/realtime/c2/1024/latest.jpg",
        "wavelength": "white light",
        "instrument": "SOHO/LASCO",
    },
    {
        "id": "lasco_c3",
        "name": "SOHO LASCO C3",
        "description": "Outer coronagraph (3.7\u201330 solar radii) — wide-field CME",
        "url": "https://soho.nascom.nasa.gov/data/realtime/c3/1024/latest.jpg",
        "wavelength": "white light",
        "instrument": "SOHO/LASCO",
    },
    {
        "id": "eit_195",
        "name": "SOHO EIT 195\u00c5",
        "description": "EUV corona from SOHO (Fe XII, ~1.5M K)",
        "url": "https://soho.nascom.nasa.gov/data/realtime/eit_195/1024/latest.jpg",
        "wavelength": "195\u00c5",
        "instrument": "SOHO/EIT",
    },
]


# ── Internal fetch helpers ───────────────────────────────────────────

async def _fetch_solar_wind(client: httpx.AsyncClient) -> dict:
    """Fetch current solar wind speed from NOAA SWPC."""
    try:
        resp = await client.get(
            "https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json",
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
        return {
            "solar_wind_speed": float(data.get("WindSpeed", 0)),
            "solar_wind_unit": "km/s",
        }
    except Exception as e:
        print(f"[solar_observatory] Solar wind fetch failed: {e}")
        return {"solar_wind_speed": None, "solar_wind_unit": "km/s"}


async def _fetch_solar_flux(client: httpx.AsyncClient) -> dict:
    """Fetch 10.7cm radio flux from NOAA SWPC."""
    try:
        resp = await client.get(
            "https://services.swpc.noaa.gov/products/summary/10cm-flux.json",
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
        return {"solar_flux": float(data.get("Flux", 0))}
    except Exception as e:
        print(f"[solar_observatory] Solar flux fetch failed: {e}")
        return {"solar_flux": None}


async def _fetch_sunspot_number(client: httpx.AsyncClient) -> dict:
    """Fetch latest observed sunspot number from NOAA SWPC."""
    try:
        resp = await client.get(
            "https://services.swpc.noaa.gov/json/solar-cycle/observed-solar-cycle-indices.json",
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
        if data:
            last = data[-1]
            return {
                "sunspot_number": float(last.get("ssn", 0)),
                "sunspot_date": last.get("time-tag", ""),
            }
        return {"sunspot_number": None}
    except Exception as e:
        print(f"[solar_observatory] Sunspot number fetch failed: {e}")
        return {"sunspot_number": None}


async def _fetch_kp_index(client: httpx.AsyncClient) -> dict:
    """Fetch latest planetary Kp index from NOAA SWPC."""
    try:
        resp = await client.get(
            "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
        # First row is header, last data row is most recent
        if len(data) > 1:
            last = data[-1]
            kp_val = float(last[1]) if len(last) > 1 else 0
            kp_time = last[0] if len(last) > 0 else ""
            return {"kp_index": kp_val, "kp_time": kp_time}
        return {"kp_index": None}
    except Exception as e:
        print(f"[solar_observatory] Kp index fetch failed: {e}")
        return {"kp_index": None}


async def _fetch_xray_flux(client: httpx.AsyncClient) -> dict:
    """Fetch latest GOES X-ray flux and determine flare class."""
    try:
        resp = await client.get(
            "https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json",
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
        if data:
            last = data[-1]
            flux = last.get("flux", 0)
            # Determine X-ray class from flux (W/m^2)
            xray_class = _flux_to_class(flux)
            return {
                "xray_flux": flux,
                "xray_class": xray_class,
                "xray_time": last.get("time_tag", ""),
            }
        return {"xray_flux": None, "xray_class": None}
    except Exception as e:
        print(f"[solar_observatory] X-ray flux fetch failed: {e}")
        return {"xray_flux": None, "xray_class": None}


def _flux_to_class(flux: float) -> str:
    """Convert GOES X-ray flux (W/m^2) to flare class string."""
    if flux <= 0:
        return "A0.0"
    if flux < 1e-7:
        level = flux / 1e-8
        return f"A{level:.1f}"
    elif flux < 1e-6:
        level = flux / 1e-7
        return f"B{level:.1f}"
    elif flux < 1e-5:
        level = flux / 1e-6
        return f"C{level:.1f}"
    elif flux < 1e-4:
        level = flux / 1e-5
        return f"M{level:.1f}"
    else:
        level = flux / 1e-4
        return f"X{level:.1f}"


async def _fetch_solar_regions(client: httpx.AsyncClient) -> list[dict]:
    """Fetch active solar regions from NOAA SWPC."""
    try:
        resp = await client.get(
            "https://services.swpc.noaa.gov/json/solar_regions.json",
            timeout=10.0,
        )
        resp.raise_for_status()
        data = resp.json()
        regions = []
        for r in data:
            regions.append({
                "region_number": r.get("Region", r.get("region")),
                "latitude": r.get("Latitude", r.get("latitude")),
                "longitude": r.get("Longitude", r.get("longitude")),
                "area": r.get("Area", r.get("area")),
                "spot_count": r.get("Numspot", r.get("numspot")),
                "mag_class": r.get("Magclass", r.get("magclass", "")),
                "observation_time": r.get("ObservationTime", r.get("observationTime", "")),
            })
        return regions
    except Exception as e:
        print(f"[solar_observatory] Solar regions fetch failed: {e}")
        return []


# ── Public API functions ─────────────────────────────────────────────

async def get_solar_images() -> dict:
    """Return URLs for latest solar images (direct NASA URLs, no proxying)."""
    return {
        "images": _SOLAR_IMAGES,
        "total": len(_SOLAR_IMAGES),
        "note": "Images are served directly from NASA SDO/SOHO servers and update every ~15 minutes.",
        "cached_at": datetime.utcnow().isoformat() + "Z",
    }


async def get_space_weather() -> dict:
    """Current space weather conditions from NOAA SWPC."""
    cache_key = "space_weather"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (solar observatory)"},
        ) as client:
            results = await asyncio.gather(
                _fetch_solar_wind(client),
                _fetch_solar_flux(client),
                _fetch_sunspot_number(client),
                _fetch_kp_index(client),
                _fetch_xray_flux(client),
                return_exceptions=True,
            )

        weather: dict = {}
        for result in results:
            if isinstance(result, Exception):
                print(f"[solar_observatory] Weather sub-fetch failed: {result}")
            else:
                weather.update(result)

        data = {
            "weather": weather,
            "cached_at": datetime.utcnow().isoformat() + "Z",
        }
        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[solar_observatory] Space weather critical error: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {"weather": {}, "error": str(e)}


async def get_solar_activity() -> dict:
    """Active regions, sunspot data, flare probability."""
    cache_key = "solar_activity"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (solar observatory)"},
        ) as client:
            regions = await _fetch_solar_regions(client)

        data = {
            "active_regions": regions,
            "total_regions": len(regions),
            "total_sunspots": sum(
                (r.get("spot_count") or 0) for r in regions
            ),
            "cached_at": datetime.utcnow().isoformat() + "Z",
        }
        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[solar_observatory] Solar activity critical error: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {"active_regions": [], "error": str(e)}


async def get_solar_dashboard() -> dict:
    """Full solar observatory data — images, weather, active regions."""
    cache_key = "solar_dashboard"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    # Parallel fetch all data sources
    images_result, weather_result, activity_result = await asyncio.gather(
        get_solar_images(),
        get_space_weather(),
        get_solar_activity(),
        return_exceptions=True,
    )

    images = images_result if not isinstance(images_result, Exception) else {"images": []}
    weather = weather_result if not isinstance(weather_result, Exception) else {"weather": {}}
    activity = activity_result if not isinstance(activity_result, Exception) else {"active_regions": []}

    data = {
        "images": images.get("images", _SOLAR_IMAGES),
        "weather": weather.get("weather", {}),
        "active_regions": activity.get("active_regions", []),
        "total_regions": activity.get("total_regions", 0),
        "total_sunspots": activity.get("total_sunspots", 0),
        "cached_at": datetime.utcnow().isoformat() + "Z",
    }

    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data
