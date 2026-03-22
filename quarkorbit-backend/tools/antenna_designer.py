"""
Antenna Design Assistant — Calculate antenna parameters from specifications.
Pure physics calculations, no external APIs needed.

Supports: dipole, Yagi, parabolic dish, helical, patch, horn antennas.
"""

import math

# ── Constants ─────────────────────────────────────────────────────────

C = 299792458  # speed of light (m/s)

# ── Antenna type definitions ──────────────────────────────────────────

ANTENNA_TYPES = {
    "dipole": {
        "name": "Half-Wave Dipole",
        "description": "Simplest resonant antenna. Two quarter-wave elements fed at center. Omnidirectional in H-plane.",
        "typical_gain_dbi": 2.15,
        "impedance_ohms": 73,
        "polarization": "Linear",
        "typical_use": "VHF/UHF ground stations, satellite beacons, reference antenna",
        "dimension_label": "Element length (m)",
        "dimension_description": "Total tip-to-tip length of both dipole elements",
    },
    "yagi": {
        "name": "Yagi-Uda Array",
        "description": "Directional antenna with driven element, reflector, and directors. High gain for its simplicity. Most popular for satellite tracking.",
        "typical_gain_dbi": 12,
        "impedance_ohms": 50,
        "polarization": "Linear",
        "typical_use": "Satellite tracking, amateur radio, EME, weather satellite reception",
        "dimension_label": "Boom length (m)",
        "dimension_description": "Length of the boom (determines number of elements and gain)",
    },
    "parabolic": {
        "name": "Parabolic Dish",
        "description": "Highest gain antenna type. Uses parabolic reflector to focus signals. Gain increases with diameter and frequency.",
        "typical_gain_dbi": 40,
        "impedance_ohms": 50,
        "polarization": "Any (depends on feed)",
        "typical_use": "Deep space, satellite TV, radio astronomy, DSN, earth stations",
        "dimension_label": "Dish diameter (m)",
        "dimension_description": "Diameter of the parabolic reflector",
    },
    "helical": {
        "name": "Helical (Axial Mode)",
        "description": "Produces circular polarization naturally. Excellent for satellite communications where Faraday rotation affects linear polarization.",
        "typical_gain_dbi": 14,
        "impedance_ohms": 140,
        "polarization": "Circular (RHCP or LHCP)",
        "typical_use": "Satellite uplink/downlink, GPS, weather satellite reception, CubeSat ground stations",
        "dimension_label": "Helix length (m)",
        "dimension_description": "Total axial length of the helix (determines number of turns and gain)",
    },
    "patch": {
        "name": "Microstrip Patch",
        "description": "Low-profile planar antenna. Can be printed on PCB. Commonly used on satellites and phased arrays.",
        "typical_gain_dbi": 7,
        "impedance_ohms": 50,
        "polarization": "Linear or Circular (with dual feed)",
        "typical_use": "CubeSats, GPS receivers, phased arrays, spacecraft",
        "dimension_label": "Patch side length (m)",
        "dimension_description": "Side length of square patch (approximately half wavelength)",
    },
    "horn": {
        "name": "Horn Antenna",
        "description": "Flared waveguide opening. Very predictable pattern. Often used as feed for parabolic dish or as calibration standard.",
        "typical_gain_dbi": 20,
        "impedance_ohms": 50,
        "polarization": "Linear",
        "typical_use": "Dish feeds, calibration, microwave links, radar, EMC testing",
        "dimension_label": "Aperture diameter (m)",
        "dimension_description": "Diameter of the horn aperture opening",
    },
}


# ── Core calculations ─────────────────────────────────────────────────

