"""
AI Mission Architect — Design space missions from natural language prompts.
Uses OpenRouter AI for parsing + pure-math orbital mechanics, power budgets,
and communication link calculations.
All functions return dicts (never raise) so the LLM can report errors gracefully.
"""

import asyncio
import json
import math
import os
from typing import Optional

import httpx

# ── Constants ────────────────────────────────────────────────────────

AU_M = 1.496e11            # metres per AU
C = 299_792_458            # speed of light m/s
MU_SUN = 1.32712440018e20  # m³/s²
G0 = 9.80665               # m/s²
SECONDS_PER_DAY = 86400.0
DAYS_PER_YEAR = 365.25
SOLAR_CONSTANT_W_M2 = 1361.0  # at 1 AU

# ── Destination Catalog ──────────────────────────────────────────────

DESTINATIONS = {
    "mercury":        {"name": "Mercury",        "distance_au": 0.387, "delta_v_km_s": 7.5,   "type": "planet"},
    "venus":          {"name": "Venus",          "distance_au": 0.723, "delta_v_km_s": 3.5,   "type": "planet"},
    "mars":           {"name": "Mars",           "distance_au": 1.524, "delta_v_km_s": 3.6,   "type": "planet"},
    "ceres":          {"name": "Ceres",          "distance_au": 2.77,  "delta_v_km_s": 4.9,   "type": "dwarf_planet"},
    "jupiter":        {"name": "Jupiter",        "distance_au": 5.203, "delta_v_km_s": 6.3,   "type": "planet"},
    "europa":         {"name": "Europa",         "distance_au": 5.203, "delta_v_km_s": 7.4,   "type": "moon"},
    "titan":          {"name": "Titan",          "distance_au": 9.537, "delta_v_km_s": 8.0,   "type": "moon"},
    "saturn":         {"name": "Saturn",         "distance_au": 9.537, "delta_v_km_s": 7.3,   "type": "planet"},
    "enceladus":      {"name": "Enceladus",      "distance_au": 9.537, "delta_v_km_s": 8.2,   "type": "moon"},
    "uranus":         {"name": "Uranus",         "distance_au": 19.19, "delta_v_km_s": 11.3,  "type": "planet"},
    "neptune":        {"name": "Neptune",        "distance_au": 30.07, "delta_v_km_s": 12.1,  "type": "planet"},
    "pluto":          {"name": "Pluto",          "distance_au": 39.48, "delta_v_km_s": 12.5,  "type": "dwarf_planet"},
    "alpha_centauri": {"name": "Alpha Centauri", "distance_au": 276363, "delta_v_km_s": 30000, "type": "star"},
}

# ── Propulsion Presets ───────────────────────────────────────────────

PROPULSION = {
    "chemical":        {"name": "Chemical (Bipropellant)", "isp_s": 320,     "thrust_n": 500_000},
    "nuclear_thermal": {"name": "Nuclear Thermal",         "isp_s": 900,     "thrust_n": 334_000},
    "ion":             {"name": "Ion (NEXT-C)",            "isp_s": 4200,    "thrust_n": 0.24},
    "hall_effect":     {"name": "Hall-Effect Thruster",    "isp_s": 1800,    "thrust_n": 1.5},
    "vasimr":          {"name": "VASIMR",                  "isp_s": 5000,    "thrust_n": 6.0},
}

# ── OpenRouter AI Integration ───────────────────────────────────────

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

PARSE_SYSTEM_PROMPT = """You are a space mission parameter extractor.
Given a natural language mission description, extract these fields as JSON:
{
  "destination": "<planet/moon/body name, lowercase>",
  "mass_kg": <payload mass as number, default 1000>,
  "launch_year": <4-digit year or null>,
  "mission_type": "<flyby|orbiter|lander|sample_return|crewed>",
  "propulsion_preference": "<chemical|nuclear_thermal|ion|hall_effect|vasimr|auto>",
  "special_requirements": "<any extra notes or null>"
}
Return ONLY valid JSON, no markdown fences."""


