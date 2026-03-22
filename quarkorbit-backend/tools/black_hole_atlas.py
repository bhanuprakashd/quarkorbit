"""
Black Hole Atlas — Comprehensive catalog of stellar, merger, and supermassive black holes.
Sources: SIMBAD TAP (X-ray binaries, AGN/QSOs), GWOSC (merger events).
Optional AI analysis via OpenRouter.
"""

import asyncio
import math
import os
import time
from datetime import datetime, timezone

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_MAX_CACHE = 100
_CACHE_TTL = 3600  # 1 hour

# ── Physical constants ───────────────────────────────────────────────
G = 6.674e-11          # m³ kg⁻¹ s⁻²
M_SUN = 1.989e30       # kg
C = 2.998e8            # m/s
HBAR = 1.055e-34       # J·s
K_B = 1.381e-23        # J/K
H0 = 70.0              # km/s/Mpc  (Hubble constant)

# ── API URLs ─────────────────────────────────────────────────────────
SIMBAD_TAP = "https://simbad.cds.unistra.fr/simbad/sim-tap/sync"

XRAY_QUERY = (
    "SELECT TOP 60 main_id, ra, dec, otype_txt, sp_type, rvz_radvel, "
    "plx_value, flux_V, flux_B, flux_J "
    "FROM basic "
    "WHERE otype_txt LIKE '%X-ray%Bin%' AND flux_V IS NOT NULL "
    "ORDER BY flux_V ASC"
)

AGN_QUERY = (
    "SELECT TOP 50 main_id, ra, dec, otype_txt, rvz_redshift, flux_V "
    "FROM basic "
    "WHERE (otype_txt LIKE '%AGN%' OR otype_txt LIKE '%QSO%' "
    "OR otype_txt LIKE '%Seyfert%') "
    "AND rvz_redshift IS NOT NULL "
    "ORDER BY rvz_redshift ASC"
)

GWOSC_URL = "https://gwosc.org/eventapi/json/allevents/"

NS_MAX_MASS = 3.0  # neutron star upper mass limit


# ── Helpers ──────────────────────────────────────────────────────────
def _safe_float(val, default=None):
    if val is None:
        return default
    try:
        return float(val)
    except (ValueError, TypeError):
        return default


def _safe_str(val, default=""):
    if val is None:
        return default
    return str(val).strip()


def _schwarzschild_radius_km(mass_solar: float) -> float:
    """Schwarzschild radius in km for given mass in solar masses."""
    mass_kg = mass_solar * M_SUN
    r_s = 2 * G * mass_kg / (C ** 2)
    return r_s / 1000.0


def _event_horizon_area_km2(r_s_km: float) -> float:
    return 4 * math.pi * r_s_km ** 2


def _hawking_temperature(mass_solar: float) -> float:
    """Hawking temperature in Kelvin."""
    mass_kg = mass_solar * M_SUN
    if mass_kg <= 0:
        return 0.0
    return HBAR * C ** 3 / (8 * math.pi * G * mass_kg * K_B)


def _evaporation_time_yr(mass_solar: float) -> float:
    """Hawking evaporation time in years."""
    mass_kg = mass_solar * M_SUN
    if mass_kg <= 0:
        return 0.0
    t_s = 5120 * math.pi * G ** 2 * mass_kg ** 3 / (HBAR * C ** 4)
    return t_s / (365.25 * 24 * 3600)


def _mass_comparison(mass_solar: float) -> str:
    if mass_solar < 100:
        return f"{mass_solar:.1f} times the mass of our Sun"
    elif mass_solar < 1e6:
        return f"{mass_solar:,.0f} times the mass of our Sun"
    elif mass_solar < 1e9:
        return f"{mass_solar / 1e6:.1f} million times the mass of our Sun"
    else:
        return f"{mass_solar / 1e9:.1f} billion times the mass of our Sun"


def _compute_physics(mass_solar: float) -> dict:
    """Compute all BH physics for a given mass."""
    r_s = _schwarzschild_radius_km(mass_solar)
    area = _event_horizon_area_km2(r_s)
    t_h = _hawking_temperature(mass_solar)
    t_evap = _evaporation_time_yr(mass_solar)
    return {
        "schwarzschild_radius_km": round(r_s, 4),
        "event_horizon_area_km2": area,
        "hawking_temperature_k": t_h,
        "evaporation_time_yr": t_evap,
        "comparison": _mass_comparison(mass_solar),
    }


