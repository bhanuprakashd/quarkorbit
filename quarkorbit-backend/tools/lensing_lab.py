"""
Gravitational Lensing Lab — Known lens system catalog from SIMBAD TAP
plus Einstein ring calculator with full lensing physics.

Data source: SIMBAD TAP (public, no auth required).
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
_CACHE_TTL = 1800  # 30 minutes

# ── Physical constants ───────────────────────────────────────────────
G = 6.674e-11          # m³/(kg·s²)
C = 2.998e8            # m/s
C_KMS = 299792.458     # km/s
H0 = 70.0              # km/s/Mpc
H0_SI = H0 * 1e3 / (3.086e22)  # 1/s
M_SUN = 1.989e30       # kg
MPC_TO_M = 3.086e22    # meters per Mpc
ARCSEC_PER_RAD = 206265.0
Q0 = -0.55             # deceleration parameter (accelerating universe)

SIMBAD_TAP_URL = "https://simbad.cds.unistra.fr/simbad/sim-tap/sync"

# Famous gravitational lens systems (curated fallback)
FAMOUS_LENSES = [
    {"name": "Einstein Cross (Q2237+0305)", "ra": 340.128, "dec": 3.355, "type": "GravLensSystem", "redshift": 0.0394, "source_z": 1.695, "lens_mass_note": "Spiral galaxy ~10^10 M☉"},
    {"name": "Twin Quasar (QSO 0957+561)", "ra": 150.364, "dec": 55.898, "type": "GravLensSystem", "redshift": 0.36, "source_z": 1.41, "lens_mass_note": "Galaxy cluster ~10^13 M☉"},
    {"name": "Cosmic Horseshoe", "ra": 172.097, "dec": 20.614, "type": "GravLensSystem", "redshift": 0.444, "source_z": 2.381, "lens_mass_note": "LRG ~5×10^12 M☉"},
    {"name": "Abell 370 Arc", "ra": 39.975, "dec": -1.575, "type": "GravLensSystem", "redshift": 0.375, "source_z": 0.724, "lens_mass_note": "Galaxy cluster ~10^15 M☉"},
    {"name": "SDP.81 (ALMA Ring)", "ra": 145.245, "dec": -4.440, "type": "GravLensSystem", "redshift": 0.299, "source_z": 3.042, "lens_mass_note": "Elliptical galaxy ~3×10^11 M☉"},
    {"name": "Bullet Cluster Lensing", "ra": 104.625, "dec": -55.945, "type": "GravLensSystem", "redshift": 0.296, "source_z": None, "lens_mass_note": "Merging cluster ~10^15 M☉"},
    {"name": "Abell 2218 Arcs", "ra": 248.971, "dec": 66.212, "type": "GravLensSystem", "redshift": 0.176, "source_z": 2.515, "lens_mass_note": "Galaxy cluster ~10^14 M☉"},
    {"name": "SDSS J1038+4849 (Smiley)", "ra": 159.668, "dec": 48.822, "type": "GravLensSystem", "redshift": 0.43, "source_z": None, "lens_mass_note": "Galaxy cluster"},
    {"name": "Cloverleaf Quasar (H1413+117)", "ra": 213.940, "dec": 11.490, "type": "GravLensSystem", "redshift": None, "source_z": 2.558, "lens_mass_note": "Foreground galaxy"},
    {"name": "SPT0418-47 (Ring)", "ra": 64.541, "dec": -47.483, "type": "GravLensSystem", "redshift": 0.263, "source_z": 4.225, "lens_mass_note": "Elliptical galaxy ~2×10^11 M☉"},
    {"name": "MACS J0416.1-2403", "ra": 64.039, "dec": -24.069, "type": "GravLensSystem", "redshift": 0.396, "source_z": None, "lens_mass_note": "Frontier Fields cluster ~10^15 M☉"},
    {"name": "RXJ1131-1231", "ra": 172.965, "dec": -12.530, "type": "GravLensSystem", "redshift": 0.295, "source_z": 0.658, "lens_mass_note": "Elliptical galaxy ~10^11 M☉"},
    {"name": "B1608+656", "ra": 242.350, "dec": 65.647, "type": "GravLensSystem", "redshift": 0.6304, "source_z": 1.394, "lens_mass_note": "Two interacting galaxies"},
    {"name": "HE0435-1223", "ra": 69.562, "dec": -12.287, "type": "GravLensSystem", "redshift": 0.4546, "source_z": 1.689, "lens_mass_note": "Elliptical galaxy"},
    {"name": "Sunburst Arc (PSZ1 G311.65-18.48)", "ra": 237.525, "dec": -78.183, "type": "GravLensSystem", "redshift": 0.443, "source_z": 2.37, "lens_mass_note": "Galaxy cluster"},
]


def _safe_float(val, default=None):
    """Safely convert a value to float."""
    if val is None:
        return default
    try:
        f = float(val)
        return default if (math.isnan(f) or math.isinf(f)) else f
    except (ValueError, TypeError):
        return default


def _safe_str(val, default=""):
    """Safely convert a value to string."""
    if val is None:
        return default
    return str(val).strip() or default


def _comoving_distance_mpc(z: float) -> float:
    """Compute comoving distance in Mpc using numerical integration of flat LCDM.
    Omega_m = 0.3, Omega_Lambda = 0.7, H0 = 70 km/s/Mpc.
    """
    if z <= 0:
        return 0.0
    omega_m = 0.3
    omega_l = 0.7
    n_steps = 500
    dz = z / n_steps
    integral = 0.0
    for i in range(n_steps):
        z_i = (i + 0.5) * dz
        e_z = math.sqrt(omega_m * (1 + z_i) ** 3 + omega_l)
        integral += dz / e_z
    return (C_KMS / H0) * integral


def _angular_diameter_distance_mpc(z: float) -> float:
    """Angular diameter distance d_A = d_C / (1+z) in Mpc."""
    if z <= 0:
        return 0.0
    return _comoving_distance_mpc(z) / (1 + z)


def _angular_diameter_distance_between(z1: float, z2: float) -> float:
    """Angular diameter distance between two redshifts d_A(z1, z2) in Mpc.
    For flat universe: d_A(z1,z2) = [d_C(z2) - d_C(z1)] / (1 + z2)
    """
    if z2 <= z1 or z1 < 0 or z2 <= 0:
        return 0.0
    dc1 = _comoving_distance_mpc(z1)
    dc2 = _comoving_distance_mpc(z2)
    return (dc2 - dc1) / (1 + z2)


def _einstein_radius(mass_kg: float, d_l_mpc: float, d_s_mpc: float, d_ls_mpc: float) -> float:
    """Compute Einstein radius in radians."""
    if d_l_mpc <= 0 or d_s_mpc <= 0 or d_ls_mpc <= 0 or mass_kg <= 0:
        return 0.0
    d_l_m = d_l_mpc * MPC_TO_M
    d_s_m = d_s_mpc * MPC_TO_M
    d_ls_m = d_ls_mpc * MPC_TO_M
    theta_e_sq = (4 * G * mass_kg / (C ** 2)) * (d_ls_m / (d_l_m * d_s_m))
    if theta_e_sq <= 0:
        return 0.0
    return math.sqrt(theta_e_sq)


def _calculate_lensing_physics(
    mass_solar: float, z_lens: float, z_source: float
) -> dict:
    """Full lensing physics calculation for given parameters."""
    mass_kg = mass_solar * M_SUN

    d_l = _angular_diameter_distance_mpc(z_lens)
    d_s = _angular_diameter_distance_mpc(z_source)
    d_ls = _angular_diameter_distance_between(z_lens, z_source)

    theta_e_rad = _einstein_radius(mass_kg, d_l, d_s, d_ls)
    theta_e_arcsec = theta_e_rad * ARCSEC_PER_RAD

    # Einstein radius physical size at lens plane (kpc)
    r_e_mpc = theta_e_rad * d_l  # in Mpc
    r_e_kpc = r_e_mpc * 1000.0

    # Magnification profile: mu = (u^2 + 2) / (u * sqrt(u^2 + 4))
    offsets = [0.1, 0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 5.0]
    magnification_profile = []
    for u in offsets:
        if u <= 0:
            mag = float("inf")
        else:
            mag = (u ** 2 + 2) / (u * math.sqrt(u ** 2 + 4))
        magnification_profile.append({
            "offset_theta_E": u,
            "magnification": round(mag, 4),
        })

    # Image positions for source at offset beta = 1.0 * theta_E
    beta = theta_e_arcsec * 1.0
    disc = math.sqrt(beta ** 2 + 4 * theta_e_arcsec ** 2) if theta_e_arcsec > 0 else 0
    theta_plus = (beta + disc) / 2
    theta_minus = (beta - disc) / 2

    # Time delay between images (days)
    time_delay_days = 0.0
    if d_l > 0 and d_s > 0 and d_ls > 0 and theta_e_arcsec > 0:
        d_l_m = d_l * MPC_TO_M
        d_s_m = d_s * MPC_TO_M
        d_ls_m = d_ls * MPC_TO_M
        # Convert arcsec to radians for positions
        tp_rad = theta_plus / ARCSEC_PER_RAD
        tm_rad = theta_minus / ARCSEC_PER_RAD
        b_rad = beta / ARCSEC_PER_RAD
        prefactor = (1 + z_lens) / (2 * C) * (d_l_m * d_s_m / d_ls_m)
        delta_phi = (tp_rad - b_rad) ** 2 - (tm_rad - b_rad) ** 2
        time_delay_s = abs(prefactor * delta_phi)
        time_delay_days = time_delay_s / 86400.0

    # Critical surface density Sigma_cr = c^2 d_S / (4 pi G d_L d_LS)
    sigma_cr = 0.0
    if d_l > 0 and d_ls > 0:
        d_s_m = d_s * MPC_TO_M
        d_l_m = d_l * MPC_TO_M
        d_ls_m = d_ls * MPC_TO_M
        sigma_cr = (C ** 2 * d_s_m) / (4 * math.pi * G * d_l_m * d_ls_m)

    # Convergence kappa = Sigma / Sigma_cr for a point mass
    # For a point mass at the Einstein radius: kappa = 1 (by definition)

    return {
        "lens_mass_solar": mass_solar,
        "lens_mass_kg": mass_kg,
        "lens_redshift": z_lens,
        "source_redshift": z_source,
        "distances": {
            "d_L_mpc": round(d_l, 4),
            "d_S_mpc": round(d_s, 4),
            "d_LS_mpc": round(d_ls, 4),
        },
        "einstein_radius_arcsec": round(theta_e_arcsec, 6),
        "einstein_radius_kpc": round(r_e_kpc, 4),
        "magnification_profile": magnification_profile,
        "image_positions_arcsec": {
            "theta_plus": round(theta_plus, 6),
            "theta_minus": round(theta_minus, 6),
            "source_offset_arcsec": round(beta, 6),
        },
        "time_delay_days": round(time_delay_days, 4),
        "critical_surface_density_kg_m2": round(sigma_cr, 4),
    }


async def _fetch_simbad_lenses(client: httpx.AsyncClient) -> list[dict]:
    """Fetch known gravitational lens systems from SIMBAD TAP."""
    query = (
        "SELECT TOP 60 main_id, ra, dec, otype_txt, rvz_redshift, flux_V "
        "FROM basic "
        "WHERE (otype_txt LIKE '%GravLens%' OR otype_txt LIKE '%LensedImage%' "
        "OR otype_txt LIKE '%GravLensSystem%') "
        "ORDER BY flux_V ASC"
    )
    try:
        resp = await client.get(
            SIMBAD_TAP_URL,
            params={
                "request": "doQuery",
                "lang": "adql",
                "format": "json",
                "query": query,
            },
            timeout=20.0,
        )
        resp.raise_for_status()
        data = resp.json()
        rows = data.get("data", [])
        columns = [c.get("name", "").lower() for c in data.get("metadata", [])]

        lenses = []
        for row in rows:
            rec = dict(zip(columns, row))
            name = _safe_str(rec.get("main_id"))
            ra = _safe_float(rec.get("ra"))
            dec = _safe_float(rec.get("dec"))
            z = _safe_float(rec.get("rvz_redshift"))
            otype = _safe_str(rec.get("otype_txt"), "GravLens")
            flux_v = _safe_float(rec.get("flux_v"))

            if not name:
                continue

            lens_entry = {
                "name": name,
                "ra": round(ra, 4) if ra is not None else None,
                "dec": round(dec, 4) if dec is not None else None,
                "type": otype,
                "redshift": round(z, 6) if z is not None else None,
                "apparent_mag_v": round(flux_v, 2) if flux_v is not None else None,
                "einstein_radius_arcsec": None,
                "einstein_radius_kpc": None,
                "source": "SIMBAD",
            }

            # If we have a redshift, estimate Einstein radius assuming
            # a typical galaxy lens (10^11 M_sun) and source at z=2.0
            if z is not None and z > 0.01:
                assumed_mass = 1e11 * M_SUN
                z_source = max(z * 3, z + 0.5)  # reasonable source redshift estimate
                if z_source > 5.0:
                    z_source = 5.0

                d_l = _angular_diameter_distance_mpc(z)
                d_s = _angular_diameter_distance_mpc(z_source)
                d_ls = _angular_diameter_distance_between(z, z_source)

                theta_e = _einstein_radius(assumed_mass, d_l, d_s, d_ls)
                theta_e_arcsec = theta_e * ARCSEC_PER_RAD
                r_e_kpc = theta_e * d_l * 1000.0

                lens_entry["einstein_radius_arcsec"] = round(theta_e_arcsec, 4)
                lens_entry["einstein_radius_kpc"] = round(r_e_kpc, 4)
                lens_entry["assumed_mass_solar"] = 1e11
                lens_entry["assumed_source_z"] = round(z_source, 3)

            lenses.append(lens_entry)

        return lenses
    except Exception as e:
        print(f"[lensing_lab] SIMBAD fetch failed: {e}")
        return []


def _build_famous_lenses() -> list[dict]:
    """Build curated famous lens system catalog with calculated physics."""
    results = []
    for lens in FAMOUS_LENSES:
        z = lens.get("redshift")
        z_src = lens.get("source_z")

        entry = {
            "name": lens["name"],
            "ra": lens.get("ra"),
            "dec": lens.get("dec"),
            "type": lens.get("type", "GravLensSystem"),
            "redshift": z,
            "source_redshift": z_src,
            "lens_mass_note": lens.get("lens_mass_note", ""),
            "einstein_radius_arcsec": None,
            "einstein_radius_kpc": None,
            "source": "Curated Catalog",
        }

        # Calculate Einstein radius if both redshifts are known
        if z is not None and z > 0 and z_src is not None and z_src > z:
            # Estimate mass from note
            mass_solar = 1e11  # default galaxy
            note = lens.get("lens_mass_note", "").lower()
            if "10^15" in note or "cluster" in note:
                mass_solar = 1e14
            elif "10^14" in note:
                mass_solar = 1e14
            elif "10^13" in note:
                mass_solar = 1e13
            elif "10^12" in note or "5×10^12" in note:
                mass_solar = 5e12
            elif "3×10^11" in note:
                mass_solar = 3e11
            elif "2×10^11" in note:
                mass_solar = 2e11
            elif "10^10" in note:
                mass_solar = 1e10

            d_l = _angular_diameter_distance_mpc(z)
            d_s = _angular_diameter_distance_mpc(z_src)
            d_ls = _angular_diameter_distance_between(z, z_src)

            theta_e = _einstein_radius(mass_solar * M_SUN, d_l, d_s, d_ls)
            theta_e_arcsec = theta_e * ARCSEC_PER_RAD
            r_e_kpc = theta_e * d_l * 1000.0

            entry["einstein_radius_arcsec"] = round(theta_e_arcsec, 4)
            entry["einstein_radius_kpc"] = round(r_e_kpc, 4)
            entry["estimated_mass_solar"] = mass_solar

        results.append(entry)

    return results


async def get_lensing_lab(
    lens_mass_solar: float = None,
    source_redshift: float = None,
    lens_redshift: float = None,
) -> dict:
    """
    Gravitational Lensing Lab.

    Two modes:
    - Catalog mode (no params): Fetch known lens systems
    - Calculator mode (params provided): Calculate lensing physics
    """
    cache_key = f"lensing_{lens_mass_solar}_{source_redshift}_{lens_redshift}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    calculator_result = None
    known_lenses = []

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (lensing lab)"},
        ) as client:
            # Always fetch known lenses
            simbad_lenses = await _fetch_simbad_lenses(client)

        # Merge SIMBAD + curated (dedup by name similarity)
        simbad_names = {l["name"].lower().strip() for l in simbad_lenses}
        famous = _build_famous_lenses()

        known_lenses = list(simbad_lenses)
        for fl in famous:
            # Add curated lenses not found in SIMBAD
            name_lower = fl["name"].lower().strip()
            # Check if any SIMBAD name is a substring or vice versa
            already_present = any(
                s in name_lower or name_lower in s
                for s in simbad_names
            )
            if not already_present:
                known_lenses.append(fl)

        # Sort by redshift (those with redshift first)
        known_lenses.sort(
            key=lambda x: (x.get("redshift") is None, x.get("redshift") or 999)
        )

    except Exception as e:
        print(f"[lensing_lab] Error fetching lenses: {e}")
        known_lenses = _build_famous_lenses()

    # Clamp calculator inputs to safe bounds
    if lens_mass_solar is not None:
        lens_mass_solar = max(1.0, min(lens_mass_solar, 1e16))
    if source_redshift is not None:
        source_redshift = max(0.001, min(source_redshift, 20.0))
    if lens_redshift is not None:
        lens_redshift = max(0.001, min(lens_redshift, 20.0))

    # Calculator mode
    if lens_mass_solar is not None and source_redshift is not None and lens_redshift is not None:
        if lens_redshift >= source_redshift:
            calculator_result = {"error": "Lens redshift must be less than source redshift"}
        elif lens_redshift <= 0 or source_redshift <= 0:
            calculator_result = {"error": "Redshifts must be positive"}
        elif lens_mass_solar <= 0:
            calculator_result = {"error": "Mass must be positive"}
        else:
            calculator_result = _calculate_lensing_physics(
                lens_mass_solar, lens_redshift, source_redshift
            )

    # Stats
    radii = [
        l["einstein_radius_arcsec"]
        for l in known_lenses
        if l.get("einstein_radius_arcsec") is not None and l["einstein_radius_arcsec"] > 0
    ]
    avg_radius = round(sum(radii) / len(radii), 4) if radii else None

    redshifts = [
        l["redshift"]
        for l in known_lenses
        if l.get("redshift") is not None
    ]
    avg_redshift = round(sum(redshifts) / len(redshifts), 4) if redshifts else None

    data = {
        "known_lenses": known_lenses,
        "calculator": calculator_result,
        "stats": {
            "total_known_lenses": len(known_lenses),
            "with_redshift": len(redshifts),
            "with_einstein_radius": len(radii),
            "avg_einstein_radius_arcsec": avg_radius,
            "avg_redshift": avg_redshift,
            "min_redshift": round(min(redshifts), 4) if redshifts else None,
            "max_redshift": round(max(redshifts), 4) if redshifts else None,
        },
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }

    if len(_cache) >= _MAX_CACHE:
        oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
        del _cache[oldest]
    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data
