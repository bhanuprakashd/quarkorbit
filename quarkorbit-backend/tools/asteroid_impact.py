"""
Asteroid Impact Simulator — physics-based impact simulation with real JPL data.
Sources: JPL Sentry API, SBDB, Fireball, Close Approach (free, no auth).
"""

import asyncio
import math
import os
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 1800  # 30 minutes

# ── Endpoints ─────────────────────────────────────────────────────────
URL_SENTRY = "https://ssd-api.jpl.nasa.gov/sentry.api"
URL_FIREBALL = "https://ssd-api.jpl.nasa.gov/fireball.api?limit=20&sort=-date"
URL_CAD = "https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05&date-min=now&sort=dist"
URL_SBDB = "https://ssd-api.jpl.nasa.gov/sbdb.api?sstr={name}"

# ── Physics constants ─────────────────────────────────────────────────
DEFAULT_DENSITY = 2600.0  # kg/m³ (S-type asteroid)
DEFAULT_ALBEDO = 0.14
HIROSHIMA_KT = 15.0  # Hiroshima yield in kilotons
TSAR_BOMBA_MT = 50.0  # Tsar Bomba in megatons
CHICXULUB_MT = 1e8  # Chicxulub in megatons (approximate)
J_PER_MT = 4.184e15  # Joules per megaton TNT
J_PER_KT = 4.184e12  # Joules per kiloton TNT


def _safe_float(val, default=0.0) -> float:
    try:
        if val is None or val == "":
            return default
        return float(val)
    except (ValueError, TypeError):
        return default


def _safe_str(val, default="") -> str:
    return str(val) if val is not None else default


def _estimate_diameter_km(h_mag: float, albedo: float = DEFAULT_ALBEDO) -> float:
    """Estimate asteroid diameter in km from absolute magnitude H."""
    if h_mag == 0:
        return 0.0
    try:
        return round(1329.0 / math.sqrt(albedo) * (10 ** (-h_mag / 5.0)), 4)
    except (ValueError, ZeroDivisionError):
        return 0.0


def _compute_impact_physics(
    diameter_m: float,
    velocity_km_s: float,
    angle_deg: float = 45.0,
    density_kg_m3: float = DEFAULT_DENSITY,
) -> dict:
    """Calculate impact physics from asteroid parameters."""
    if diameter_m <= 0 or velocity_km_s <= 0:
        return {
            "crater_diameter_km": 0.0,
            "fireball_radius_km": 0.0,
            "energy_megatons": 0.0,
            "energy_joules": 0.0,
            "richter_equivalent": 0.0,
            "tsunami_height_m": 0.0,
            "comparison": "No impact",
            "mass_kg": 0.0,
            "angle_deg": angle_deg,
        }

    radius_m = diameter_m / 2.0
    volume_m3 = (4.0 / 3.0) * math.pi * radius_m ** 3
    mass_kg = volume_m3 * density_kg_m3

    velocity_m_s = velocity_km_s * 1000.0
    sin_angle = math.sin(math.radians(angle_deg))

    # Kinetic energy (adjusted for angle)
    energy_j = 0.5 * mass_kg * (velocity_m_s * sin_angle) ** 2
    energy_mt = energy_j / J_PER_MT
    energy_kt = energy_j / J_PER_KT

    # Crater diameter (km)
    try:
        crater_km = 0.07 * (energy_j ** (1.0 / 3.4)) * ((velocity_m_s / 20000.0) ** 0.44)
        crater_km = round(crater_km, 3)
    except (ValueError, OverflowError):
        crater_km = 0.0

    # Fireball radius (km)
    try:
        fireball_km = round((energy_mt ** 0.4) * 1.2, 3) if energy_mt > 0 else 0.0
    except (ValueError, OverflowError):
        fireball_km = 0.0

    # Richter equivalent
    try:
        richter = round(0.67 * math.log10(energy_j) - 5.87, 1) if energy_j > 0 else 0.0
    except (ValueError, OverflowError):
        richter = 0.0

    # Tsunami height at 1000 km (ocean impact)
    try:
        tsunami_m = round(
            10.9 * (energy_mt ** 0.42) * ((1000.0 / 1000.0) ** (-0.69)), 2
        ) if energy_mt > 0 else 0.0
    except (ValueError, OverflowError):
        tsunami_m = 0.0

    # Energy comparison
    hiroshima_equiv = energy_kt / HIROSHIMA_KT if HIROSHIMA_KT > 0 else 0
    comparison = _energy_comparison(energy_mt, hiroshima_equiv)

    return {
        "crater_diameter_km": crater_km,
        "fireball_radius_km": fireball_km,
        "energy_megatons": round(energy_mt, 6),
        "energy_kilotons": round(energy_kt, 3),
        "energy_joules": energy_j,
        "richter_equivalent": richter,
        "tsunami_height_m": tsunami_m,
        "comparison": comparison,
        "hiroshima_equivalent": round(hiroshima_equiv, 1),
        "mass_kg": round(mass_kg, 1),
        "angle_deg": angle_deg,
    }


