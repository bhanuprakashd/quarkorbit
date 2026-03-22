"""
Doppler Shift Calculator — Calculate Doppler shift for spacecraft communications.
Pure physics calculations, no external APIs needed.

Supports: direct velocity input, orbital altitude derivation, LEO pass Doppler curves,
and presets for common spacecraft.
"""

import math

# ── Constants ─────────────────────────────────────────────────────────

C = 299792458  # speed of light (m/s)
G = 6.67430e-11  # gravitational constant (m^3 kg^-1 s^-2)
M_EARTH = 5.972e24  # Earth mass (kg)
R_EARTH = 6371  # Earth radius (km)

# ── Presets ───────────────────────────────────────────────────────────

PRESETS = [
    {
        "id": "iss",
        "name": "ISS",
        "description": "International Space Station at ~420 km altitude",
        "altitude_km": 420,
        "default_freq_mhz": 145.800,
    },
    {
        "id": "leo_400",
        "name": "LEO 400 km",
        "description": "Low Earth Orbit satellite at 400 km",
        "altitude_km": 400,
        "default_freq_mhz": 437.0,
    },
    {
        "id": "leo_800",
        "name": "LEO 800 km",
        "description": "Low Earth Orbit satellite at 800 km (sun-synchronous)",
        "altitude_km": 800,
        "default_freq_mhz": 437.0,
    },
    {
        "id": "geo",
        "name": "GEO",
        "description": "Geostationary orbit at 35,786 km",
        "altitude_km": 35786,
        "default_freq_mhz": 12000.0,
    },
    {
        "id": "lunar",
        "name": "Lunar",
        "description": "Lunar orbit / transit (~384,400 km)",
        "altitude_km": 384400,
        "default_freq_mhz": 2200.0,
    },
    {
        "id": "mars",
        "name": "Mars",
        "description": "Mars flyby / orbit approach velocity",
        "velocity_km_s": 5.0,
        "default_freq_mhz": 8400.0,
    },
]


# ── Core calculations ─────────────────────────────────────────────────

def orbital_velocity(altitude_km: float) -> float:
    """Calculate circular orbital velocity in km/s from altitude."""
    r = (R_EARTH + altitude_km) * 1000  # meters
    v = math.sqrt(G * M_EARTH / r)  # m/s
    return v / 1000  # km/s


def orbital_period(altitude_km: float) -> float:
    """Calculate orbital period in minutes."""
    r = (R_EARTH + altitude_km) * 1000  # meters
    T = 2 * math.pi * math.sqrt(r ** 3 / (G * M_EARTH))  # seconds
    return T / 60  # minutes


def doppler_shift(frequency_hz: float, velocity_m_s: float) -> dict:
    """
    Calculate relativistic Doppler shift.
    Positive velocity = approaching (blueshift), negative = receding (redshift).
    """
    beta = velocity_m_s / C
    if abs(beta) >= 1:
        return {"error": "Velocity must be less than speed of light"}

    # Relativistic Doppler formula
    factor = math.sqrt((1 + beta) / (1 - beta))
    shifted_freq = frequency_hz * factor
    shift_hz = shifted_freq - frequency_hz
    fractional_shift = shift_hz / frequency_hz

    return {
        "original_frequency_hz": frequency_hz,
        "shifted_frequency_hz": shifted_freq,
        "doppler_shift_hz": shift_hz,
        "fractional_shift": fractional_shift,
        "velocity_m_s": velocity_m_s,
        "direction": "approaching" if velocity_m_s > 0 else "receding" if velocity_m_s < 0 else "stationary",
    }


def leo_pass_doppler_curve(frequency_mhz: float, altitude_km: float, num_points: int = 60) -> list:
    """
    Calculate Doppler shift curve over a LEO satellite pass.
    Models a pass from horizon to horizon through zenith.
    Returns list of {elevation_deg, doppler_hz, time_s} points.
    """
    v_orbital = orbital_velocity(altitude_km) * 1000  # m/s
    freq_hz = frequency_mhz * 1e6
    h = altitude_km  # km

    points = []
    # Sweep elevation from -5 to 90 to -5 degrees (horizon to zenith to horizon)
    elevations = []
    for i in range(num_points):
        # Map i to elevation: 0 -> -5, num_points/2 -> 90, num_points -> -5
        t = i / (num_points - 1)
        if t <= 0.5:
            el = -5 + (90 - (-5)) * (t / 0.5)
        else:
            el = 90 - (90 - (-5)) * ((t - 0.5) / 0.5)
        elevations.append(el)

    # Calculate slant range and radial velocity at each elevation
    for i, el_deg in enumerate(elevations):
        el_rad = math.radians(el_deg)

        # Slant range from ground to satellite
        # Using spherical Earth geometry
        sin_el = math.sin(el_rad)
        slant_range_km = -R_EARTH * sin_el + math.sqrt(
            (R_EARTH * sin_el) ** 2 + 2 * R_EARTH * h + h ** 2
        )

        # Radial velocity component (max at horizon, zero at zenith)
        # At elevation angle el, the radial velocity fraction is approximately cos(el) adjusted for geometry
        # More accurate: radial velocity = v_orbital * cos(angle between velocity vector and LOS)
        # For a pass through zenith, this simplifies to:
        cos_factor = math.cos(el_rad)
        # Sign: positive when approaching (before zenith), negative when receding
        t = i / (num_points - 1)
        sign = 1.0 if t < 0.5 else -1.0 if t > 0.5 else 0.0

        v_radial = v_orbital * cos_factor * sign

        ds = doppler_shift(freq_hz, v_radial)

        # Approximate time (assuming ~10 min pass for LEO)
        pass_duration_s = 600 * (altitude_km / 400) ** 0.3  # rough scaling
        time_s = t * pass_duration_s

        points.append({
            "elevation_deg": round(el_deg, 1),
            "doppler_hz": round(ds["doppler_shift_hz"], 1),
            "shifted_frequency_hz": round(ds["shifted_frequency_hz"], 1),
            "slant_range_km": round(slant_range_km, 1),
            "radial_velocity_m_s": round(v_radial, 1),
            "time_s": round(time_s, 1),
        })

    return points