# ── Fetchers ─────────────────────────────────────────────────────────
async def _fetch_xray_binaries(client: httpx.AsyncClient) -> list[dict]:
    """Fetch X-ray binaries (stellar-mass BH candidates) from SIMBAD."""
    try:
        resp = await client.get(SIMBAD_TAP, params={
            "request": "doQuery",
            "lang": "adql",
            "format": "json",
            "query": XRAY_QUERY,
        })
        resp.raise_for_status()
        data = resp.json()
        rows = data.get("data", [])
        columns = [c.get("name", "") for c in data.get("metadata", [])]

        results = []
        for row in rows:
            rec = dict(zip(columns, row))
            name = _safe_str(rec.get("main_id"), "Unknown")
            ra = _safe_float(rec.get("ra"))
            dec = _safe_float(rec.get("dec"))
            otype = _safe_str(rec.get("otype_txt"))
            flux_v = _safe_float(rec.get("flux_V"))
            plx = _safe_float(rec.get("plx_value"))

            # Estimate mass: stellar BHs typically 5-20 M☉
            # Use brightness as rough proxy: brighter = more massive companion
            mass_estimate = 10.0  # default
            if flux_v is not None:
                if flux_v < 8:
                    mass_estimate = 15.0
                elif flux_v < 12:
                    mass_estimate = 10.0
                else:
                    mass_estimate = 7.0

            # Distance from parallax
            distance_pc = None
            distance_mpc = None
            if plx and plx > 0:
                distance_pc = 1000.0 / plx
                distance_mpc = distance_pc / 1e6

            physics = _compute_physics(mass_estimate)

            results.append({
                "name": name,
                "ra": round(ra, 5) if ra is not None else None,
                "dec": round(dec, 5) if dec is not None else None,
                "type": "stellar",
                "subtype": "X-ray binary",
                "mass_solar": mass_estimate,
                "mass_display": f"{mass_estimate:.1f} M\u2609",
                "schwarzschild_radius_km": physics["schwarzschild_radius_km"],
                "hawking_temperature_k": physics["hawking_temperature_k"],
                "evaporation_time_yr": physics["evaporation_time_yr"],
                "event_horizon_area_km2": physics["event_horizon_area_km2"],
                "distance_mpc": round(distance_mpc, 6) if distance_mpc else None,
                "redshift": None,
                "comparison": physics["comparison"],
                "source": "SIMBAD",
                "otype": otype,
                "magnitude_v": flux_v,
                "ai_analysis": None,
            })
        return results
    except Exception as e:
        print(f"[black_hole_atlas] X-ray binary fetch failed: {e}")
        return []


async def _fetch_merger_bhs(client: httpx.AsyncClient) -> list[dict]:
    """Fetch BBH and NSBH merger events from GWOSC."""
    try:
        resp = await client.get(GWOSC_URL)
        resp.raise_for_status()
        raw = resp.json()
        events_raw = raw.get("events", {})

        results = []
        seen = set()
        for key, ev in events_raw.items():
            name = ev.get("commonName", key.split("-v")[0])
            if name in seen:
                continue
            seen.add(name)

            catalog = ev.get("catalog.shortName", "")
            if "marginal" in catalog.lower():
                continue

            m1 = _safe_float(ev.get("mass_1_source"))
            m2 = _safe_float(ev.get("mass_2_source"))
            if m1 is None or m2 is None:
                continue

            # Classify
            if m1 <= NS_MAX_MASS and m2 <= NS_MAX_MASS:
                continue  # BNS, skip
            if m1 > NS_MAX_MASS and m2 > NS_MAX_MASS:
                subtype = "BBH"
            else:
                subtype = "NSBH"

            final_mass = _safe_float(ev.get("final_mass_source"))
            distance = _safe_float(ev.get("luminosity_distance"))
            redshift = _safe_float(ev.get("redshift"))

            total_mass = m1 + m2
            energy_radiated = (total_mass - final_mass) if final_mass else None

            # Use final mass for physics, or total if unavailable
            bh_mass = final_mass if final_mass else total_mass
            physics = _compute_physics(bh_mass)

            results.append({
                "name": name,
                "ra": None,
                "dec": None,
                "type": "merger",
                "subtype": subtype,
                "mass_solar": round(bh_mass, 1),
                "mass_display": f"{bh_mass:.1f} M\u2609",
                "mass_1": round(m1, 1),
                "mass_2": round(m2, 1),
                "final_mass": round(final_mass, 1) if final_mass else None,
                "energy_radiated_solar": round(energy_radiated, 1) if energy_radiated else None,
                "schwarzschild_radius_km": physics["schwarzschild_radius_km"],
                "hawking_temperature_k": physics["hawking_temperature_k"],
                "evaporation_time_yr": physics["evaporation_time_yr"],
                "event_horizon_area_km2": physics["event_horizon_area_km2"],
                "distance_mpc": round(distance, 1) if distance else None,
                "redshift": round(redshift, 3) if redshift else None,
                "comparison": physics["comparison"],
                "source": "GWOSC",
                "catalog": catalog,
                "ai_analysis": None,
            })

        results.sort(key=lambda e: e["mass_solar"], reverse=True)
        return results
    except Exception as e:
        print(f"[black_hole_atlas] GWOSC fetch failed: {e}")
        return []