def _energy_comparison(energy_mt: float, hiroshima_equiv: float) -> str:
    """Generate human-readable energy comparison."""
    if energy_mt <= 0:
        return "No significant energy release"
    if energy_mt < 0.001:
        return f"Equivalent to {hiroshima_equiv:.1f}x Hiroshima ({energy_mt * 1000:.3f} kilotons)"
    if energy_mt < 1:
        return f"Equivalent to {hiroshima_equiv:.0f}x Hiroshima ({energy_mt * 1000:.1f} kilotons)"
    if energy_mt < TSAR_BOMBA_MT:
        return f"Equivalent to {hiroshima_equiv:.0f}x Hiroshima or {energy_mt / TSAR_BOMBA_MT:.2f}x Tsar Bomba"
    if energy_mt < CHICXULUB_MT:
        return f"Equivalent to {energy_mt / TSAR_BOMBA_MT:.0f}x Tsar Bomba ({energy_mt:.0f} megatons)"
    return f"Chicxulub-class event: {energy_mt / CHICXULUB_MT:.1f}x the dinosaur killer ({energy_mt:.2e} megatons)"


def _au_to_km(au: float) -> float:
    return round(au * 149_597_870.7, 1)


async def _fetch_json(client: httpx.AsyncClient, url: str) -> dict | None:
    """Fetch JSON from URL, return None on failure."""
    try:
        resp = await client.get(url, timeout=20.0)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


def _parse_sentry_object(raw: dict) -> dict:
    """Parse a single Sentry API object into structured data with impact simulation."""
    name = _safe_str(raw.get("des", raw.get("fullname", "")))
    diameter_km = _safe_float(raw.get("diameter"))
    ip_str = _safe_str(raw.get("ip"))
    impact_prob = _safe_float(ip_str)
    ps = _safe_float(raw.get("ps", -99))
    ts_val = int(_safe_float(raw.get("ts", 0)))
    v_inf = _safe_float(raw.get("v_inf"))  # km/s
    energy_mt = _safe_float(raw.get("energy"))
    n_imp = int(_safe_float(raw.get("n_imp", 0)))
    last_obs = _safe_str(raw.get("last_obs"))
    year_range = _safe_str(raw.get("range"))

    # If diameter not directly available, try H magnitude
    h_mag = _safe_float(raw.get("h"))
    if diameter_km <= 0 and h_mag > 0:
        diameter_km = _estimate_diameter_km(h_mag)

    diameter_m = diameter_km * 1000.0

    # Run impact simulation
    velocity = v_inf if v_inf > 0 else 15.0  # default 15 km/s
    simulation = _compute_impact_physics(
        diameter_m=diameter_m,
        velocity_km_s=velocity,
        angle_deg=45.0,
        density_kg_m3=DEFAULT_DENSITY,
    )

    return {
        "name": name,
        "diameter_km": round(diameter_km, 4),
        "impact_probability": impact_prob,
        "ip_display": ip_str,
        "velocity_km_s": round(velocity, 2),
        "energy_mt": round(energy_mt, 6) if energy_mt > 0 else simulation["energy_megatons"],
        "palermo_scale": round(ps, 2),
        "torino_scale": ts_val,
        "year_range": year_range,
        "n_impacts": n_imp,
        "h_mag": round(h_mag, 2),
        "last_obs": last_obs,
        "impact_simulation": simulation,
    }


