"""
Tonight's Sky — personalized "what's visible tonight" for a given location.
Computes planet positions, Moon phase, sun times, meteor showers, aurora probability.
Uses simplified Keplerian elements and standard solar position algorithms.
Optional OpenRouter AI for narrative highlights.
"""

import asyncio
import math
import os
import time
from datetime import datetime, timedelta, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 1800  # 30 minutes

# ── Constants ─────────────────────────────────────────────────────────
DEG = math.pi / 180.0
RAD = 180.0 / math.pi
J2000 = 2451545.0  # Julian date of J2000.0 epoch

# ── Keplerian orbital elements at J2000 + rates (per century) ────────
# [a (AU), e, I (deg), L (deg), long_peri (deg), long_node (deg)]
# [da, de, dI, dL, dlong_peri, dlong_node] per century
PLANET_ELEMENTS = {
    "Mercury": {
        "a": 0.38709927, "e": 0.20563593, "I": 7.00497902, "L": 252.25032350,
        "lp": 77.45779628, "ln": 48.33076593,
        "da": 0.00000037, "de": 0.00001906, "dI": -0.00594749, "dL": 149472.67411175,
        "dlp": 0.16047689, "dln": -0.12534081, "mag_base": -0.36,
    },
    "Venus": {
        "a": 0.72333566, "e": 0.00677672, "I": 3.39467605, "L": 181.97909950,
        "lp": 131.60246718, "ln": 76.67984255,
        "da": 0.00000390, "de": -0.00004107, "dI": -0.00078890, "dL": 58517.81538729,
        "dlp": 0.00268329, "dln": -0.27769418, "mag_base": -4.14,
    },
    "Mars": {
        "a": 1.52371034, "e": 0.09339410, "I": 1.84969142, "L": -4.55343205,
        "lp": -23.94362959, "ln": 49.55953891,
        "da": 0.00001847, "de": 0.00007882, "dI": -0.00813131, "dL": 19140.30268499,
        "dlp": 0.44441088, "dln": -0.29257343, "mag_base": -1.60,
    },
    "Jupiter": {
        "a": 5.20288700, "e": 0.04838624, "I": 1.30439695, "L": 34.39644051,
        "lp": 14.72847983, "ln": 100.47390909,
        "da": -0.00011607, "de": -0.00013253, "dI": -0.00183714, "dL": 3034.74612775,
        "dlp": 0.21252668, "dln": 0.20469106, "mag_base": -9.40,
    },
    "Saturn": {
        "a": 9.53667594, "e": 0.05386179, "I": 2.48599187, "L": 49.95424423,
        "lp": 92.59887831, "ln": 113.66242448,
        "da": -0.00125060, "de": -0.00050991, "dI": 0.00193609, "dL": 1222.49362201,
        "dlp": -0.41897216, "dln": -0.28867794, "mag_base": -8.88,
    },
}

# ── Constellation boundaries (simplified — zodiac belt RA ranges) ────
CONSTELLATIONS = [
    (0, 28.5, "Pisces"), (28.5, 53.5, "Aries"), (53.5, 90, "Taurus"),
    (90, 118, "Gemini"), (118, 138, "Cancer"), (138, 174, "Leo"),
    (174, 218, "Virgo"), (218, 241, "Libra"), (241, 248, "Scorpius"),
    (248, 266, "Ophiuchus"), (266, 296, "Sagittarius"), (296, 327, "Capricornus"),
    (327, 352, "Aquarius"), (352, 360, "Pisces"),
]

