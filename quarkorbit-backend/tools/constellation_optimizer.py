"""
Constellation Coverage Optimizer — Analyze satellite constellation coverage
for communication. Simple spherical geometry, no external APIs needed.

Calculates ground coverage, revisit time, coverage gaps, and optimal configs.
"""

import math

EARTH_RADIUS_KM = 6371.0
EARTH_SURFACE_AREA_KM2 = 4 * math.pi * EARTH_RADIUS_KM ** 2

# ── Preset constellations ──────────────────────────────────────────────

PRESETS = [
    {
        "id": "starlink",
        "name": "Starlink (Gen 1)",
        "description": "SpaceX Starlink LEO broadband constellation — 72 planes, 22 sats each",
        "altitude_km": 550, "inclination_deg": 53.0,
        "num_planes": 72, "sats_per_plane": 22, "min_elevation_deg": 25.0,
    },
    {
        "id": "oneweb",
        "name": "OneWeb",
        "description": "OneWeb LEO broadband — 36 planes, 49 sats per plane (planned)",
        "altitude_km": 1200, "inclination_deg": 87.9,
        "num_planes": 36, "sats_per_plane": 49, "min_elevation_deg": 10.0,
    },
    {
        "id": "iridium",
        "name": "Iridium NEXT",
        "description": "Iridium NEXT voice/data — 6 planes of 11 operational satellites",
        "altitude_km": 780, "inclination_deg": 86.4,
        "num_planes": 6, "sats_per_plane": 11, "min_elevation_deg": 8.8,
    },
    {
        "id": "gps",
        "name": "GPS (Navstar)",
        "description": "US Global Positioning System — 6 planes, 4+ sats per plane (MEO)",
        "altitude_km": 20200, "inclination_deg": 55.0,
        "num_planes": 6, "sats_per_plane": 5, "min_elevation_deg": 5.0,
    },
    {
        "id": "galileo",
        "name": "Galileo",
        "description": "European GNSS — 3 planes of 10 satellites at MEO",
        "altitude_km": 23222, "inclination_deg": 56.0,
        "num_planes": 3, "sats_per_plane": 10, "min_elevation_deg": 5.0,
    },
    {
        "id": "globalstar",
        "name": "Globalstar",
        "description": "Globalstar satellite phone — 8 planes, 6 sats per plane",
        "altitude_km": 1414, "inclination_deg": 52.0,
        "num_planes": 8, "sats_per_plane": 6, "min_elevation_deg": 10.0,
    },
    {
        "id": "telesat",
        "name": "Telesat Lightspeed",
        "description": "Telesat LEO broadband — polar + inclined planes",
        "altitude_km": 1015, "inclination_deg": 98.98,
        "num_planes": 27, "sats_per_plane": 13, "min_elevation_deg": 20.0,
    },
    {
        "id": "kuiper",
        "name": "Amazon Kuiper",
        "description": "Project Kuiper broadband — 630 km shell with 34 planes",
        "altitude_km": 630, "inclination_deg": 51.9,
        "num_planes": 34, "sats_per_plane": 36, "min_elevation_deg": 35.0,
    },
]


# ── Core calculations ─────────────────────────────────────────────────

