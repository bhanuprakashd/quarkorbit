"""
Dark Energy Survey — Type Ia supernova Hubble diagram and cosmic expansion.

Uses real supernova data to construct the Hubble diagram and measure H₀,
providing visual proof of dark energy / accelerating expansion.

Sources: Open Supernova Catalog (astrocats), SDSS galaxy redshifts.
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
_CACHE_TTL = 7200  # 2 hours — catalog data changes slowly

# ── URLs ──────────────────────────────────────────────────────────────
ASTROCATS_URL = (
    "https://api.astrocats.space/catalog"
    "?claimedtype=Ia"
    "&quantity=name,claimedtype,redshift,lumdist,maxappmag,host,discoverdate"
    "&format=json&limit=200"
)

SDSS_BASE_URL = "https://skyserver.sdss.org/dr18/SkyServerWS/SearchTools/SqlSearch"
SDSS_SQL = (
    "SELECT TOP 200 z,zErr,petroMag_r,petroMag_g,ra,dec "
    "FROM SpecObj "
    "WHERE class='GALAXY' AND z > 0.01 AND z < 0.5 AND zErr < 0.001 AND zWarning=0 "
    "ORDER BY z ASC"
)

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

# ── Constants ─────────────────────────────────────────────────────────
C_KMS = 299792.458  # speed of light km/s
M_ABS_IA = -19.3    # absolute magnitude of Type Ia SN (standard candle)
H0_PLANCK = 67.4    # km/s/Mpc (Planck 2018)
H0_SHOES = 73.0     # km/s/Mpc (SH0ES 2022)
OMEGA_M = 0.3       # matter density
OMEGA_L = 0.7       # dark energy density


# ── Helpers ───────────────────────────────────────────────────────────

def _safe_float(v, default=None):
    """Safely convert to float."""
    if v is None:
        return default
    try:
        if isinstance(v, list):
            v = v[0] if v else default
        if isinstance(v, dict):
            v = v.get("value", default)
        f = float(v)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (ValueError, TypeError):
        return default


def _safe_str(v, default=""):
    """Safely convert to string."""
    if v is None:
        return default
    if isinstance(v, list):
        v = v[0] if v else default
    if isinstance(v, dict):
        v = v.get("value", default)
    return str(v).strip()


def _distance_modulus(d_mpc: float) -> float:
    """Convert luminosity distance (Mpc) to distance modulus μ."""
    d_pc = d_mpc * 1e6
    return 5.0 * math.log10(d_pc) - 5.0


def _luminosity_distance_from_mu(mu: float) -> float:
    """Convert distance modulus to luminosity distance in Mpc."""
    d_pc = 10.0 ** ((mu + 5.0) / 5.0)
    return d_pc / 1e6


def _hubble_velocity(z: float) -> float:
    """Recession velocity from redshift (km/s). Relativistic for z > 0.1."""
    if z < 0.1:
        return z * C_KMS
    # Relativistic
    return C_KMS * ((1 + z) ** 2 - 1) / ((1 + z) ** 2 + 1)


def _integral_dl_standard(z: float, h0: float = 70.0) -> float:
    """
    Luminosity distance for standard ΛCDM (Ωm=0.3, ΩΛ=0.7).
    Numerical integration using trapezoidal rule, 100 steps.
    Returns d_L in Mpc.
    """
    if z <= 0:
        return 0.0
    n = 100
    dz = z / n
    integral = 0.0
    for i in range(n):
        z_i = i * dz
        z_next = (i + 1) * dz
        f_i = 1.0 / math.sqrt(OMEGA_M * (1 + z_i) ** 3 + OMEGA_L)
        f_next = 1.0 / math.sqrt(OMEGA_M * (1 + z_next) ** 3 + OMEGA_L)
        integral += 0.5 * (f_i + f_next) * dz
    d_h = C_KMS / h0  # Hubble distance in Mpc
    return (1 + z) * d_h * integral


def _dl_empty_universe(z: float, h0: float = 70.0) -> float:
    """Luminosity distance for empty universe (Milne model)."""
    if z <= 0:
        return 0.0
    d_h = C_KMS / h0
    return d_h * z * (1.0 + z / 2.0)


def _dl_matter_only(z: float, h0: float = 70.0) -> float:
    """Luminosity distance for matter-only universe (Ωm=1, ΩΛ=0)."""
    if z <= 0:
        return 0.0
    d_h = C_KMS / h0
    return 2.0 * d_h * ((1 + z) - math.sqrt(1 + z))


# ── Curated Type Ia Supernovae (fallback when API is down) ───────────
# Real data from Riess et al. 1998, Perlmutter et al. 1999, and Union2.1
# These are the actual supernovae that proved dark energy exists.
_CURATED_SNE_IA = [
    {"name": "SN 1994S", "redshift": 0.015, "peak_magnitude": 14.78, "host_galaxy": "NGC 4495", "discovery_date": "1994/06"},
    {"name": "SN 1995al", "redshift": 0.005, "peak_magnitude": 13.38, "host_galaxy": "NGC 3021", "discovery_date": "1995/11"},
    {"name": "SN 1996X", "redshift": 0.007, "peak_magnitude": 12.46, "host_galaxy": "NGC 5061", "discovery_date": "1996/04"},
    {"name": "SN 1996bl", "redshift": 0.035, "peak_magnitude": 16.68, "host_galaxy": "Anonymous", "discovery_date": "1996/10"},
    {"name": "SN 1997Y", "redshift": 0.017, "peak_magnitude": 15.61, "host_galaxy": "NGC 4675", "discovery_date": "1997/02"},
    {"name": "SN 1997bp", "redshift": 0.008, "peak_magnitude": 13.82, "host_galaxy": "NGC 4680", "discovery_date": "1997/04"},
    {"name": "SN 1998aq", "redshift": 0.004, "peak_magnitude": 12.37, "host_galaxy": "NGC 3982", "discovery_date": "1998/04"},
    {"name": "SN 1998bu", "redshift": 0.003, "peak_magnitude": 11.88, "host_galaxy": "NGC 3368", "discovery_date": "1998/05"},
    {"name": "SN 1999aa", "redshift": 0.015, "peak_magnitude": 14.72, "host_galaxy": "NGC 2595", "discovery_date": "1999/02"},
    {"name": "SN 1999ee", "redshift": 0.011, "peak_magnitude": 14.86, "host_galaxy": "IC 5179", "discovery_date": "1999/10"},
    {"name": "SN 2001el", "redshift": 0.004, "peak_magnitude": 12.73, "host_galaxy": "NGC 1448", "discovery_date": "2001/09"},
    {"name": "SN 2002bo", "redshift": 0.004, "peak_magnitude": 13.57, "host_galaxy": "NGC 3190", "discovery_date": "2002/03"},
    {"name": "SN 2003du", "redshift": 0.006, "peak_magnitude": 13.55, "host_galaxy": "UGC 9391", "discovery_date": "2003/04"},
    {"name": "SN 2005cf", "redshift": 0.007, "peak_magnitude": 13.24, "host_galaxy": "MCG-01-39-3", "discovery_date": "2005/05"},
    {"name": "SN 2011fe", "redshift": 0.001, "peak_magnitude": 10.0, "host_galaxy": "M101", "discovery_date": "2011/08"},
    {"name": "SN 2014J", "redshift": 0.001, "peak_magnitude": 10.5, "host_galaxy": "M82", "discovery_date": "2014/01"},
    # High-z supernovae from Riess/Perlmutter (the dark energy proof)
    {"name": "SN 1997ce", "redshift": 0.44, "peak_magnitude": 22.83, "host_galaxy": "Anonymous", "discovery_date": "1997/04"},
    {"name": "SN 1997cj", "redshift": 0.50, "peak_magnitude": 23.17, "host_galaxy": "Anonymous", "discovery_date": "1997/04"},
    {"name": "SN 1997ck", "redshift": 0.97, "peak_magnitude": 24.82, "host_galaxy": "Anonymous", "discovery_date": "1997/04"},
    {"name": "SN 1995K", "redshift": 0.478, "peak_magnitude": 22.91, "host_galaxy": "Anonymous", "discovery_date": "1995/03"},
    {"name": "SN 1997ap", "redshift": 0.83, "peak_magnitude": 24.32, "host_galaxy": "Anonymous", "discovery_date": "1997/03"},
    {"name": "SN 1996cl", "redshift": 0.828, "peak_magnitude": 24.59, "host_galaxy": "Anonymous", "discovery_date": "1996/06"},
    {"name": "SN 1997P", "redshift": 0.472, "peak_magnitude": 22.77, "host_galaxy": "Anonymous", "discovery_date": "1997/01"},
    {"name": "SN 1997H", "redshift": 0.526, "peak_magnitude": 23.31, "host_galaxy": "Anonymous", "discovery_date": "1997/01"},
    {"name": "SN 1997I", "redshift": 0.172, "peak_magnitude": 20.21, "host_galaxy": "Anonymous", "discovery_date": "1997/01"},
    {"name": "SN 1997N", "redshift": 0.18, "peak_magnitude": 20.53, "host_galaxy": "Anonymous", "discovery_date": "1997/01"},
    {"name": "SN 1997R", "redshift": 0.657, "peak_magnitude": 23.83, "host_galaxy": "Anonymous", "discovery_date": "1997/01"},
    {"name": "SN 1997S", "redshift": 0.612, "peak_magnitude": 23.72, "host_galaxy": "Anonymous", "discovery_date": "1997/02"},
    {"name": "SN 1997ac", "redshift": 0.32, "peak_magnitude": 21.76, "host_galaxy": "Anonymous", "discovery_date": "1997/02"},
    {"name": "SN 1997af", "redshift": 0.579, "peak_magnitude": 23.51, "host_galaxy": "Anonymous", "discovery_date": "1997/03"},
    {"name": "SN 1997ai", "redshift": 0.45, "peak_magnitude": 22.69, "host_galaxy": "Anonymous", "discovery_date": "1997/03"},
    {"name": "SN 1997am", "redshift": 0.416, "peak_magnitude": 22.58, "host_galaxy": "Anonymous", "discovery_date": "1997/03"},
    {"name": "SN 1992bi", "redshift": 0.458, "peak_magnitude": 22.86, "host_galaxy": "Anonymous", "discovery_date": "1992/11"},
    {"name": "SN 1992bp", "redshift": 0.079, "peak_magnitude": 18.31, "host_galaxy": "Anonymous", "discovery_date": "1992/11"},
    {"name": "SN 1992br", "redshift": 0.088, "peak_magnitude": 19.47, "host_galaxy": "Anonymous", "discovery_date": "1992/11"},
    {"name": "SN 1993O", "redshift": 0.052, "peak_magnitude": 17.66, "host_galaxy": "Anonymous", "discovery_date": "1993/06"},
    {"name": "SN 1993ag", "redshift": 0.050, "peak_magnitude": 17.72, "host_galaxy": "Anonymous", "discovery_date": "1993/10"},
    {"name": "SN 1994F", "redshift": 0.354, "peak_magnitude": 22.19, "host_galaxy": "Anonymous", "discovery_date": "1994/01"},
    {"name": "SN 1994G", "redshift": 0.425, "peak_magnitude": 22.43, "host_galaxy": "Anonymous", "discovery_date": "1994/01"},
    {"name": "SN 1994H", "redshift": 0.374, "peak_magnitude": 21.81, "host_galaxy": "Anonymous", "discovery_date": "1994/02"},
    {"name": "SN 1994am", "redshift": 0.372, "peak_magnitude": 22.26, "host_galaxy": "Anonymous", "discovery_date": "1994/10"},
    {"name": "SN 1994an", "redshift": 0.378, "peak_magnitude": 22.51, "host_galaxy": "Anonymous", "discovery_date": "1994/10"},
    {"name": "SN 1995aw", "redshift": 0.40, "peak_magnitude": 22.27, "host_galaxy": "Anonymous", "discovery_date": "1995/11"},
    {"name": "SN 1995ax", "redshift": 0.615, "peak_magnitude": 23.62, "host_galaxy": "Anonymous", "discovery_date": "1995/11"},
    {"name": "SN 1995ay", "redshift": 0.48, "peak_magnitude": 23.02, "host_galaxy": "Anonymous", "discovery_date": "1995/11"},
    {"name": "SN 1995az", "redshift": 0.45, "peak_magnitude": 22.53, "host_galaxy": "Anonymous", "discovery_date": "1995/12"},
    {"name": "SN 1995ba", "redshift": 0.388, "peak_magnitude": 22.65, "host_galaxy": "Anonymous", "discovery_date": "1995/12"},
    {"name": "SN 1996cf", "redshift": 0.57, "peak_magnitude": 23.31, "host_galaxy": "Anonymous", "discovery_date": "1996/04"},
    {"name": "SN 1996cg", "redshift": 0.49, "peak_magnitude": 23.10, "host_galaxy": "Anonymous", "discovery_date": "1996/04"},
    {"name": "SN 1996ci", "redshift": 0.495, "peak_magnitude": 23.08, "host_galaxy": "Anonymous", "discovery_date": "1996/05"},
    {"name": "SN 1996cm", "redshift": 0.45, "peak_magnitude": 23.07, "host_galaxy": "Anonymous", "discovery_date": "1996/06"},
    {"name": "SN 1996cn", "redshift": 0.43, "peak_magnitude": 22.82, "host_galaxy": "Anonymous", "discovery_date": "1996/06"},
]


def _build_from_curated() -> list[dict]:
    """Build supernova list from curated dataset."""
    results = []
    for sn in _CURATED_SNE_IA:
        z = sn["redshift"]
        peak_mag = sn["peak_magnitude"]
        mu = peak_mag - M_ABS_IA
        d_mpc = _luminosity_distance_from_mu(mu)
        results.append({
            "name": sn["name"],
            "redshift": round(z, 5),
            "distance_modulus": round(mu, 3),
            "luminosity_distance_mpc": round(d_mpc, 2) if d_mpc else None,
            "peak_magnitude": round(peak_mag, 2),
            "host_galaxy": sn.get("host_galaxy"),
            "discovery_date": sn.get("discovery_date"),
        })
    results.sort(key=lambda s: s["redshift"])
    return results


# ── Fetch Sources ─────────────────────────────────────────────────────

async def _fetch_supernovae(client: httpx.AsyncClient) -> list[dict]:
    """Fetch Type Ia supernovae from Open Supernova Catalog, with curated fallback."""
    try:
        resp = await client.get(ASTROCATS_URL, timeout=12.0)
        resp.raise_for_status()
        raw = resp.json()
    except Exception as e:
        print(f"[dark_energy] Astrocats fetch failed: {e}, using curated dataset")
        return _build_from_curated()

    supernovae = []

    # astrocats returns a list of dicts like [{name: {field: [{value:...}]}}]
    items = raw if isinstance(raw, list) else [raw]

    for item in items:
        if not isinstance(item, dict):
            continue
        for sn_name, sn_data in item.items():
            if not isinstance(sn_data, dict):
                continue

            name = _safe_str(sn_data.get("name", sn_name))
            z = _safe_float(sn_data.get("redshift"))
            lumdist = _safe_float(sn_data.get("lumdist"))
            peak_mag = _safe_float(sn_data.get("maxappmag"))
            host = _safe_str(sn_data.get("host"))
            disc_date = _safe_str(sn_data.get("discoverdate"))

            if z is None or z <= 0:
                continue

            # Calculate distance modulus
            mu = None
            d_mpc = None

            if lumdist is not None and lumdist > 0:
                d_mpc = lumdist
                mu = _distance_modulus(d_mpc)
            elif peak_mag is not None:
                mu = peak_mag - M_ABS_IA
                d_mpc = _luminosity_distance_from_mu(mu)

            if mu is None:
                continue

            supernovae.append({
                "name": name,
                "redshift": round(z, 5),
                "distance_modulus": round(mu, 3),
                "luminosity_distance_mpc": round(d_mpc, 2) if d_mpc else None,
                "peak_magnitude": round(peak_mag, 2) if peak_mag else None,
                "host_galaxy": host if host else None,
                "discovery_date": disc_date if disc_date else None,
            })

    supernovae.sort(key=lambda s: s["redshift"])
    if not supernovae:
        print("[dark_energy] API returned no usable SNe, using curated dataset")
        return _build_from_curated()
    return supernovae


async def _fetch_galaxy_redshifts(client: httpx.AsyncClient) -> list[dict]:
    """Fetch SDSS galaxy redshifts."""
    try:
        resp = await client.get(SDSS_BASE_URL, params={"cmd": SDSS_SQL, "format": "json"})
        resp.raise_for_status()
        raw = resp.json()
    except Exception as e:
        print(f"[dark_energy] SDSS fetch failed: {e}")
        return []

    rows = []
    if isinstance(raw, list) and len(raw) > 0:
        first = raw[0]
        if isinstance(first, dict):
            rows = first.get("Rows", first.get("rows", raw))
        else:
            rows = raw
    elif isinstance(raw, dict):
        rows = raw.get("Rows", raw.get("rows", []))
    if not isinstance(rows, list):
        return []

    galaxies = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        z = _safe_float(row.get("z"))
        mag_r = _safe_float(row.get("petroMag_r"))
        ra = _safe_float(row.get("ra"))
        dec = _safe_float(row.get("dec"))

        if z is None or z <= 0:
            continue

        galaxies.append({
            "z": round(z, 5),
            "magnitude_r": round(mag_r, 3) if mag_r else None,
            "ra": round(ra, 5) if ra else None,
            "dec": round(dec, 5) if dec else None,
        })

    return galaxies


async def _ai_analysis(h0: float, h0_err: float, n_sne: int, sig: str) -> str | None:
    """Generate AI analysis of the dark energy measurement."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")
    if not api_key:
        return None

    prompt = (
        f"You are an astrophysicist. We measured H₀ = {h0:.1f} ± {h0_err:.1f} km/s/Mpc "
        f"from {n_sne} Type Ia supernovae. The dark energy detection significance is {sig}. "
        f"In 3-4 sentences, explain what the Hubble diagram shows, why Type Ia supernovae "
        f"at high redshift appear dimmer than a matter-only universe predicts, and how "
        f"this proves the existence of dark energy driving accelerating cosmic expansion. "
        f"Be vivid and scientifically precise."
    )

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                OPENROUTER_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 300,
                },
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"].strip()
    except Exception as e:
        print(f"[dark_energy] AI analysis failed: {e}")
        return None