def calculate_antenna(
    antenna_type: str,
    frequency_mhz: float,
    dimension_m: float,
) -> dict:
    """Calculate antenna parameters given type, frequency, and key dimension."""

    if antenna_type not in ANTENNA_TYPES:
        return {
            "error": f"Unknown antenna type: {antenna_type}",
            "available_types": list(ANTENNA_TYPES.keys()),
        }

    if frequency_mhz <= 0:
        return {"error": "Frequency must be positive"}
    if dimension_m <= 0:
        return {"error": "Dimension must be positive"}

    freq_hz = frequency_mhz * 1e6
    wavelength = C / freq_hz
    info = ANTENNA_TYPES[antenna_type]

    # Type-specific calculations
    if antenna_type == "dipole":
        result = _calc_dipole(frequency_mhz, dimension_m, wavelength)
    elif antenna_type == "yagi":
        result = _calc_yagi(frequency_mhz, dimension_m, wavelength)
    elif antenna_type == "parabolic":
        result = _calc_parabolic(frequency_mhz, dimension_m, wavelength)
    elif antenna_type == "helical":
        result = _calc_helical(frequency_mhz, dimension_m, wavelength)
    elif antenna_type == "patch":
        result = _calc_patch(frequency_mhz, dimension_m, wavelength)
    elif antenna_type == "horn":
        result = _calc_horn(frequency_mhz, dimension_m, wavelength)
    else:
        result = {}

    # Common fields
    result.update({
        "antenna_type": antenna_type,
        "antenna_info": info,
        "frequency_mhz": frequency_mhz,
        "wavelength_m": round(wavelength, 4),
        "dimension_m": dimension_m,
    })

    # Effective area from gain
    gain_linear = 10 ** (result.get("gain_dbi", 0) / 10)
    effective_area = gain_linear * wavelength ** 2 / (4 * math.pi)
    result["effective_area_m2"] = round(effective_area, 4)

    # Near field distance (Fraunhofer distance)
    D = dimension_m
    near_field = 2 * D ** 2 / wavelength
    result["near_field_distance_m"] = round(near_field, 2)

    # Available antenna types for UI
    result["available_types"] = {k: {"name": v["name"], "description": v["description"]} for k, v in ANTENNA_TYPES.items()}

    return result


def _calc_dipole(freq_mhz: float, length_m: float, wavelength: float) -> dict:
    """Half-wave dipole calculations."""
    # Optimal length is lambda/2
    optimal_length = wavelength / 2
    length_ratio = length_m / optimal_length

    # Gain is approximately 2.15 dBi for half-wave, drops for other lengths
    if 0.9 <= length_ratio <= 1.1:
        gain = 2.15
    else:
        # Approximate gain degradation
        gain = 2.15 - 3 * abs(1 - length_ratio) ** 2

    # Beamwidth for half-wave dipole: ~78 degrees in E-plane
    beamwidth = 78 / max(length_ratio, 0.5)

    # Impedance varies with length
    if 0.95 <= length_ratio <= 1.05:
        impedance = 73
    else:
        impedance = 73 * length_ratio ** 2

    return {
        "gain_dbi": round(gain, 2),
        "beamwidth_deg": round(beamwidth, 1),
        "impedance_ohms": round(impedance, 1),
        "optimal_length_m": round(optimal_length, 4),
        "length_ratio": round(length_ratio, 3),
        "resonant": 0.9 <= length_ratio <= 1.1,
        "bandwidth_pct": round(10 * length_ratio, 1),
        "recommendation": "Good match" if 0.9 <= length_ratio <= 1.1 else f"Adjust length to {optimal_length:.3f}m for resonance",
    }


def _calc_yagi(freq_mhz: float, boom_length_m: float, wavelength: float) -> dict:
    """Yagi-Uda array calculations."""
    boom_wavelengths = boom_length_m / wavelength

    # Number of elements (empirical: ~2.5 elements per wavelength of boom)
    num_elements = max(3, round(2 + 2.5 * boom_wavelengths))

    # Gain approximation (empirical formula)
    # G ≈ 10 * log10(N * D_spacing * 4.3) where N = elements
    gain = 2.15 + 3.2 * math.log10(max(num_elements - 1, 1)) + 2.5 * math.log10(max(boom_wavelengths, 0.3))
    gain = min(gain, 20)  # practical limit

    # Beamwidth approximation
    beamwidth_e = 52 / (10 ** (gain / 20))
    beamwidth_h = beamwidth_e * 1.2

    # Front-to-back ratio
    fb_ratio = gain + 8  # rough approximation

    # Element dimensions
    driven_element = wavelength * 0.473
    reflector = wavelength * 0.495
    director = wavelength * 0.440

    return {
        "gain_dbi": round(gain, 2),
        "beamwidth_deg": round(beamwidth_e, 1),
        "beamwidth_h_deg": round(beamwidth_h, 1),
        "impedance_ohms": 50,
        "num_elements": num_elements,
        "boom_wavelengths": round(boom_wavelengths, 2),
        "front_to_back_db": round(fb_ratio, 1),
        "driven_element_m": round(driven_element, 4),
        "reflector_length_m": round(reflector, 4),
        "director_length_m": round(director, 4),
        "element_spacing_m": round(boom_length_m / max(num_elements - 1, 1), 4),
        "bandwidth_pct": round(5 + 2 * boom_wavelengths, 1),
    }