# ── Major meteor showers ─────────────────────────────────────────────
METEOR_SHOWERS = [
    {"name": "Quadrantids", "start": (1, 1), "end": (1, 5), "peak": (1, 3), "zhr": 120, "radiant": "Bootes"},
    {"name": "Lyrids", "start": (4, 16), "end": (4, 25), "peak": (4, 22), "zhr": 18, "radiant": "Lyra"},
    {"name": "Eta Aquariids", "start": (4, 19), "end": (5, 28), "peak": (5, 6), "zhr": 50, "radiant": "Aquarius"},
    {"name": "Delta Aquariids", "start": (7, 12), "end": (8, 23), "peak": (7, 30), "zhr": 20, "radiant": "Aquarius"},
    {"name": "Perseids", "start": (7, 17), "end": (8, 24), "peak": (8, 12), "zhr": 100, "radiant": "Perseus"},
    {"name": "Draconids", "start": (10, 6), "end": (10, 10), "peak": (10, 8), "zhr": 10, "radiant": "Draco"},
    {"name": "Orionids", "start": (10, 2), "end": (11, 7), "peak": (10, 21), "zhr": 20, "radiant": "Orion"},
    {"name": "Leonids", "start": (11, 6), "end": (11, 30), "peak": (11, 17), "zhr": 15, "radiant": "Leo"},
    {"name": "Geminids", "start": (12, 4), "end": (12, 17), "peak": (12, 14), "zhr": 150, "radiant": "Gemini"},
    {"name": "Ursids", "start": (12, 17), "end": (12, 26), "peak": (12, 22), "zhr": 10, "radiant": "Ursa Minor"},
]


def _jd(dt: datetime) -> float:
    """Compute Julian Date from datetime (UTC)."""
    y = dt.year
    m = dt.month
    d = dt.day + dt.hour / 24.0 + dt.minute / 1440.0 + dt.second / 86400.0
    if m <= 2:
        y -= 1
        m += 12
    A = int(y / 100)
    B = 2 - A + int(A / 4)
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + d + B - 1524.5


def _normalize_angle(deg: float) -> float:
    """Normalize angle to 0–360."""
    return deg % 360.0


def _solve_kepler(M_deg: float, e: float, tol: float = 1e-6) -> float:
    """Solve Kepler's equation M = E - e*sin(E) for E (radians)."""
    M = M_deg * DEG
    E = M
    for _ in range(50):
        dE = (M - (E - e * math.sin(E))) / (1 - e * math.cos(E))
        E += dE
        if abs(dE) < tol:
            break
    return E


def _ecliptic_to_equatorial(lon_deg: float, lat_deg: float, obliquity: float = 23.4393) -> tuple:
    """Convert ecliptic (lon, lat) to equatorial (RA, Dec) in degrees."""
    lon = lon_deg * DEG
    lat = lat_deg * DEG
    eps = obliquity * DEG
    ra = math.atan2(math.sin(lon) * math.cos(eps) - math.tan(lat) * math.sin(eps), math.cos(lon))
    dec = math.asin(math.sin(lat) * math.cos(eps) + math.cos(lat) * math.sin(eps) * math.sin(lon))
    return (_normalize_angle(ra * RAD), dec * RAD)


def _planet_position(name: str, jd: float) -> dict | None:
    """Compute heliocentric then geocentric position of a planet."""
    if name not in PLANET_ELEMENTS:
        return None
    el = PLANET_ELEMENTS[name]
    T = (jd - J2000) / 36525.0  # centuries since J2000

    a = el["a"] + el["da"] * T
    e = el["e"] + el["de"] * T
    I = el["I"] + el["dI"] * T
    L = _normalize_angle(el["L"] + el["dL"] * T)
    lp = _normalize_angle(el["lp"] + el["dlp"] * T)
    ln = _normalize_angle(el["ln"] + el["dln"] * T)

    w = lp - ln  # argument of perihelion
    M = _normalize_angle(L - lp)  # mean anomaly

    E = _solve_kepler(M, e)

    # Heliocentric coordinates in orbital plane
    xp = a * (math.cos(E) - e)
    yp = a * math.sqrt(1 - e * e) * math.sin(E)

    # Rotate to ecliptic
    w_r = w * DEG
    ln_r = ln * DEG
    I_r = I * DEG

    cos_w, sin_w = math.cos(w_r), math.sin(w_r)
    cos_ln, sin_ln = math.cos(ln_r), math.sin(ln_r)
    cos_I, sin_I = math.cos(I_r), math.sin(I_r)

    x_ecl = (cos_w * cos_ln - sin_w * sin_ln * cos_I) * xp + (-sin_w * cos_ln - cos_w * sin_ln * cos_I) * yp
    y_ecl = (cos_w * sin_ln + sin_w * cos_ln * cos_I) * xp + (-sin_w * sin_ln + cos_w * cos_ln * cos_I) * yp
    z_ecl = (sin_w * sin_I) * xp + (cos_w * sin_I) * yp

    return {"x": x_ecl, "y": y_ecl, "z": z_ecl, "r": math.sqrt(x_ecl**2 + y_ecl**2 + z_ecl**2)}


