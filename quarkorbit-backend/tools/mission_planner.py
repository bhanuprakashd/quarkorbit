"""
Mission planning computation tools + Google ADK agent loop.
All tool functions return dicts (never raise) so the LLM can report errors gracefully.
"""

import math
import os
import asyncio
from datetime import date, datetime
from typing import Optional

# ── Constants ────────────────────────────────────────────────────────

MU_EARTH = 398600.4418  # km³/s²
G0 = 9.80665e-3         # km/s² (standard gravity, for Tsiolkovsky)

# ── Tool 1: Hohmann Transfer ─────────────────────────────────────────

def hohmann_transfer(r1_km: float, r2_km: float) -> dict:
    """Delta-V and transfer time between two circular Earth orbits.

    Args:
        r1_km: Departure orbit radius from Earth center in km. LEO=6771, GEO=42164.
        r2_km: Arrival orbit radius from Earth center in km.

    Returns:
        dict with dv1_km_s, dv2_km_s, total_dv_km_s, transfer_time_days or error.
    """
    if r1_km <= 0 or r2_km <= 0:
        return {"error": "Radii must be positive"}
    if r1_km == r2_km:
        return {"error": "r1 and r2 must be different"}

    a = (r1_km + r2_km) / 2.0
    v_circ1 = math.sqrt(MU_EARTH / r1_km)
    v_circ2 = math.sqrt(MU_EARTH / r2_km)
    v_t1 = math.sqrt(MU_EARTH * (2.0 / r1_km - 1.0 / a))
    v_t2 = math.sqrt(MU_EARTH * (2.0 / r2_km - 1.0 / a))
    dv1 = abs(v_t1 - v_circ1)
    dv2 = abs(v_circ2 - v_t2)
    transfer_time_s = math.pi * math.sqrt(a**3 / MU_EARTH)

    return {
        "r1_km": r1_km,
        "r2_km": r2_km,
        "dv1_km_s": round(dv1, 4),
        "dv2_km_s": round(dv2, 4),
        "total_dv_km_s": round(dv1 + dv2, 4),
        "transfer_time_days": round(transfer_time_s / 86400.0, 2),
    }


# ── Tool 2: Lambert Trajectory ───────────────────────────────────────

PLANET_MAP = {
    "mercury": "mercury", "venus": "venus", "earth": "earth",
    "mars": "mars", "jupiter": "jupiter", "saturn": "saturn",
    "uranus": "uranus", "neptune": "neptune",
}


def lambert_trajectory(
    departure_body: str,
    arrival_body: str,
    departure_date: str,
    arrival_date: str,
) -> dict:
    """Delta-V for an interplanetary transfer between two specific dates.

    Args:
        departure_body: Departure planet lowercase: earth, mars, venus, jupiter, saturn, uranus, neptune.
        arrival_body: Arrival planet lowercase.
        departure_date: Departure date YYYY-MM-DD.
        arrival_date: Arrival date YYYY-MM-DD. Must be after departure_date.

    Returns:
        dict with dv_departure_km_s, dv_arrival_km_s, total_dv_km_s, tof_days or error.
    """
    import pykep as pk

    db = departure_body.lower()
    ab = arrival_body.lower()
    if db not in PLANET_MAP or ab not in PLANET_MAP:
        return {"error": f"Unknown body. Supported: {list(PLANET_MAP.keys())}"}

    try:
        t1 = pk.epoch_from_string(departure_date + " 00:00:00")
        t2 = pk.epoch_from_string(arrival_date + " 00:00:00")
    except Exception:
        return {"error": "Invalid date format. Use YYYY-MM-DD."}

    tof_s = (t2.mjd2000 - t1.mjd2000) * 86400.0
    if tof_s <= 0:
        return {"error": "arrival_date must be after departure_date"}

    try:
        p1 = pk.planet.jpl_lp(PLANET_MAP[db])
        p2 = pk.planet.jpl_lp(PLANET_MAP[ab])
        r1, v1 = p1.eph(t1)
        r2, v2 = p2.eph(t2)
        lambert = pk.lambert_problem(r1=r1, r2=r2, tof=tof_s, mu=pk.MU_SUN)
    except Exception as exc:
        return {"error": f"No valid Lambert solution for these dates and bodies: {exc}"}

    v_sc_dep = lambert.get_v1()[0]
    v_sc_arr = lambert.get_v2()[0]
    dv_dep = math.sqrt(sum((a - b)**2 for a, b in zip(v_sc_dep, v1)))
    dv_arr = math.sqrt(sum((a - b)**2 for a, b in zip(v_sc_arr, v2)))

    return {
        "departure_body": db,
        "arrival_body": ab,
        "departure_date": departure_date,
        "arrival_date": arrival_date,
        "tof_days": round(tof_s / 86400),
        "dv_departure_km_s": round(dv_dep / 1000, 3),
        "dv_arrival_km_s": round(dv_arr / 1000, 3),
        "total_dv_km_s": round((dv_dep + dv_arr) / 1000, 3),
    }