def _calc_parabolic(freq_mhz: float, diameter_m: float, wavelength: float) -> dict:
    """Parabolic dish calculations."""
    # Aperture efficiency (typical: 0.55-0.7)
    efficiency = 0.6

    # Gain = efficiency * (pi * D / lambda)^2
    gain_linear = efficiency * (math.pi * diameter_m / wavelength) ** 2
    gain_dbi = 10 * math.log10(gain_linear)

    # Half-power beamwidth (HPBW) ≈ 70 * lambda / D degrees
    beamwidth = 70 * wavelength / diameter_m

    # Focal length (typical f/D = 0.4)
    focal_length = 0.4 * diameter_m

    # Physical area
    physical_area = math.pi * (diameter_m / 2) ** 2

    return {
        "gain_dbi": round(gain_dbi, 2),
        "beamwidth_deg": round(beamwidth, 3),
        "impedance_ohms": 50,
        "aperture_efficiency": efficiency,
        "physical_area_m2": round(physical_area, 2),
        "focal_length_m": round(focal_length, 2),
        "f_over_d": 0.4,
        "diameter_wavelengths": round(diameter_m / wavelength, 1),
        "min_surface_accuracy_mm": round(wavelength * 1000 / 20, 2),  # lambda/20 rule
        "bandwidth_pct": 30,  # broadband
    }


def _calc_helical(freq_mhz: float, helix_length_m: float, wavelength: float) -> dict:
    """Axial-mode helical antenna calculations."""
    # Circumference should be ~1 wavelength for axial mode
    circumference = wavelength  # optimal
    diameter = circumference / math.pi
    pitch_angle = 12.5  # degrees, typical for axial mode
    pitch = wavelength * 0.25  # turn spacing

    # Number of turns
    num_turns = max(3, round(helix_length_m / pitch))

    # Gain ≈ 10.8 + 10*log10(C/lambda)^2 * N * S/lambda
    # Simplified: G ≈ 11.8 + 10*log10(N)
    gain = 11.8 + 10 * math.log10(max(num_turns, 1)) * 0.8
    gain = min(gain, 22)

    # Beamwidth
    beamwidth = 52 / (circumference / wavelength * math.sqrt(num_turns * pitch / wavelength))
    beamwidth = max(beamwidth, 10)

    # Axial ratio (circularity) — better with more turns
    axial_ratio = 1 + 1 / (2 * num_turns)

    return {
        "gain_dbi": round(gain, 2),
        "beamwidth_deg": round(beamwidth, 1),
        "impedance_ohms": round(140 * circumference / wavelength, 0),
        "num_turns": num_turns,
        "helix_diameter_m": round(diameter, 4),
        "circumference_m": round(circumference, 4),
        "turn_spacing_m": round(pitch, 4),
        "pitch_angle_deg": pitch_angle,
        "axial_ratio": round(axial_ratio, 3),
        "polarization": "RHCP" if True else "LHCP",  # depends on winding direction
        "ground_plane_diameter_m": round(diameter * 1.5, 4),
        "bandwidth_pct": round(70, 1),  # helicals are broadband
    }


def _calc_patch(freq_mhz: float, side_length_m: float, wavelength: float) -> dict:
    """Microstrip patch antenna calculations."""
    # Optimal patch side ≈ lambda/2 (accounting for substrate)
    # Assuming typical FR4 substrate (er = 4.4)
    er = 4.4  # relative permittivity
    effective_wavelength = wavelength / math.sqrt(er)
    optimal_side = effective_wavelength / 2

    # Gain
    side_ratio = side_length_m / optimal_side
    if 0.8 <= side_ratio <= 1.2:
        gain = 7.0
    else:
        gain = 7.0 - 5 * abs(1 - side_ratio)

    # Beamwidth — patch antennas have wide beamwidth
    beamwidth = 90 / max(side_ratio, 0.5)

    # Bandwidth (patch antennas are narrowband)
    bandwidth_pct = 2 * (side_length_m / wavelength) * 100  # very rough
    bandwidth_pct = min(bandwidth_pct, 10)

    return {
        "gain_dbi": round(gain, 2),
        "beamwidth_deg": round(beamwidth, 1),
        "impedance_ohms": 50,
        "optimal_side_m": round(optimal_side, 4),
        "side_ratio": round(side_ratio, 3),
        "resonant": 0.8 <= side_ratio <= 1.2,
        "substrate_er": er,
        "substrate_name": "FR4",
        "bandwidth_pct": round(bandwidth_pct, 1),
        "thickness_recommendation_mm": round(wavelength * 1000 * 0.02, 2),
        "recommendation": "Good dimensions" if 0.8 <= side_ratio <= 1.2 else f"Adjust to {optimal_side:.4f}m for resonance at {freq_mhz} MHz on FR4",
    }