def _earth_position(jd: float) -> dict:
    """Simplified Earth position (use Keplerian elements)."""
    T = (jd - J2000) / 36525.0
    # Earth's mean longitude and perihelion
    L = _normalize_angle(100.46457166 + 35999.37244981 * T)
    lp = _normalize_angle(102.93768193 + 0.32327364 * T)
    e = 0.01671123 - 0.00004392 * T
    M = _normalize_angle(L - lp)
    E = _solve_kepler(M, e)
    a = 1.00000261 + 0.00000562 * T
    xp = a * (math.cos(E) - e)
    yp = a * math.sqrt(1 - e * e) * math.sin(E)
    # Earth in ecliptic (I~0, ln~0 simplified)
    w = (lp - 0) * DEG
    x_ecl = math.cos(w) * xp - math.sin(w) * yp
    y_ecl = math.sin(w) * xp + math.cos(w) * yp
    return {"x": x_ecl, "y": y_ecl, "z": 0.0}


def _get_constellation(ra_deg: float) -> str:
    """Get constellation from RA (simplified zodiac belt)."""
    ra = _normalize_angle(ra_deg)
    for start, end, name in CONSTELLATIONS:
        if start <= ra < end:
            return name
    return "Pisces"


def _alt_az(ra_deg: float, dec_deg: float, lat: float, lon: float, jd: float) -> tuple:
    """Compute altitude and azimuth for an object."""
    # Greenwich Mean Sidereal Time
    T = (jd - J2000) / 36525.0
    gmst = _normalize_angle(280.46061837 + 360.98564736629 * (jd - J2000) + 0.000387933 * T * T)
    lst = _normalize_angle(gmst + lon)  # local sidereal time
    ha = (lst - ra_deg) * DEG  # hour angle in radians

    dec = dec_deg * DEG
    lat_r = lat * DEG

    sin_alt = math.sin(lat_r) * math.sin(dec) + math.cos(lat_r) * math.cos(dec) * math.cos(ha)
    alt = math.asin(max(-1, min(1, sin_alt))) * RAD

    cos_az = (math.sin(dec) - math.sin(alt * DEG) * math.sin(lat_r)) / (math.cos(alt * DEG) * math.cos(lat_r) + 1e-10)
    az = math.acos(max(-1, min(1, cos_az))) * RAD
    if math.sin(ha) > 0:
        az = 360 - az

    return (round(alt, 1), round(az, 1))