async def _fetch_supermassive(client: httpx.AsyncClient) -> list[dict]:
    """Fetch AGN/QSO (supermassive BH hosts) from SIMBAD."""
    try:
        resp = await client.get(SIMBAD_TAP, params={
            "request": "doQuery",
            "lang": "adql",
            "format": "json",
            "query": AGN_QUERY,
        })
        resp.raise_for_status()
        data = resp.json()
        rows = data.get("data", [])
        columns = [c.get("name", "") for c in data.get("metadata", [])]

        results = []
        for row in rows:
            rec = dict(zip(columns, row))
            name = _safe_str(rec.get("main_id"), "Unknown")
            ra = _safe_float(rec.get("ra"))
            dec = _safe_float(rec.get("dec"))
            otype = _safe_str(rec.get("otype_txt"))
            redshift = _safe_float(rec.get("rvz_redshift"))
            flux_v = _safe_float(rec.get("flux_V"))

            # Distance from redshift (Hubble law, rough)
            distance_mpc = None
            if redshift and redshift > 0:
                distance_mpc = (redshift * C / 1000.0) / H0  # c in km/s

            # Mass estimate from luminosity class
            # QSOs are typically 10^8-10^10 M☉, Seyferts 10^6-10^8
            if "QSO" in otype or "Quasar" in otype:
                mass_estimate = 1e9
                if flux_v and flux_v < 16:
                    mass_estimate = 5e9
                elif flux_v and flux_v < 18:
                    mass_estimate = 1e9
                else:
                    mass_estimate = 5e8
            elif "Seyfert" in otype:
                mass_estimate = 5e7
                if flux_v and flux_v < 12:
                    mass_estimate = 1e8
            else:
                mass_estimate = 1e8

            physics = _compute_physics(mass_estimate)

            # Determine subtype from otype
            if "QSO" in otype or "Quasar" in otype:
                subtype = "Quasar"
            elif "Seyfert" in otype:
                subtype = "Seyfert Galaxy"
            else:
                subtype = "AGN"

            results.append({
                "name": name,
                "ra": round(ra, 5) if ra is not None else None,
                "dec": round(dec, 5) if dec is not None else None,
                "type": "supermassive",
                "subtype": subtype,
                "mass_solar": mass_estimate,
                "mass_display": f"{mass_estimate:.2e} M\u2609",
                "schwarzschild_radius_km": physics["schwarzschild_radius_km"],
                "hawking_temperature_k": physics["hawking_temperature_k"],
                "evaporation_time_yr": physics["evaporation_time_yr"],
                "event_horizon_area_km2": physics["event_horizon_area_km2"],
                "distance_mpc": round(distance_mpc, 1) if distance_mpc else None,
                "redshift": round(redshift, 4) if redshift else None,
                "comparison": physics["comparison"],
                "source": "SIMBAD",
                "otype": otype,
                "magnitude_v": flux_v,
                "ai_analysis": None,
            })
        return results
    except Exception as e:
        print(f"[black_hole_atlas] AGN/QSO fetch failed: {e}")
        return []