def _calc_horn(freq_mhz: float, aperture_m: float, wavelength: float) -> dict:
    """Horn antenna calculations."""
    # Gain for a circular horn: G = efficiency * (pi*D/lambda)^2
    efficiency = 0.52  # typical for pyramidal horn
    gain_linear = efficiency * (math.pi * aperture_m / wavelength) ** 2
    gain_dbi = 10 * math.log10(max(gain_linear, 1))

    # Beamwidth
    beamwidth_e = 56 * wavelength / aperture_m
    beamwidth_h = 67 * wavelength / aperture_m

    # Horn length (for optimal gain)
    horn_length = aperture_m ** 2 / (3 * wavelength)

    # Waveguide dimensions (for rectangular waveguide feed)
    wg_a = wavelength * 0.72  # broad wall
    wg_b = wavelength * 0.34  # narrow wall

    return {
        "gain_dbi": round(gain_dbi, 2),
        "beamwidth_deg": round(beamwidth_e, 1),
        "beamwidth_h_deg": round(beamwidth_h, 1),
        "impedance_ohms": 50,
        "aperture_efficiency": efficiency,
        "optimal_horn_length_m": round(horn_length, 3),
        "waveguide_a_m": round(wg_a, 4),
        "waveguide_b_m": round(wg_b, 4),
        "aperture_wavelengths": round(aperture_m / wavelength, 1),
        "bandwidth_pct": 40,  # horns are broadband
    }


# ── AI Recommendation ─────────────────────────────────────────────────

def recommend_antenna(frequency_mhz: float, gain_required_dbi: float = None, mission: str = "") -> dict:
    """Recommend antenna type based on requirements."""
    wavelength = C / (frequency_mhz * 1e6)

    recommendations = []

    for atype, info in ANTENNA_TYPES.items():
        score = 50  # base score
        notes = []

        # Frequency suitability
        if atype == "dipole":
            if frequency_mhz < 1000:
                score += 20
                notes.append("Good for VHF/UHF frequencies")
            else:
                score -= 10
        elif atype == "yagi":
            if 100 < frequency_mhz < 3000:
                score += 25
                notes.append("Excellent for VHF/UHF/L-band tracking")
        elif atype == "parabolic":
            if frequency_mhz > 1000:
                score += 30
                notes.append("Best choice for microwave and above")
            else:
                score -= 20
                notes.append("Dish would be impractically large at this frequency")
        elif atype == "helical":
            if 100 < frequency_mhz < 5000:
                score += 20
                notes.append("Natural circular polarization — good for satellite")
        elif atype == "patch":
            if frequency_mhz > 500:
                score += 15
                notes.append("Compact and low-profile")
        elif atype == "horn":
            if frequency_mhz > 2000:
                score += 15
                notes.append("Excellent as dish feed or standalone")

        # Gain suitability
        if gain_required_dbi:
            typical = info["typical_gain_dbi"]
            if typical >= gain_required_dbi:
                score += 15
            elif typical >= gain_required_dbi - 5:
                score += 5
                notes.append("May need larger dimensions for required gain")
            else:
                score -= 10
                notes.append("Likely insufficient gain for requirements")

        # Mission keywords
        if mission:
            ml = mission.lower()
            if atype == "parabolic" and any(w in ml for w in ["deep space", "dsn", "moon", "mars", "jupiter"]):
                score += 20
            if atype == "yagi" and any(w in ml for w in ["leo", "satellite tracking", "amateur", "weather"]):
                score += 20
            if atype == "helical" and any(w in ml for w in ["cubesat", "circular", "satellite"]):
                score += 15
            if atype == "patch" and any(w in ml for w in ["cubesat", "spacecraft", "phased array"]):
                score += 15

        # Estimate required dimension
        if atype == "parabolic":
            if gain_required_dbi:
                g_lin = 10 ** (gain_required_dbi / 10)
                req_d = wavelength * math.sqrt(g_lin / (0.6 * math.pi ** 2))
                notes.append(f"Required dish diameter: {req_d:.2f} m")
        elif atype == "dipole":
            notes.append(f"Element length: {wavelength / 2:.3f} m")
        elif atype == "yagi":
            notes.append(f"Driven element: {wavelength * 0.473:.3f} m")

        recommendations.append({
            "type": atype,
            "name": info["name"],
            "score": score,
            "notes": notes,
        })

    recommendations.sort(key=lambda x: x["score"], reverse=True)

    return {
        "recommendations": recommendations,
        "frequency_mhz": frequency_mhz,
        "wavelength_m": round(wavelength, 4),
        "gain_required_dbi": gain_required_dbi,
        "mission": mission,
    }