def _parse_fireball(fields: list, field_names: list) -> dict:
    """Parse a single fireball record from the JPL API fields array."""
    row = dict(zip(field_names, fields))
    lat_dir = _safe_str(row.get("lat-dir", "N"))
    lon_dir = _safe_str(row.get("lon-dir", "E"))
    lat = _safe_float(row.get("lat"))
    lon = _safe_float(row.get("lon"))
    if lat_dir == "S":
        lat = -lat
    if lon_dir == "W":
        lon = -lon

    return {
        "date": _safe_str(row.get("date")),
        "lat": round(lat, 2),
        "lon": round(lon, 2),
        "energy_kt": round(_safe_float(row.get("energy")), 3),
        "velocity_km_s": round(_safe_float(row.get("vel")), 2),
        "altitude_km": round(_safe_float(row.get("alt")), 1),
    }


def _parse_cad_object(fields: list, field_names: list) -> dict:
    """Parse a single close approach data record."""
    row = dict(zip(field_names, fields))
    dist_au = _safe_float(row.get("dist"))
    h_mag = _safe_float(row.get("h"))
    diameter_est_km = _estimate_diameter_km(h_mag) if h_mag > 0 else 0.0

    return {
        "name": _safe_str(row.get("des")),
        "date": _safe_str(row.get("cd")),
        "distance_au": round(dist_au, 6),
        "distance_km": _au_to_km(dist_au),
        "velocity_km_s": round(_safe_float(row.get("v_rel")), 2),
        "diameter_est_m": round(diameter_est_km * 1000, 1),
        "h_mag": round(h_mag, 2),
    }