# ── Tool 3: Launch Windows ───────────────────────────────────────────

def launch_windows(
    departure_body: str,
    arrival_body: str,
    year_start: int,
    year_end: int,
) -> dict:
    """Find top 5 lowest delta-V launch windows within a date range.

    Args:
        departure_body: Departure planet lowercase.
        arrival_body: Arrival planet lowercase.
        year_start: Start year e.g. 2026.
        year_end: End year. Max 2 years from year_start.

    Returns:
        dict with windows list, best_window or error.
    """
    import pykep as pk

    if year_end - year_start > 2:
        return {"error": "Maximum search range is 2 years"}

    db = departure_body.lower()
    ab = arrival_body.lower()
    if db not in PLANET_MAP or ab not in PLANET_MAP:
        return {"error": f"Unknown body. Supported: {list(PLANET_MAP.keys())}"}

    tof_options = [60, 90, 120, 150, 180, 210, 240, 300]  # days

    try:
        p1 = pk.planet.jpl_lp(PLANET_MAP[db])
        p2 = pk.planet.jpl_lp(PLANET_MAP[ab])
    except Exception as exc:
        return {"error": f"Failed to load planet data: {exc}"}

    # Build departure epoch grid: every 14 days
    start_epoch = pk.epoch_from_string(f"{year_start}-01-01 00:00:00")
    end_epoch = pk.epoch_from_string(f"{year_end}-12-31 00:00:00")
    step_days = 14

    results = []
    current = start_epoch.mjd2000

    while current < end_epoch.mjd2000:
        t1 = pk.epoch(current, "mjd2000")
        r1, v1 = p1.eph(t1)
        for tof_days in tof_options:
            t2 = pk.epoch(current + tof_days, "mjd2000")
            r2, v2 = p2.eph(t2)
            try:
                lambert = pk.lambert_problem(
                    r1=r1, r2=r2, tof=tof_days * 86400.0, mu=pk.MU_SUN
                )
                v_sc_dep = lambert.get_v1()[0]
                v_sc_arr = lambert.get_v2()[0]
                dv_dep = math.sqrt(sum((a - b)**2 for a, b in zip(v_sc_dep, v1)))
                dv_arr = math.sqrt(sum((a - b)**2 for a, b in zip(v_sc_arr, v2)))
                total_dv = (dv_dep + dv_arr) / 1000.0  # km/s

                dep_date = datetime.strptime("2000-01-01", "%Y-%m-%d")
                from datetime import timedelta
                dep_str = (dep_date + timedelta(days=current)).strftime("%Y-%m-%d")
                arr_str = (dep_date + timedelta(days=current + tof_days)).strftime("%Y-%m-%d")

                results.append({
                    "departure_date": dep_str,
                    "arrival_date": arr_str,
                    "tof_days": tof_days,
                    "total_dv_km_s": round(total_dv, 3),
                })
            except Exception:
                pass  # no valid solution for this combination
        current += step_days

    if not results:
        return {"error": "No valid launch windows found in the specified range"}

    results.sort(key=lambda x: x["total_dv_km_s"])
    top5 = results[:5]

    return {
        "departure_body": db,
        "arrival_body": ab,
        "windows": top5,
        "best_window": top5[0],
        "note": f"Computed over {year_start}-01-01 to {year_end}-12-31, 14-day grid",
    }


# ── Tool 4: Planetary Positions ──────────────────────────────────────

SKYFIELD_BODY_MAP = {
    "mercury": "mercury",
    "venus": "venus",
    "earth": "earth",
    "mars": "mars",
    "jupiter": "jupiter barycenter",
    "saturn": "saturn barycenter",
    "uranus": "uranus barycenter",
    "neptune": "neptune barycenter",
}