# ── Entry point ───────────────────────────────────────────────────────

def calculate_doppler(
    frequency_mhz: float,
    velocity_km_s: float | None = None,
    altitude_km: float | None = None,
) -> dict:
    """
    Calculate Doppler shift for spacecraft communications.

    Args:
        frequency_mhz: Carrier frequency in MHz
        velocity_km_s: Relative velocity in km/s (positive = approaching)
        altitude_km: Orbital altitude in km (derives circular orbital velocity)
    """
    if frequency_mhz <= 0:
        return {"error": "Frequency must be positive"}

    freq_hz = frequency_mhz * 1e6

    # Determine velocity
    if velocity_km_s is not None:
        v_km_s = velocity_km_s
        v_m_s = velocity_km_s * 1000
        source = "direct_input"
        orbit_info = None
    elif altitude_km is not None:
        if altitude_km <= 0:
            return {"error": "Altitude must be positive"}
        v_km_s = orbital_velocity(altitude_km)
        v_m_s = v_km_s * 1000
        source = "orbital_altitude"
        period = orbital_period(altitude_km)
        orbit_info = {
            "altitude_km": altitude_km,
            "orbital_velocity_km_s": round(v_km_s, 3),
            "orbital_period_min": round(period, 2),
            "orbit_type": _classify_orbit(altitude_km),
        }
    else:
        return {"error": "Provide either velocity_km_s or altitude_km"}

    # Max Doppler (when satellite at horizon, full radial velocity)
    max_shift = doppler_shift(freq_hz, v_m_s)
    if "error" in max_shift:
        return max_shift

    # Min Doppler (at zenith, zero radial velocity)
    min_shift = doppler_shift(freq_hz, 0)

    # Doppler rate (Hz/s) — approximate for LEO
    doppler_rate = None
    if altitude_km and altitude_km < 2000:
        # Approximate max Doppler rate at closest approach
        slant_min = altitude_km  # km at zenith
        doppler_rate = round(v_m_s ** 2 / (slant_min * 1000 * freq_hz / freq_hz) * freq_hz / C, 1)
        # Simplified: d(fd)/dt ≈ v^2 / (c * h) * f
        doppler_rate = round((v_m_s ** 2 * freq_hz) / (C * altitude_km * 1000), 1)

    # Generate pass curve for LEO
    pass_curve = None
    if altitude_km and altitude_km < 2000:
        pass_curve = leo_pass_doppler_curve(frequency_mhz, altitude_km)

    result = {
        "frequency_mhz": frequency_mhz,
        "velocity_km_s": round(v_km_s, 3),
        "velocity_source": source,

        # Max Doppler (at horizon, approaching)
        "max_doppler_shift_hz": round(max_shift["doppler_shift_hz"], 2),
        "max_shifted_frequency_hz": round(max_shift["shifted_frequency_hz"], 2),
        "max_shifted_frequency_mhz": round(max_shift["shifted_frequency_hz"] / 1e6, 6),
        "fractional_shift": float(f"{max_shift['fractional_shift']:.2e}"),

        # Doppler range (total swing from approach to recede)
        "total_doppler_swing_hz": round(abs(max_shift["doppler_shift_hz"]) * 2, 2),
        "total_doppler_swing_khz": round(abs(max_shift["doppler_shift_hz"]) * 2 / 1000, 3),
    }

    if doppler_rate is not None:
        result["max_doppler_rate_hz_s"] = doppler_rate

    if orbit_info:
        result["orbit"] = orbit_info

    if pass_curve:
        result["pass_curve"] = pass_curve

    # Add presets info
    result["presets"] = PRESETS

    return result


def _classify_orbit(altitude_km: float) -> str:
    if altitude_km < 200:
        return "Very Low Earth Orbit (VLEO)"
    elif altitude_km < 2000:
        return "Low Earth Orbit (LEO)"
    elif altitude_km < 35000:
        return "Medium Earth Orbit (MEO)"
    elif altitude_km < 36000:
        return "Geostationary Orbit (GEO)"
    elif altitude_km < 400000:
        return "High Earth Orbit (HEO)"
    else:
        return "Cislunar / Deep Space"