def analyze_constellation(
    altitude_km: float = 550.0,
    inclination_deg: float = 53.0,
    num_planes: int = 72,
    sats_per_plane: int = 22,
    min_elevation_deg: float = 25.0,
    preset: str | None = None,
) -> dict:
    """Analyze constellation coverage and performance."""

    if preset:
        p = next((pr for pr in PRESETS if pr["id"] == preset), None)
        if p:
            return analyze_constellation(
                altitude_km=p["altitude_km"],
                inclination_deg=p["inclination_deg"],
                num_planes=p["num_planes"],
                sats_per_plane=p["sats_per_plane"],
                min_elevation_deg=p["min_elevation_deg"],
            )
        return {"error": f"Unknown preset: {preset}"}

    if altitude_km <= 0:
        return {"error": "Altitude must be positive"}

    total_sats = num_planes * sats_per_plane
    orbit_radius_km = EARTH_RADIUS_KM + altitude_km
    inclination_rad = math.radians(inclination_deg)
    min_elevation_rad = math.radians(min_elevation_deg)

    # ── Single satellite footprint ──
    # Earth central angle from satellite to edge of coverage
    # sin(nadir_angle) = R_earth * cos(elevation) / orbit_radius
    cos_elev = math.cos(min_elevation_rad)
    sin_nadir = EARTH_RADIUS_KM * cos_elev / orbit_radius_km
    if sin_nadir > 1:
        return {"error": "Elevation too high for this altitude — no coverage possible"}
    nadir_angle_rad = math.asin(sin_nadir)
    earth_central_angle_rad = math.pi / 2 - min_elevation_rad - nadir_angle_rad
    earth_central_angle_deg = math.degrees(earth_central_angle_rad)

    # Footprint radius on ground (great circle distance)
    footprint_radius_km = EARTH_RADIUS_KM * earth_central_angle_rad

    # Footprint area (spherical cap)
    footprint_area_km2 = 2 * math.pi * EARTH_RADIUS_KM ** 2 * (1 - math.cos(earth_central_angle_rad))

    # ── Orbital period ──
    MU_EARTH = 398600.4418  # km^3/s^2
    orbital_period_s = 2 * math.pi * math.sqrt(orbit_radius_km ** 3 / MU_EARTH)
    orbital_period_min = orbital_period_s / 60

    # ── Orbital velocity ──
    orbital_velocity_kms = math.sqrt(MU_EARTH / orbit_radius_km)

    # ── Coverage estimation ──
    # Total coverage area (with overlap) = total_sats * footprint_area
    total_raw_coverage = total_sats * footprint_area_km2

    # Coverage percentage (accounting for overlap using a simplified model)
    # For uniform distribution: coverage = 1 - (1 - f)^N where f = footprint/total_area
    f = footprint_area_km2 / EARTH_SURFACE_AREA_KM2
    coverage_fraction = 1 - (1 - f) ** total_sats
    coverage_pct = coverage_fraction * 100

    # ── Latitude coverage ──
    max_latitude_deg = inclination_deg + earth_central_angle_deg
    if max_latitude_deg > 90:
        max_latitude_deg = 90.0
    min_latitude_deg = -max_latitude_deg

    # Polar coverage gap
    has_polar_gap = max_latitude_deg < 90.0
    polar_gap_deg = 90.0 - max_latitude_deg if has_polar_gap else 0

    # ── Revisit time estimation ──
    # Time between successive coverage of same point
    if total_sats > 0 and coverage_fraction > 0:
        # Average number of satellites visible at any point
        avg_sats_visible = total_sats * f
        # Revisit time ~ orbital period / (sats per plane * coverage probability)
        if avg_sats_visible >= 1:
            revisit_time_min = 0  # continuous coverage
        else:
            revisit_time_min = orbital_period_min / (avg_sats_visible * num_planes)
    else:
        revisit_time_min = float("inf")

    # ── Inter-satellite distance ──
    in_plane_spacing_km = 2 * math.pi * orbit_radius_km / sats_per_plane
    plane_spacing_deg = 180.0 / num_planes if num_planes > 0 else 0

    # ── Overlap factor ──
    overlap_factor = total_raw_coverage / EARTH_SURFACE_AREA_KM2
    redundancy = total_raw_coverage / (coverage_fraction * EARTH_SURFACE_AREA_KM2) if coverage_fraction > 0 else 0

    # ── Recommendations ──
    recommendations = []
    if coverage_pct < 50:
        recommendations.append("Coverage is low. Consider adding more planes or satellites per plane.")
    if coverage_pct >= 50 and coverage_pct < 90:
        recommendations.append("Moderate coverage. Some regions may experience gaps, especially at extreme latitudes.")
    if coverage_pct >= 90 and coverage_pct < 99:
        recommendations.append("Good coverage. Minor gaps possible near equator between orbital planes.")
    if coverage_pct >= 99:
        recommendations.append("Excellent global coverage with high redundancy.")
    if has_polar_gap and inclination_deg < 70:
        recommendations.append(f"No coverage above {max_latitude_deg:.1f} latitude. Add polar orbit planes for full global coverage.")
    if redundancy > 5:
        recommendations.append(f"High overlap factor ({redundancy:.1f}x). Could reduce satellite count or increase min elevation.")
    if revisit_time_min == 0:
        recommendations.append("Continuous coverage — at least one satellite always visible from any covered point.")

    # ── Determine orbit type ──
    if altitude_km < 2000:
        orbit_type = "LEO"
    elif altitude_km < 35000:
        orbit_type = "MEO"
    elif 35000 <= altitude_km <= 36000:
        orbit_type = "GEO"
    else:
        orbit_type = "HEO"

    return {
        "total_satellites": total_sats,
        "orbit_type": orbit_type,

        # Orbital params
        "altitude_km": altitude_km,
        "inclination_deg": inclination_deg,
        "orbital_period_min": round(orbital_period_min, 2),
        "orbital_velocity_kms": round(orbital_velocity_kms, 2),

        # Single satellite
        "footprint_radius_km": round(footprint_radius_km, 1),
        "footprint_area_km2": round(footprint_area_km2, 0),
        "earth_central_angle_deg": round(earth_central_angle_deg, 2),
        "nadir_angle_deg": round(math.degrees(nadir_angle_rad), 2),

        # Constellation
        "coverage_pct": round(min(coverage_pct, 100), 2),
        "coverage_area_km2": round(min(coverage_fraction, 1.0) * EARTH_SURFACE_AREA_KM2, 0),
        "overlap_factor": round(overlap_factor, 2),
        "redundancy": round(redundancy, 2),
        "avg_sats_visible": round(total_sats * f, 2),

        # Spacing
        "in_plane_spacing_km": round(in_plane_spacing_km, 1),
        "plane_spacing_deg": round(plane_spacing_deg, 2),

        # Coverage quality
        "revisit_time_min": round(revisit_time_min, 1) if revisit_time_min != float("inf") else None,
        "continuous_coverage": revisit_time_min == 0,
        "max_latitude_deg": round(max_latitude_deg, 1),
        "min_latitude_deg": round(min_latitude_deg, 1),
        "has_polar_gap": has_polar_gap,
        "polar_gap_deg": round(polar_gap_deg, 1),

        # Recommendations
        "recommendations": recommendations,

        # Input echo
        "inputs": {
            "altitude_km": altitude_km,
            "inclination_deg": inclination_deg,
            "num_planes": num_planes,
            "sats_per_plane": sats_per_plane,
            "min_elevation_deg": min_elevation_deg,
        },
    }


# ── Entry points ──────────────────────────────────────────────────────

def get_presets() -> dict:
    """Return constellation presets."""
    return {"presets": PRESETS}


def get_constellation(
    altitude_km: float = 550.0,
    inclination_deg: float = 53.0,
    num_planes: int = 72,
    sats_per_plane: int = 22,
    min_elevation_deg: float = 25.0,
    preset: str | None = None,
) -> dict:
    """Analyze constellation from parameters or preset."""
    return analyze_constellation(
        altitude_km=altitude_km,
        inclination_deg=inclination_deg,
        num_planes=num_planes,
        sats_per_plane=sats_per_plane,
        min_elevation_deg=min_elevation_deg,
        preset=preset,
    )