def planetary_positions(bodies: list, date: str) -> dict:
    """Return positions of planets at a given date.

    Args:
        bodies: List of planet names lowercase: mercury, venus, mars, jupiter, saturn, uranus, neptune.
        date: Date YYYY-MM-DD or 'today'.

    Returns:
        dict with positions list containing distance_from_sun_au, distance_from_earth_au, ra_hours, dec_deg.
    """
    from skyfield.api import load

    ts = load.timescale()
    planets = load("de421.bsp")

    if date == "today":
        t = ts.now()
        date_str = datetime.utcnow().strftime("%Y-%m-%d")
    else:
        try:
            d = datetime.strptime(date, "%Y-%m-%d")
            t = ts.utc(d.year, d.month, d.day)
            date_str = date
        except ValueError:
            return {"error": "Invalid date format. Use YYYY-MM-DD or 'today'."}

    positions = []
    earth = planets["earth"]

    for body_name in bodies:
        name = body_name.lower()
        skyfield_name = SKYFIELD_BODY_MAP.get(name)
        if not skyfield_name:
            positions.append({"body": name, "error": f"Unknown body '{name}'"})
            continue
        try:
            body = planets[skyfield_name]
            astrometric = earth.at(t).observe(body)
            ra, dec, distance_earth = astrometric.radec()
            sun = planets["sun"]
            body_pos = body.at(t)
            sun_pos = sun.at(t)
            diff = body_pos.position.au - sun_pos.position.au
            distance_sun_au = float(math.sqrt(sum(x**2 for x in diff)))

            positions.append({
                "body": name,
                "distance_from_sun_au": round(distance_sun_au, 4),
                "distance_from_earth_au": round(float(distance_earth.au), 4),
                "ra_hours": round(float(ra.hours), 4),
                "dec_deg": round(float(dec.degrees), 4),
            })
        except Exception as exc:
            positions.append({"body": name, "error": str(exc)})

    return {"date": date_str, "positions": positions}


# ── Tool 5: Delta-V Budget ───────────────────────────────────────────

_DV_BUDGETS = {
    "earth_orbit": {
        "phases": [
            {"phase": "Launch to LEO", "dv_km_s": 9.4, "notes": "Typical rocket ascent including gravity/drag losses"},
            {"phase": "Orbit circularisation", "dv_km_s": 0.1, "notes": "Minor correction burn"},
        ],
        "isp_s": 450,
    },
    "gto_to_geo": {
        "phases": [
            {"phase": "Launch to GTO", "dv_km_s": 9.5, "notes": "Typical GTO insertion"},
            {"phase": "GTO to GEO (apogee kick)", "dv_km_s": 1.8, "notes": "Apogee kick motor"},
        ],
        "isp_s": 450,
    },
    "lunar": {
        "phases": [
            {"phase": "Launch to LEO", "dv_km_s": 9.4, "notes": "Ascent"},
            {"phase": "Trans-Lunar Injection", "dv_km_s": 3.1, "notes": "TLI burn from LEO"},
            {"phase": "Lunar Orbit Insertion", "dv_km_s": 0.9, "notes": "Braking into lunar orbit"},
            {"phase": "Descent / Landing", "dv_km_s": 1.9, "notes": "Powered descent"},
        ],
        "isp_s": 450,
    },
    "interplanetary": None,
}

_INTERPLANETARY_DEFAULTS = {
    "mars": [
        {"phase": "Launch to LEO",        "dv_km_s": 9.4, "notes": "Ascent"},
        {"phase": "Trans-Mars Injection", "dv_km_s": 3.6, "notes": "Typical 2026 opportunity"},
        {"phase": "Mars Orbit Insertion", "dv_km_s": 1.0, "notes": "Aerobraking saves ~0.5 km/s"},
        {"phase": "Descent/Landing",      "dv_km_s": 0.0, "notes": "Aerobraking + retrorockets"},
    ],
    "venus": [
        {"phase": "Launch to LEO",         "dv_km_s": 9.4, "notes": "Ascent"},
        {"phase": "Trans-Venus Injection", "dv_km_s": 3.5, "notes": "Typical opportunity"},
        {"phase": "Venus Orbit Insertion", "dv_km_s": 0.7, "notes": "Aerobraking available"},
    ],
    "jupiter": [
        {"phase": "Launch to LEO",           "dv_km_s": 9.4, "notes": "Ascent"},
        {"phase": "Trans-Jupiter Injection", "dv_km_s": 6.3, "notes": "Direct trajectory"},
        {"phase": "Jupiter Orbit Insertion", "dv_km_s": 0.9, "notes": "Gravity capture"},
    ],
}