def _compute_planets(lat: float, lon: float, jd: float) -> list:
    """Compute visible planets at 9pm local (approximate)."""
    earth = _earth_position(jd)
    planets = []

    for name, el in PLANET_ELEMENTS.items():
        pos = _planet_position(name, jd)
        if not pos:
            continue

        # Geocentric ecliptic
        dx = pos["x"] - earth["x"]
        dy = pos["y"] - earth["y"]
        dz = pos["z"] - earth["z"]
        dist = math.sqrt(dx * dx + dy * dy + dz * dz)

        ecl_lon = math.atan2(dy, dx) * RAD
        ecl_lat = math.asin(dz / (dist + 1e-10)) * RAD

        ra, dec = _ecliptic_to_equatorial(ecl_lon, ecl_lat)
        alt, az = _alt_az(ra, dec, lat, lon, jd)

        # Approximate apparent magnitude
        phase_angle = 0.5  # simplified
        mag = el["mag_base"] + 5 * math.log10(pos["r"] * dist + 1e-10)

        planets.append({
            "name": name,
            "altitude": alt,
            "azimuth": az,
            "magnitude": round(mag, 1),
            "constellation": _get_constellation(ra),
            "ra": round(ra, 2),
            "dec": round(dec, 2),
            "distance_au": round(dist, 3),
            "visible": alt > 5,
        })

    return sorted(planets, key=lambda p: -p["altitude"])


def _moon_phase(jd: float) -> dict:
    """Compute Moon phase using simplified algorithm."""
    # Days since known new moon (Jan 6, 2000 18:14 UTC)
    days_since = jd - 2451550.1
    synodic = 29.53058867
    phase_frac = (days_since % synodic) / synodic
    illumination = round((1 - math.cos(2 * math.pi * phase_frac)) / 2 * 100, 1)

    if phase_frac < 0.0625:
        phase_name = "New Moon"
    elif phase_frac < 0.1875:
        phase_name = "Waxing Crescent"
    elif phase_frac < 0.3125:
        phase_name = "First Quarter"
    elif phase_frac < 0.4375:
        phase_name = "Waxing Gibbous"
    elif phase_frac < 0.5625:
        phase_name = "Full Moon"
    elif phase_frac < 0.6875:
        phase_name = "Waning Gibbous"
    elif phase_frac < 0.8125:
        phase_name = "Last Quarter"
    elif phase_frac < 0.9375:
        phase_name = "Waning Crescent"
    else:
        phase_name = "New Moon"

    return {
        "phase": phase_name,
        "illumination": illumination,
        "phase_fraction": round(phase_frac, 3),
        "days_since_new": round(days_since % synodic, 1),
    }


def _sun_times(lat: float, lon: float, dt: datetime) -> dict:
    """Compute sunrise, sunset, and astronomical twilight times."""
    jd = _jd(dt)
    n = jd - J2000 + 0.5
    n = round(n)

    # Solar mean anomaly
    M = _normalize_angle(357.5291 + 0.98560028 * n)
    # Equation of center
    C = 1.9148 * math.sin(M * DEG) + 0.02 * math.sin(2 * M * DEG) + 0.0003 * math.sin(3 * M * DEG)
    # Ecliptic longitude
    lam = _normalize_angle(M + C + 180.0 + 102.9372)
    # Declination
    dec = math.asin(math.sin(lam * DEG) * math.sin(23.4393 * DEG)) * RAD
    # Right ascension
    ra = math.atan2(math.sin(lam * DEG) * math.cos(23.4393 * DEG), math.cos(lam * DEG)) * RAD

    # Solar transit
    J_transit = 2451545.0 + n + 0.0009 + ((-lon) / 360.0)
    # Correct for equation of time (simplified)
    gmst = _normalize_angle(280.46061837 + 360.98564736629 * (J_transit - J2000))
    ha_transit = _normalize_angle(ra - gmst - lon)
    if ha_transit > 180:
        ha_transit -= 360
    J_transit -= ha_transit / 360.0

    results = {}
    angles = {"sunrise": -0.833, "sunset": -0.833, "civil_twilight": -6.0,
              "nautical_twilight": -12.0, "astronomical_twilight": -18.0}

    for event, angle in angles.items():
        cos_ha = (math.sin(angle * DEG) - math.sin(lat * DEG) * math.sin(dec * DEG)) / \
                 (math.cos(lat * DEG) * math.cos(dec * DEG) + 1e-10)

        if abs(cos_ha) > 1:
            results[event] = None
            continue

        ha = math.acos(max(-1, min(1, cos_ha))) * RAD / 360.0  # in days

        if "sunrise" in event or "twilight" in event:
            jd_event = J_transit - ha
        else:
            jd_event = J_transit + ha

        # Convert JD back to time
        frac = (jd_event - jd + 0.5) * 24  # hours UTC
        h = int(frac) % 24
        m = int((frac - int(frac)) * 60)

        if event in ("sunrise", "civil_twilight", "nautical_twilight", "astronomical_twilight"):
            results[event] = f"{h:02d}:{m:02d} UTC"
        else:
            # Sunset times
            jd_set = J_transit + ha
            frac_set = (jd_set - jd + 0.5) * 24
            h_set = int(frac_set) % 24
            m_set = int((frac_set - int(frac_set)) * 60)
            results[event] = f"{h_set:02d}:{m_set:02d} UTC"

    return results