async def _ai_analysis(black_holes: list[dict]) -> list[dict]:
    """Add AI analysis for top 5 most massive black holes."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if not api_key:
        return black_holes

    # Find top 5 most massive
    sorted_bhs = sorted(black_holes, key=lambda b: b["mass_solar"], reverse=True)
    top5_names = {b["name"] for b in sorted_bhs[:5]}

    async def _analyze_one(client: httpx.AsyncClient, bh: dict) -> str:
        prompt = (
            f"In 2-3 sentences, explain what makes {bh['name']} scientifically interesting. "
            f"It is a {bh['type']} black hole ({bh['subtype']}) with mass {bh['mass_display']}. "
            f"Schwarzschild radius: {bh['schwarzschild_radius_km']:.2f} km. "
            f"Distance: {bh.get('distance_mpc', 'unknown')} Mpc. "
            f"Be concise and focus on unique physics or observational significance."
        )
        try:
            resp = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 150,
                },
                timeout=15.0,
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"].strip()
        except Exception:
            return None

    async with httpx.AsyncClient(timeout=15.0) as client:
        tasks = []
        indices = []
        for i, bh in enumerate(black_holes):
            if bh["name"] in top5_names:
                tasks.append(_analyze_one(client, bh))
                indices.append(i)

        if tasks:
            results = await asyncio.gather(*tasks, return_exceptions=True)
            for idx, result in zip(indices, results):
                if isinstance(result, str):
                    black_holes[idx]["ai_analysis"] = result

    return black_holes


# ── Main entry ───────────────────────────────────────────────────────
async def get_black_hole_atlas(search: str = None, bh_type: str = None) -> dict:
    """Fetch and return comprehensive black hole catalog."""
    cache_key = f"bh_atlas_{search or 'all'}_{bh_type or 'all'}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            stellar_task = _fetch_xray_binaries(client)
            merger_task = _fetch_merger_bhs(client)
            supermassive_task = _fetch_supermassive(client)

            stellar, mergers, supermassive = await asyncio.gather(
                stellar_task, merger_task, supermassive_task
            )

        all_bhs = stellar + mergers + supermassive

        # Filter by type
        if bh_type:
            bh_type_lower = bh_type.lower()
            if bh_type_lower == "stellar":
                all_bhs = [b for b in all_bhs if b["type"] == "stellar"]
            elif bh_type_lower == "merger":
                all_bhs = [b for b in all_bhs if b["type"] == "merger"]
            elif bh_type_lower == "supermassive":
                all_bhs = [b for b in all_bhs if b["type"] == "supermassive"]

        # Filter by search
        if search:
            q = search.lower()
            all_bhs = [
                b for b in all_bhs
                if q in b["name"].lower()
                or q in b.get("subtype", "").lower()
                or q in b["type"].lower()
            ]

        # AI analysis
        all_bhs = await _ai_analysis(all_bhs)

        # Sort by mass descending
        all_bhs.sort(key=lambda b: b["mass_solar"], reverse=True)

        # Stats
        by_type = {}
        total_mass = 0.0
        distances = []
        for b in all_bhs:
            by_type[b["type"]] = by_type.get(b["type"], 0) + 1
            total_mass += b["mass_solar"]
            if b.get("distance_mpc"):
                distances.append((b["name"], b["distance_mpc"]))

        most_massive = None
        if all_bhs:
            m = all_bhs[0]
            most_massive = {"name": m["name"], "mass_solar": m["mass_solar"], "type": m["type"]}

        closest = None
        most_distant = None
        if distances:
            distances.sort(key=lambda x: x[1])
            closest = {"name": distances[0][0], "distance_mpc": distances[0][1]}
            most_distant = {"name": distances[-1][0], "distance_mpc": distances[-1][1]}

        largest_rs = max((b["schwarzschild_radius_km"] for b in all_bhs), default=0)

        data = {
            "black_holes": all_bhs,
            "stats": {
                "total": len(all_bhs),
                "by_type": by_type,
                "most_massive": most_massive,
                "closest": closest,
                "most_distant": most_distant,
                "total_mass_solar": total_mass,
                "largest_schwarzschild_km": largest_rs,
            },
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }

        if len(_cache) >= _MAX_CACHE:
            oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
            del _cache[oldest]
        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[black_hole_atlas] Failed: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {
            "error": "Service temporarily unavailable",
            "black_holes": [],
            "stats": {"total": 0, "by_type": {}},
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