def delta_v_budget(
    mission_type: str,
    destination: str,
    departure_date: Optional[str] = None,
) -> dict:
    """Full-mission delta-V budget with phase breakdown and propellant estimate.

    Args:
        mission_type: One of: earth_orbit, lunar, interplanetary, gto_to_geo.
        destination: Mission destination e.g. 'LEO 400km', 'Mars', 'GEO', 'Moon'.
        departure_date: Optional ISO date for interplanetary missions.

    Returns:
        dict with phases list, total_dv_km_s, propellant_fraction or error.
    """
    mt = mission_type.lower()
    dest = destination.lower()

    if mt not in _DV_BUDGETS and mt != "interplanetary":
        return {"error": f"Unknown mission_type '{mission_type}'. Use: earth_orbit, lunar, interplanetary, gto_to_geo"}

    if mt == "interplanetary":
        if departure_date and dest in PLANET_MAP:
            try:
                import pykep as pk
                from datetime import timedelta
                t1 = pk.epoch_from_string(departure_date + " 00:00:00")
                arr_str_base = datetime.strptime("2000-01-01", "%Y-%m-%d")
                arr_date = (arr_str_base + timedelta(days=t1.mjd2000 + 200)).strftime("%Y-%m-%d")
                lambert_result = lambert_trajectory("earth", dest, departure_date, arr_date)
                tmi_dv = lambert_result.get("dv_departure_km_s", 3.6) if "error" not in lambert_result else 3.6
            except Exception:
                tmi_dv = 3.6
        else:
            tmi_dv = 3.6

        dest_key = next((k for k in _INTERPLANETARY_DEFAULTS if k in dest), None)
        if dest_key:
            phases = list(_INTERPLANETARY_DEFAULTS[dest_key])
            for p in phases:
                if "Injection" in p["phase"]:
                    p["dv_km_s"] = round(tmi_dv, 3)
        else:
            phases = [
                {"phase": "Launch to LEO",          "dv_km_s": 9.4,              "notes": "Ascent"},
                {"phase": "Trans-Planet Injection", "dv_km_s": round(tmi_dv, 3), "notes": f"To {destination}"},
                {"phase": "Orbit Insertion",        "dv_km_s": 1.0,              "notes": "Estimated"},
            ]
        isp_s = 450
    else:
        budget = _DV_BUDGETS[mt]
        phases = list(budget["phases"])
        isp_s = budget["isp_s"]

    total_dv = sum(p["dv_km_s"] for p in phases)
    propellant_fraction = 1.0 - math.exp(-total_dv / (isp_s * G0))

    return {
        "mission_type": mt,
        "destination": destination,
        "phases": phases,
        "total_dv_km_s": round(total_dv, 3),
        "propellant_fraction": round(propellant_fraction, 3),
        "isp_assumed_s": isp_s,
        "notes": "Propellant fraction via Tsiolkovsky: 1 - exp(-ΔV / (Isp × g0))",
    }


# ── System prompt ────────────────────────────────────────────────────

SYSTEM_PROMPT = """You are MissionAI, an expert space mission planning assistant at QuarkOrbit.
You help scientists, engineers and students plan space missions.
When asked about delta-V, launch windows, or trajectories, always use the tools to compute exact values.
Present results clearly with units. Explain the physics briefly after giving numbers.
Use km/s for velocities, days for durations, AU for interplanetary distances."""

# ── Google ADK Agent + Runner ─────────────────────────────────────────

from google.adk.agents import Agent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types as genai_types

_APP_NAME = "quarkorbit"
_session_service = InMemorySessionService()
_runner: Runner | None = None


def _get_runner() -> Runner:
    global _runner
    if _runner is None:
        agent = Agent(
            name="mission_planner",
            model=LiteLlm(model="anthropic/claude-sonnet-4-6"),
            instruction=SYSTEM_PROMPT,
            tools=[
                hohmann_transfer,
                lambert_trajectory,
                launch_windows,
                planetary_positions,
                delta_v_budget,
            ],
        )
        _runner = Runner(agent=agent, app_name=_APP_NAME, session_service=_session_service)
    return _runner


async def chat(messages: list[dict], session_id: str) -> dict:
    """
    Run one turn of the ADK mission planning agent.
    ADK manages conversation history via session_id.
    Returns: { "response": str, "tool_calls": list[dict] }
    """
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise RuntimeError("ANTHROPIC_API_KEY environment variable not set")
    os.environ["ANTHROPIC_API_KEY"] = api_key

    runner = _get_runner()

    existing = await _session_service.get_session(
        app_name=_APP_NAME, user_id="default", session_id=session_id
    )
    if existing is None:
        await _session_service.create_session(
            app_name=_APP_NAME, user_id="default", session_id=session_id
        )

    last_user_msg = next(
        (m["content"] for m in reversed(messages) if m["role"] == "user"), ""
    )
    if not last_user_msg:
        raise RuntimeError("No user message found in messages")

    reply = ""
    tool_calls_made: list[dict] = []

    async for event in runner.run_async(
        user_id="default",
        session_id=session_id,
        new_message=genai_types.Content(
            role="user",
            parts=[genai_types.Part.from_text(text=last_user_msg)],
        ),
    ):
        if event.content and event.content.parts:
            for part in event.content.parts:
                if hasattr(part, "function_call") and part.function_call:
                    tool_calls_made.append({
                        "tool": part.function_call.name,
                        "input": dict(part.function_call.args or {}),
                        "result": {},
                    })
                if hasattr(part, "function_response") and part.function_response:
                    if tool_calls_made:
                        tool_calls_made[-1]["result"] = dict(
                            part.function_response.response or {}
                        )
        if event.is_final_response():
            if event.content and event.content.parts:
                reply = event.content.parts[0].text or ""

    return {"response": reply, "tool_calls": tool_calls_made}