def _active_meteor_showers(dt: datetime) -> list:
    """Check which meteor showers are currently active."""
    month = dt.month
    day = dt.day
    active = []
    for shower in METEOR_SHOWERS:
        s_m, s_d = shower["start"]
        e_m, e_d = shower["end"]
        p_m, p_d = shower["peak"]
        start_day = s_m * 31 + s_d
        end_day = e_m * 31 + e_d
        current_day = month * 31 + day
        peak_day = p_m * 31 + p_d

        # Handle year wrap (e.g., Quadrantids)
        if start_day <= end_day:
            if start_day <= current_day <= end_day:
                days_to_peak = abs(current_day - peak_day)
                active.append({**shower, "days_to_peak": days_to_peak, "near_peak": days_to_peak <= 2})
        else:
            if current_day >= start_day or current_day <= end_day:
                days_to_peak = min(abs(current_day - peak_day), abs(current_day - peak_day + 365))
                active.append({**shower, "days_to_peak": days_to_peak, "near_peak": days_to_peak <= 2})

    return active


async def _fetch_kp(client: httpx.AsyncClient) -> float:
    """Fetch current Kp index from SWPC."""
    try:
        resp = await client.get(
            "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
            timeout=10.0,
        )
        data = resp.json()
        if data and len(data) > 1:
            return float(data[-1][1])
    except Exception:
        pass
    return 0.0


async def _generate_highlights(sky_data: dict) -> list:
    """Use OpenRouter AI to generate narrative highlights, or fallback to rule-based."""
    highlights = []

    # Rule-based highlights
    for p in sky_data.get("planets", []):
        if p["visible"] and p["altitude"] > 15:
            direction = "east" if p["azimuth"] < 180 else "west"
            if p["azimuth"] > 315 or p["azimuth"] < 45:
                direction = "north"
            elif 135 < p["azimuth"] < 225:
                direction = "south"
            highlights.append(f"{p['name']} is visible in the {direction} at magnitude {p['magnitude']}")

    moon = sky_data.get("moon", {})
    if moon.get("illumination", 0) < 10:
        highlights.append("Nearly new Moon — excellent conditions for deep-sky observing")
    elif moon.get("illumination", 0) > 90:
        highlights.append(f"Bright {moon.get('phase', 'Moon')} — moonlight may wash out faint objects")

    for shower in sky_data.get("meteor_showers", []):
        if shower.get("near_peak"):
            highlights.append(f"{shower['name']} meteor shower near peak — up to {shower['zhr']} meteors/hour from {shower['radiant']}")
        else:
            highlights.append(f"{shower['name']} meteor shower is active")

    if sky_data.get("aurora_probability", "") not in ("None", ""):
        highlights.append(f"Aurora possibility: {sky_data['aurora_probability']}")

    # Try OpenRouter AI for a polished narrative
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if api_key and highlights:
        try:
            prompt = (
                f"You are an astronomy guide. Given these observations for tonight's sky, "
                f"write 3-5 short, engaging highlight sentences. Keep each under 15 words.\n\n"
                f"Raw observations:\n" + "\n".join(f"- {h}" for h in highlights) +
                f"\n\nMoon: {moon.get('phase', 'Unknown')}, {moon.get('illumination', 0)}% illuminated"
            )
            async with httpx.AsyncClient() as client:
                resp = await client.post(
                    "https://openrouter.ai/api/v1/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json={"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": 200},
                    timeout=10.0,
                )
                if resp.status_code == 200:
                    ai_text = resp.json()["choices"][0]["message"]["content"]
                    ai_highlights = [line.strip().lstrip("•-*123456789. ") for line in ai_text.strip().split("\n") if line.strip()]
                    if ai_highlights:
                        return ai_highlights[:5]
        except Exception:
            pass

    return highlights[:5]