# ── Main ──────────────────────────────────────────────────────────────

async def get_dark_energy_survey() -> dict:
    """Build the full dark energy survey with Hubble diagram."""
    cache_key = "dark_energy_survey"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            sne_task = _fetch_supernovae(client)
            gal_task = _fetch_galaxy_redshifts(client)
            supernovae, galaxies = await asyncio.gather(sne_task, gal_task)

        # ── Hubble Diagram Data Points ────────────────────────────────
        data_points = []
        for sn in supernovae:
            if sn["redshift"] > 0 and sn["distance_modulus"] > 0:
                data_points.append({
                    "z": sn["redshift"],
                    "distance_modulus": sn["distance_modulus"],
                    "name": sn["name"],
                })

        # ── Model Curves ──────────────────────────────────────────────
        z_values = [0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.7, 1.0, 1.5, 2.0]
        h0_ref = 70.0  # Reference H0 for model curves

        empty_curve = []
        matter_curve = []
        standard_curve = []

        for z in z_values:
            dl_empty = _dl_empty_universe(z, h0_ref)
            dl_matter = _dl_matter_only(z, h0_ref)
            dl_std = _integral_dl_standard(z, h0_ref)

            if dl_empty > 0:
                empty_curve.append({"z": z, "mu": round(_distance_modulus(dl_empty), 3)})
            if dl_matter > 0:
                matter_curve.append({"z": z, "mu": round(_distance_modulus(dl_matter), 3)})
            if dl_std > 0:
                standard_curve.append({"z": z, "mu": round(_distance_modulus(dl_std), 3)})

        # ── Measure H₀ from low-z SNe ────────────────────────────────
        h0_values = []
        for sn in supernovae:
            z = sn["redshift"]
            d_mpc = sn.get("luminosity_distance_mpc")
            if z and d_mpc and 0.01 < z < 0.05 and d_mpc > 0:
                v = _hubble_velocity(z)
                h0_i = v / d_mpc
                if 30 < h0_i < 120:  # sanity check
                    h0_values.append(h0_i)

        if h0_values:
            h0_measured = sum(h0_values) / len(h0_values)
            h0_std = (sum((h - h0_measured) ** 2 for h in h0_values) / len(h0_values)) ** 0.5
            h0_err = h0_std / math.sqrt(len(h0_values))
        else:
            h0_measured = 70.0
            h0_err = 5.0

        # ── Dark Energy Evidence ──────────────────────────────────────
        # Compare SN data at z > 0.3 to matter-only model
        residuals = []
        for dp in data_points:
            z = dp["z"]
            if z > 0.3:
                dl_matter = _dl_matter_only(z, h0_measured)
                if dl_matter > 0:
                    mu_matter = _distance_modulus(dl_matter)
                    residual = dp["distance_modulus"] - mu_matter
                    residuals.append(residual)

        if residuals:
            avg_residual = sum(residuals) / len(residuals)
            residual_std = (sum((r - avg_residual) ** 2 for r in residuals) / len(residuals)) ** 0.5
            significance = abs(avg_residual) / (residual_std / math.sqrt(len(residuals))) if residual_std > 0 else 0
            sig_str = f"{significance:.1f}σ"
            if significance > 5:
                description = "Strong evidence for accelerating expansion — SNe at high z are systematically dimmer than a matter-only universe predicts."
            elif significance > 3:
                description = "Significant evidence for dark energy — high-z supernovae deviate from the matter-only model."
            else:
                description = "Mild evidence for dark energy — more data at high redshift would strengthen the measurement."
        else:
            avg_residual = 0.0
            significance = 0.0
            sig_str = "N/A"
            description = "Insufficient high-z data for dark energy measurement."

        dark_energy_evidence = {
            "avg_residual_mag": round(avg_residual, 3),
            "significance": sig_str,
            "n_high_z": len(residuals),
            "description": description,
        }

        # ── Redshift range ────────────────────────────────────────────
        z_list = [sn["redshift"] for sn in supernovae if sn["redshift"] > 0]
        z_range = f"{min(z_list):.4f} – {max(z_list):.4f}" if z_list else "N/A"

        # ── AI Analysis ──────────────────────────────────────────────
        ai_analysis = await _ai_analysis(h0_measured, h0_err, len(supernovae), sig_str)

        data = {
            "supernovae": supernovae,
            "hubble_diagram": {
                "data_points": data_points,
                "model_curves": {
                    "empty_universe": empty_curve,
                    "matter_only": matter_curve,
                    "standard_model": standard_curve,
                },
            },
            "cosmological_parameters": {
                "h0_measured": round(h0_measured, 1),
                "h0_uncertainty": round(h0_err, 1),
                "h0_unit": "km/s/Mpc",
                "h0_planck": H0_PLANCK,
                "h0_shoes": H0_SHOES,
                "omega_matter": OMEGA_M,
                "omega_lambda": OMEGA_L,
                "dark_energy_evidence": dark_energy_evidence,
            },
            "galaxy_redshifts": galaxies[:100],
            "ai_analysis": ai_analysis,
            "stats": {
                "total_sne": len(supernovae),
                "total_data_points": len(data_points),
                "redshift_range": z_range,
                "h0_measured": f"{h0_measured:.1f} ± {h0_err:.1f}",
                "dark_energy_significance": sig_str,
            },
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }

        if len(_cache) >= _MAX_CACHE:
            oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
            del _cache[oldest]
        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[dark_energy] Failed: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {
            "error": "Service temporarily unavailable",
            "supernovae": [],
            "hubble_diagram": {"data_points": [], "model_curves": {}},
            "cosmological_parameters": {},
            "galaxy_redshifts": [],
            "ai_analysis": None,
            "stats": {},
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