async def _parse_prompt(prompt: str) -> dict:
    """Use OpenRouter AI to parse a natural language mission prompt."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    model = os.environ.get("OPENROUTER_MODEL", "google/gemini-2.0-flash-001")

    if not api_key:
        # Fallback: simple keyword parsing
        return _fallback_parse(prompt)

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                OPENROUTER_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": PARSE_SYSTEM_PROMPT},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.1,
                    "max_tokens": 500,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            # Strip markdown fences if present
            content = content.strip()
            if content.startswith("```"):
                content = content.split("\n", 1)[1]
                content = content.rsplit("```", 1)[0]
            return json.loads(content)
    except Exception:
        return _fallback_parse(prompt)


def _fallback_parse(prompt: str) -> dict:
    """Simple keyword-based parsing when AI is unavailable."""
    prompt_lower = prompt.lower()

    # Detect destination
    destination = "mars"  # default
    for key in DESTINATIONS:
        if key.replace("_", " ") in prompt_lower:
            destination = key
            break

    # Detect mass
    mass_kg = 1000.0
    import re
    mass_match = re.search(r'(\d+)\s*(?:kg|kilogram)', prompt_lower)
    if mass_match:
        mass_kg = float(mass_match.group(1))
    mass_match_ton = re.search(r'(\d+)\s*(?:ton|tonne)', prompt_lower)
    if mass_match_ton:
        mass_kg = float(mass_match_ton.group(1)) * 1000

    # Detect year
    launch_year = None
    year_match = re.search(r'20[2-9]\d', prompt_lower)
    if year_match:
        launch_year = int(year_match.group())

    # Detect mission type
    mission_type = "orbiter"
    for mt in ["flyby", "lander", "sample_return", "crewed", "orbiter"]:
        if mt.replace("_", " ") in prompt_lower or mt in prompt_lower:
            mission_type = mt
            break
    if "land" in prompt_lower:
        mission_type = "lander"
    if "crew" in prompt_lower or "human" in prompt_lower or "astronaut" in prompt_lower:
        mission_type = "crewed"

    # Detect propulsion
    propulsion = "auto"
    for pk in PROPULSION:
        if pk.replace("_", " ") in prompt_lower:
            propulsion = pk
            break

    return {
        "destination": destination,
        "mass_kg": mass_kg,
        "launch_year": launch_year,
        "mission_type": mission_type,
        "propulsion_preference": propulsion,
        "special_requirements": None,
    }


# ── Orbital Mechanics ───────────────────────────────────────────────

def _hohmann_transfer(r1_au: float, r2_au: float) -> dict:
    """Hohmann transfer parameters between circular orbits."""
    r1 = r1_au * AU_M
    r2 = r2_au * AU_M
    a_t = (r1 + r2) / 2.0

    v1_circ = math.sqrt(MU_SUN / r1)
    v1_trans = math.sqrt(MU_SUN * (2.0 / r1 - 1.0 / a_t))
    v2_circ = math.sqrt(MU_SUN / r2)
    v2_trans = math.sqrt(MU_SUN * (2.0 / r2 - 1.0 / a_t))

    dv1 = abs(v1_trans - v1_circ)
    dv2 = abs(v2_circ - v2_trans)
    tof = math.pi * math.sqrt(a_t ** 3 / MU_SUN)

    return {
        "departure_dv_km_s": round(dv1 / 1000, 3),
        "arrival_dv_km_s": round(dv2 / 1000, 3),
        "total_dv_km_s": round((dv1 + dv2) / 1000, 3),
        "transfer_time_days": round(tof / SECONDS_PER_DAY, 1),
        "transfer_time_years": round(tof / (SECONDS_PER_DAY * DAYS_PER_YEAR), 2),
    }


def _select_propulsion(delta_v_km_s: float, mission_type: str,
                        preference: str) -> dict:
    """Select best propulsion system based on requirements."""
    if preference != "auto" and preference in PROPULSION:
        p = PROPULSION[preference]
        return {**p, "key": preference, "selection_reason": "User preference"}

    # Auto-select
    if mission_type == "crewed":
        # Need high thrust for crewed missions
        if delta_v_km_s > 10:
            key = "nuclear_thermal"
        else:
            key = "chemical"
        reason = "High thrust required for crewed mission timeline"
    elif delta_v_km_s > 15:
        key = "vasimr"
        reason = "Very high Δv — need maximum Isp"
    elif delta_v_km_s > 8:
        key = "ion"
        reason = "High Δv with long coast — ion propulsion optimal"
    elif delta_v_km_s > 5:
        key = "nuclear_thermal"
        reason = "Moderate-high Δv — nuclear thermal balances thrust and efficiency"
    else:
        key = "chemical"
        reason = "Standard Δv — chemical propulsion sufficient"

    return {**PROPULSION[key], "key": key, "selection_reason": reason}


# ── Power Budget ────────────────────────────────────────────────────

def _power_budget(distance_au: float, mass_kg: float, mission_type: str) -> dict:
    """Calculate power system requirements."""
    # Solar flux at distance
    solar_flux = SOLAR_CONSTANT_W_M2 / (distance_au ** 2)

    # Power needs estimate
    base_power_w = 200  # housekeeping
    if mission_type == "crewed":
        base_power_w = 40_000
    elif mission_type == "lander":
        base_power_w = 500
    elif mission_type == "orbiter":
        base_power_w = 300

    # Communication power scales with distance²
    comm_power_w = max(20, 5 * distance_au ** 0.8)
    science_power_w = mass_kg * 0.05  # rough: 50 mW per kg
    total_power_w = base_power_w + comm_power_w + science_power_w

    # Solar panel sizing (η ≈ 30%)
    solar_efficiency = 0.30
    solar_area_m2 = total_power_w / (solar_flux * solar_efficiency) if solar_flux > 1 else None

    # RTG alternative (MMRTG: ~110 W per unit, 45 kg each)
    rtg_units = math.ceil(total_power_w / 110)
    rtg_mass_kg = rtg_units * 45

    # Recommendation
    if distance_au > 3.0:
        power_source = "RTG"
        reason = f"Solar flux too low at {distance_au:.1f} AU ({solar_flux:.1f} W/m²)"
    elif distance_au < 0.5:
        power_source = "Solar"
        reason = "High solar flux near Sun (thermal management required)"
    else:
        if solar_area_m2 and solar_area_m2 < 50:
            power_source = "Solar"
            reason = f"Reasonable panel size ({solar_area_m2:.1f} m²) at {distance_au:.1f} AU"
        else:
            power_source = "RTG"
            reason = f"Solar panels would be too large ({solar_area_m2:.0f} m²)" if solar_area_m2 else "Insufficient solar flux"

    return {
        "total_power_w": round(total_power_w, 1),
        "breakdown": {
            "housekeeping_w": base_power_w,
            "communication_w": round(comm_power_w, 1),
            "science_instruments_w": round(science_power_w, 1),
        },
        "solar_option": {
            "solar_flux_w_m2": round(solar_flux, 2),
            "panel_area_m2": round(solar_area_m2, 1) if solar_area_m2 else None,
            "panel_mass_kg": round(solar_area_m2 * 3.0, 1) if solar_area_m2 and solar_area_m2 < 500 else None,
        },
        "rtg_option": {
            "units_needed": rtg_units,
            "total_mass_kg": rtg_mass_kg,
            "model": "MMRTG (110 W/unit)",
        },
        "recommended_source": power_source,
        "recommendation_reason": reason,
    }


# ── Communication Link ──────────────────────────────────────────────

def _communication_link(distance_au: float, power_w: float) -> dict:
    """Calculate communication parameters."""
    distance_m = distance_au * AU_M

    # One-way light time
    light_time_s = distance_m / C
    light_time_min = light_time_s / 60.0

    # Round-trip delay
    rtt_min = 2 * light_time_min

    # DSN link budget (simplified)
    # Assume 35m DSN antenna, X-band (8.4 GHz)
    freq_hz = 8.4e9
    wavelength = C / freq_hz

    # Spacecraft HGA diameter estimate (scales with distance)
    if distance_au < 2:
        dish_m = 1.5
    elif distance_au < 10:
        dish_m = 2.5
    else:
        dish_m = 3.7  # Voyager-class

    # Free space path loss
    fspl_db = 20 * math.log10(4 * math.pi * distance_m / wavelength) if distance_m > 0 else 0

    # Transmit power
    tx_power_w = min(power_w * 0.3, 100)  # 30% of power budget, max 100W

    # Simplified data rate (Shannon capacity approximation)
    # Using typical DSN performance curves
    if distance_au <= 1:
        data_rate_bps = 2_000_000  # 2 Mbps near Earth
    elif distance_au <= 2:
        data_rate_bps = 500_000
    elif distance_au <= 5:
        data_rate_bps = 50_000
    elif distance_au <= 10:
        data_rate_bps = 10_000
    elif distance_au <= 30:
        data_rate_bps = 1_000
    else:
        data_rate_bps = max(10, int(160 / (distance_au ** 2) * 1000))

    # Format
    if data_rate_bps >= 1_000_000:
        rate_str = f"{data_rate_bps / 1_000_000:.1f} Mbps"
    elif data_rate_bps >= 1_000:
        rate_str = f"{data_rate_bps / 1_000:.1f} kbps"
    else:
        rate_str = f"{data_rate_bps} bps"

    return {
        "one_way_light_time_seconds": round(light_time_s, 1),
        "one_way_light_time_minutes": round(light_time_min, 2),
        "round_trip_delay_minutes": round(rtt_min, 2),
        "spacecraft_dish_diameter_m": dish_m,
        "ground_station": "DSN 34m (X-band, 8.4 GHz)",
        "transmit_power_w": round(tx_power_w, 1),
        "estimated_data_rate": rate_str,
        "data_rate_bps": data_rate_bps,
        "free_space_path_loss_db": round(fspl_db, 1),
        "daily_data_volume_mb": round(data_rate_bps * 8 * 3600 / 8_000_000, 1),  # 8hr window
    }


# ── Mission Cost Estimate ───────────────────────────────────────────

def _estimate_cost(mass_kg: float, distance_au: float, mission_type: str) -> dict:
    """Very rough order-of-magnitude cost estimate."""
    # Base cost per kg to LEO (~$5000/kg with modern launchers)
    launch_cost_per_kg = 5000
    # Deep space multiplier
    if distance_au < 2:
        ds_mult = 3
    elif distance_au < 10:
        ds_mult = 5
    else:
        ds_mult = 8

    # Mission type multiplier
    type_mult = {
        "flyby": 1.0,
        "orbiter": 1.5,
        "lander": 2.5,
        "sample_return": 4.0,
        "crewed": 20.0,
    }.get(mission_type, 1.5)

    total_m = mass_kg * launch_cost_per_kg * ds_mult * type_mult
    total_b = total_m / 1e9

    return {
        "estimated_cost_usd": f"${total_b:.1f}B" if total_b >= 1 else f"${total_m / 1e6:.0f}M",
        "confidence": "order_of_magnitude",
        "note": "Very rough estimate based on historical mission costs per kg and complexity.",
        "cost_drivers": {
            "launch_mass_factor": f"${launch_cost_per_kg:,}/kg",
            "deep_space_multiplier": f"{ds_mult}×",
            "mission_type_multiplier": f"{type_mult}×",
        },
    }


# ── Main Entry Point ────────────────────────────────────────────────

async def design_mission(prompt: str) -> dict:
    """Design a space mission from a natural language description.

    Args:
        prompt: Natural language mission description.
                E.g. "Send a 500kg probe to Europa launching in 2028"

    Returns:
        dict with parsed parameters, orbital mechanics, power budget,
        communication link, cost estimate, and mission summary.
    """
    if not prompt or not prompt.strip():
        return {"error": "Please provide a mission description."}

    # ── Step 1: Parse prompt ──
    parsed = await _parse_prompt(prompt)

    destination_key = parsed.get("destination", "mars").lower().replace(" ", "_")
    mass_kg = float(parsed.get("mass_kg", 1000))
    launch_year = parsed.get("launch_year")
    mission_type = parsed.get("mission_type", "orbiter")
    propulsion_pref = parsed.get("propulsion_preference", "auto")

    if destination_key not in DESTINATIONS:
        # Try partial match
        for key in DESTINATIONS:
            if destination_key in key or key in destination_key:
                destination_key = key
                break
        else:
            return {
                "error": f"Unknown destination '{destination_key}'. Available: {', '.join(DESTINATIONS.keys())}",
                "parsed_input": parsed,
            }

    dest = DESTINATIONS[destination_key]

    # ── Step 2: Orbital mechanics ──
    earth_au = 1.0
    transfer = _hohmann_transfer(earth_au, dest["distance_au"])

    # ── Step 3: Propulsion selection ──
    propulsion = _select_propulsion(dest["delta_v_km_s"], mission_type, propulsion_pref)

    # Tsiolkovsky fuel mass
    v_e = propulsion["isp_s"] * G0
    delta_v_m_s = dest["delta_v_km_s"] * 1000
    mass_ratio = math.exp(delta_v_m_s / v_e)
    fuel_mass_kg = mass_kg * (mass_ratio - 1)
    total_mass_kg = mass_kg + fuel_mass_kg

    # ── Step 4: Power budget ──
    power = _power_budget(dest["distance_au"], mass_kg, mission_type)

    # ── Step 5: Communication link ──
    comm = _communication_link(dest["distance_au"], power["total_power_w"])

    # ── Step 6: Cost estimate ──
    cost = _estimate_cost(mass_kg, dest["distance_au"], mission_type)

    # ── Step 7: Build mission plan ──
    mission_plan = {
        "mission_name": f"{dest['name']} {mission_type.replace('_', ' ').title()} Mission",
        "user_prompt": prompt,
        "parsed_parameters": {
            "destination": dest["name"],
            "destination_type": dest["type"],
            "distance_au": dest["distance_au"],
            "payload_mass_kg": mass_kg,
            "launch_year": launch_year,
            "mission_type": mission_type,
        },
        "orbital_mechanics": {
            **transfer,
            "required_delta_v_km_s": dest["delta_v_km_s"],
            "departure_body": "Earth",
        },
        "propulsion": {
            "system": propulsion["name"],
            "specific_impulse_s": propulsion["isp_s"],
            "thrust_n": propulsion["thrust_n"],
            "exhaust_velocity_m_s": round(v_e, 1),
            "mass_ratio": round(mass_ratio, 3) if mass_ratio < 1e6 else f"{mass_ratio:.2e}",
            "fuel_mass_kg": round(fuel_mass_kg, 1) if fuel_mass_kg < 1e9 else f"{fuel_mass_kg:.2e}",
            "total_launch_mass_kg": round(total_mass_kg, 1) if total_mass_kg < 1e9 else f"{total_mass_kg:.2e}",
            "selection_reason": propulsion["selection_reason"],
        },
        "power_budget": power,
        "communication": comm,
        "cost_estimate": cost,
        "mission_timeline": _build_timeline(dest, transfer, mission_type, launch_year),
        "risks_and_challenges": _identify_risks(dest, mission_type, mass_ratio, total_mass_kg),
    }

    return mission_plan


def _build_timeline(dest: dict, transfer: dict, mission_type: str,
                    launch_year: Optional[int]) -> list:
    """Generate mission phase timeline."""
    ly = launch_year or 2028
    transfer_days = transfer["transfer_time_days"]

    phases = [
        {"phase": "Development & Build", "duration": "3-5 years",
         "start": f"{ly - 4}-{ly - 3}",
         "description": "Spacecraft design, fabrication, testing"},
        {"phase": "Launch", "duration": "1 day",
         "start": str(ly),
         "description": f"Launch from Earth to {dest['name']} transfer orbit"},
        {"phase": "Cruise", "duration": f"{transfer_days:.0f} days ({transfer_days / DAYS_PER_YEAR:.1f} years)",
         "start": str(ly),
         "description": "Interplanetary transfer with trajectory corrections"},
    ]

    arrival_year = ly + transfer_days / DAYS_PER_YEAR

    if mission_type == "flyby":
        phases.append({
            "phase": "Encounter", "duration": "1-7 days",
            "start": f"{arrival_year:.0f}",
            "description": f"Closest approach to {dest['name']}, intensive data collection",
        })
    elif mission_type == "orbiter":
        phases.extend([
            {"phase": "Orbit Insertion", "duration": "1 day",
             "start": f"{arrival_year:.0f}",
             "description": "Orbital insertion burn"},
            {"phase": "Science Operations", "duration": "1-4 years",
             "start": f"{arrival_year:.0f}",
             "description": f"Orbital science at {dest['name']}"},
        ])
    elif mission_type == "lander":
        phases.extend([
            {"phase": "Orbit Insertion", "duration": "1 day",
             "start": f"{arrival_year:.0f}",
             "description": "Orbital insertion and landing site survey"},
            {"phase": "Descent & Landing", "duration": "1 day",
             "start": f"{arrival_year:.0f}",
             "description": f"Entry, descent, and landing on {dest['name']}"},
            {"phase": "Surface Operations", "duration": "90+ days",
             "start": f"{arrival_year:.0f}",
             "description": "Surface science and exploration"},
        ])
    elif mission_type == "sample_return":
        phases.extend([
            {"phase": "Orbit & Landing", "duration": "30 days",
             "start": f"{arrival_year:.0f}",
             "description": "Orbit insertion, descent, sample collection"},
            {"phase": "Ascent & Return Cruise", "duration": f"{transfer_days:.0f} days",
             "start": f"{arrival_year + 0.1:.0f}",
             "description": "Launch from surface and return transfer"},
            {"phase": "Earth Return", "duration": "1 day",
             "start": f"{arrival_year + transfer_days / DAYS_PER_YEAR + 0.1:.0f}",
             "description": "Earth atmosphere entry and sample recovery"},
        ])
    elif mission_type == "crewed":
        phases.extend([
            {"phase": "Arrival & Orbit", "duration": "7 days",
             "start": f"{arrival_year:.0f}",
             "description": f"Orbital insertion at {dest['name']}"},
            {"phase": "Surface Operations", "duration": "30-500 days",
             "start": f"{arrival_year:.0f}",
             "description": "Crewed exploration and science"},
            {"phase": "Return Cruise", "duration": f"{transfer_days:.0f} days",
             "start": f"{arrival_year + 1:.0f}",
             "description": "Return transfer to Earth"},
        ])

    return phases


def _identify_risks(dest: dict, mission_type: str,
                    mass_ratio: float, total_mass: float) -> list:
    """Identify key mission risks."""
    risks = []

    if mass_ratio > 20:
        risks.append({
            "category": "Propulsion",
            "severity": "high",
            "description": f"Mass ratio of {mass_ratio:.1f} is very challenging. "
                           "Multi-stage design or gravity assists likely needed.",
        })

    if dest["distance_au"] > 5:
        risks.append({
            "category": "Communication",
            "severity": "medium",
            "description": f"Signal delay of {dest['distance_au'] * 499 / 60:.0f} minutes. "
                           "Spacecraft needs autonomous operation capability.",
        })

    if dest["distance_au"] > 3:
        risks.append({
            "category": "Power",
            "severity": "medium",
            "description": "Solar power insufficient — RTG or nuclear fission required.",
        })

    if mission_type == "crewed":
        risks.extend([
            {"category": "Radiation", "severity": "high",
             "description": "Deep space radiation exposure. Heavy shielding and storm shelters required."},
            {"category": "Life Support", "severity": "high",
             "description": "Closed-loop life support for multi-year mission."},
            {"category": "Abort Options", "severity": "high",
             "description": "Limited abort-to-Earth options after trans-planetary injection."},
        ])

    if mission_type == "lander" and dest["type"] in ("planet", "moon"):
        risks.append({
            "category": "EDL",
            "severity": "medium",
            "description": "Entry, descent, and landing is mission-critical with limited retry options.",
        })

    if total_mass > 100_000:
        risks.append({
            "category": "Launch",
            "severity": "medium",
            "description": f"Total mass ({total_mass:,.0f} kg) may require super-heavy lift vehicle or on-orbit assembly.",
        })

    if not risks:
        risks.append({
            "category": "General",
            "severity": "low",
            "description": "Mission parameters are within well-understood engineering ranges.",
        })

    return risks