async def get_asteroid_impact(asteroid_name: str = None) -> dict:
    """Fetch asteroid impact data from JPL APIs and compute simulations."""
    cache_key = f"asteroid_impact:{asteroid_name or 'all'}"
    now = time.time()
    if cache_key in _cache and (now - _cache[cache_key]["ts"]) < _CACHE_TTL:
        return _cache[cache_key]["data"]

    async with httpx.AsyncClient() as client:
        tasks = [
            _fetch_json(client, URL_SENTRY),
            _fetch_json(client, URL_FIREBALL),
            _fetch_json(client, URL_CAD),
        ]
        if asteroid_name:
            tasks.append(
                _fetch_json(client, URL_SBDB.format(name=asteroid_name))
            )

        results = await asyncio.gather(*tasks, return_exceptions=True)

    sentry_raw = results[0] if not isinstance(results[0], Exception) else None
    fireball_raw = results[1] if not isinstance(results[1], Exception) else None
    cad_raw = results[2] if not isinstance(results[2], Exception) else None
    sbdb_raw = results[3] if len(results) > 3 and not isinstance(results[3], Exception) else None

    # Parse Sentry objects
    sentry_objects = []
    if sentry_raw and "data" in sentry_raw:
        for obj in sentry_raw["data"]:
            parsed = _parse_sentry_object(obj)
            sentry_objects.append(parsed)
        # Sort by Palermo scale (highest risk first)
        sentry_objects.sort(key=lambda x: x["palermo_scale"], reverse=True)

    # Parse fireballs
    fireballs = []
    if fireball_raw and "data" in fireball_raw and "fields" in fireball_raw:
        field_names = fireball_raw["fields"]
        for row in fireball_raw["data"]:
            parsed = _parse_fireball(row, field_names)
            if parsed["date"]:
                fireballs.append(parsed)

    # Parse close approaches
    close_approaches = []
    if cad_raw and "data" in cad_raw and "fields" in cad_raw:
        field_names = cad_raw["fields"]
        for row in cad_raw["data"][:20]:  # limit to 20
            parsed = _parse_cad_object(row, field_names)
            if parsed["name"]:
                close_approaches.append(parsed)

    # SBDB data for specific asteroid
    sbdb_info = None
    if sbdb_raw and "object" in sbdb_raw:
        obj = sbdb_raw["object"]
        phys = sbdb_raw.get("phys_par", [])
        orb = sbdb_raw.get("orbit", {}).get("elements", [])
        sbdb_info = {
            "fullname": _safe_str(obj.get("fullname")),
            "kind": _safe_str(obj.get("kind")),
            "pha": obj.get("pha", False),
            "neo": obj.get("neo", False),
            "physical_parameters": {
                p.get("name", ""): p.get("value", "") for p in phys
            } if phys else {},
            "orbital_elements": {
                e.get("name", ""): e.get("value", "") for e in orb
            } if orb else {},
        }

    # Stats
    highest_torino = max((o["torino_scale"] for o in sentry_objects), default=0)
    next_close = close_approaches[0]["date"] if close_approaches else "N/A"
    largest_fireball = max(
        (f["energy_kt"] for f in fireballs if f["energy_kt"] > 0), default=0.0
    )

    data = {
        "sentry_objects": sentry_objects[:50],  # top 50 by risk
        "recent_fireballs": fireballs,
        "close_approaches": close_approaches,
        "sbdb_info": sbdb_info,
        "stats": {
            "total_monitored": len(sentry_objects),
            "highest_torino": highest_torino,
            "next_close_approach": next_close,
            "largest_fireball_energy_kt": round(largest_fireball, 3),
            "total_fireballs": len(fireballs),
        },
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = {"ts": now, "data": data}
    return data


async def simulate_custom_impact(
    diameter_m: float,
    velocity_km_s: float,
    angle_deg: float = 45.0,
    density_kg_m3: float = DEFAULT_DENSITY,
) -> dict:
    """Run impact physics simulation for custom asteroid parameters."""
    # Clamp inputs to reasonable ranges
    diameter_m = max(0.1, min(diameter_m, 500_000))
    velocity_km_s = max(1.0, min(velocity_km_s, 72.0))
    angle_deg = max(5.0, min(angle_deg, 90.0))
    density_kg_m3 = max(500.0, min(density_kg_m3, 8000.0))

    simulation = _compute_impact_physics(
        diameter_m=diameter_m,
        velocity_km_s=velocity_km_s,
        angle_deg=angle_deg,
        density_kg_m3=density_kg_m3,
    )

    # Additional context
    simulation["input"] = {
        "diameter_m": diameter_m,
        "velocity_km_s": velocity_km_s,
        "angle_deg": angle_deg,
        "density_kg_m3": density_kg_m3,
    }

    # Scale comparisons
    energy_mt = simulation["energy_megatons"]
    simulation["scale_comparisons"] = {
        "hiroshima": round(simulation.get("hiroshima_equivalent", 0), 1),
        "tsar_bomba": round(energy_mt / TSAR_BOMBA_MT, 4) if energy_mt > 0 else 0,
        "chicxulub": round(energy_mt / CHICXULUB_MT, 8) if energy_mt > 0 else 0,
    }

    # Destruction radius estimates
    if energy_mt > 0:
        try:
            thermal_radius_km = round(2.5 * (energy_mt ** 0.41), 2)
            blast_radius_km = round(1.4 * (energy_mt ** 0.33), 2)
        except (ValueError, OverflowError):
            thermal_radius_km = 0.0
            blast_radius_km = 0.0
    else:
        thermal_radius_km = 0.0
        blast_radius_km = 0.0

    simulation["destruction_radii"] = {
        "thermal_radiation_km": thermal_radius_km,
        "blast_wave_km": blast_radius_km,
        "fireball_km": simulation["fireball_radius_km"],
    }

    return simulation