async def get_tonights_sky(lat: float, lon: float) -> dict:
    """Compute what's visible in the sky tonight for a given location."""
    # Round to nearest degree for cache key
    cache_key = f"sky_{round(lat)}_{round(lon)}"
    now = time.time()
    if cache_key in _cache and (now - _cache[cache_key]["ts"]) < _CACHE_TTL:
        return _cache[cache_key]["data"]

    utc_now = datetime.now(timezone.utc)
    # Approximate local 9pm: offset hours from UTC based on longitude
    local_offset_h = round(lon / 15.0)
    evening_utc = utc_now.replace(hour=0, minute=0, second=0) + timedelta(hours=21 - local_offset_h)
    if evening_utc < utc_now - timedelta(hours=12):
        evening_utc += timedelta(days=1)

    jd_evening = _jd(evening_utc)

    # Compute planets
    planets = _compute_planets(lat, lon, jd_evening)

    # Moon phase
    moon = _moon_phase(jd_evening)

    # Sun times
    sun = _sun_times(lat, lon, utc_now)

    # Meteor showers
    showers = _active_meteor_showers(utc_now)

    # Fetch Kp for aurora
    async with httpx.AsyncClient() as client:
        kp = await _fetch_kp(client)

    aurora_prob = "None"
    abs_lat = abs(lat)
    if kp >= 8 and abs_lat > 35:
        aurora_prob = "High — visible at mid-latitudes"
    elif kp >= 7 and abs_lat > 40:
        aurora_prob = "High — possible at your latitude"
    elif kp >= 6 and abs_lat > 45:
        aurora_prob = "Moderate — possible with clear northern horizon"
    elif kp >= 5 and abs_lat > 50:
        aurora_prob = "Moderate — check northern horizon"
    elif kp >= 4 and abs_lat > 55:
        aurora_prob = "Low — possible if Kp rises"
    elif kp >= 3 and abs_lat > 60:
        aurora_prob = "Low — faint aurora possible"

    # Darkness quality
    darkness = "Good"
    if moon["illumination"] > 75:
        darkness = "Poor — bright Moon"
    elif moon["illumination"] > 40:
        darkness = "Fair — moderate moonlight"
    elif moon["illumination"] > 10:
        darkness = "Good — some moonlight"
    else:
        darkness = "Excellent — dark skies"

    sky_data = {
        "location": {"lat": round(lat, 4), "lon": round(lon, 4)},
        "date": utc_now.strftime("%Y-%m-%d"),
        "local_evening_utc": evening_utc.isoformat(),
        "sunset": sun.get("sunset"),
        "sunrise": sun.get("sunrise"),
        "astronomical_twilight_end": sun.get("astronomical_twilight"),
        "darkness_quality": darkness,
        "moon": moon,
        "planets": planets,
        "meteor_showers": showers,
        "aurora_probability": aurora_prob,
        "kp_index": kp,
        "highlights": [],
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }

    # Generate highlights
    sky_data["highlights"] = await _generate_highlights(sky_data)

    _cache[cache_key] = {"ts": now, "data": sky_data}
    return sky_data
