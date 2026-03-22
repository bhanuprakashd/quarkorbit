"""
Link Budget Calculator — Calculate communication feasibility between
spacecraft and ground stations. Pure physics, no external APIs needed.

Supports: Free space path loss, atmospheric attenuation, rain fade,
antenna gains, noise temperature, and margin analysis.
"""

import math
import os
import time
from datetime import datetime, timezone

import httpx

# ── Constants ─────────────────────────────────────────────────────────

C = 299792458  # speed of light (m/s)
K_BOLTZMANN = 1.38064852e-23  # Boltzmann constant (J/K)

# ── Frequency bands ──────────────────────────────────────────────────

FREQUENCY_BANDS = {
    "UHF": {"name": "UHF", "range": "300-1000 MHz", "center_mhz": 437, "typical_use": "CubeSats, amateur satellites"},
    "L": {"name": "L-Band", "range": "1-2 GHz", "center_mhz": 1575, "typical_use": "GPS, GNSS, mobile satellite"},
    "S": {"name": "S-Band", "range": "2-4 GHz", "center_mhz": 2200, "typical_use": "Deep space TT&C, weather radar"},
    "C": {"name": "C-Band", "range": "4-8 GHz", "center_mhz": 6000, "typical_use": "Satellite TV, weather satellites"},
    "X": {"name": "X-Band", "range": "8-12 GHz", "center_mhz": 8400, "typical_use": "Deep space data, military satcom"},
    "Ku": {"name": "Ku-Band", "range": "12-18 GHz", "center_mhz": 14000, "typical_use": "Satellite TV, VSAT, Starlink"},
    "Ka": {"name": "Ka-Band", "range": "26-40 GHz", "center_mhz": 32000, "typical_use": "High-throughput satellites, JWST"},
    "V": {"name": "V-Band", "range": "40-75 GHz", "center_mhz": 60000, "typical_use": "Next-gen LEO constellations"},
    "optical": {"name": "Optical", "range": "100-400 THz", "center_mhz": 2.8e8, "typical_use": "Laser comms (LCRD, EDRS)"},
}

# ── Preset scenarios ──────────────────────────────────────────────────

PRESETS = [
    {
        "id": "cubesat_uhf",
        "name": "CubeSat UHF Downlink",
        "description": "3U CubeSat at 400km LEO to amateur ground station",
        "tx_power_w": 1.0, "tx_antenna_gain_dbi": 2.0, "tx_losses_db": 1.0,
        "frequency_mhz": 437, "distance_km": 500,
        "rx_antenna_gain_dbi": 12.0, "rx_noise_temp_k": 500,
        "rx_losses_db": 1.5, "data_rate_bps": 9600,
        "required_eb_no_db": 10.0, "atmospheric_loss_db": 0.5,
    },
    {
        "id": "leo_sband",
        "name": "LEO S-Band Telemetry",
        "description": "Earth observation satellite to 5m ground station",
        "tx_power_w": 5.0, "tx_antenna_gain_dbi": 6.0, "tx_losses_db": 1.5,
        "frequency_mhz": 2200, "distance_km": 800,
        "rx_antenna_gain_dbi": 35.0, "rx_noise_temp_k": 150,
        "rx_losses_db": 1.0, "data_rate_bps": 2e6,
        "required_eb_no_db": 9.6, "atmospheric_loss_db": 0.3,
    },
    {
        "id": "geo_kuband",
        "name": "GEO Ku-Band TV Broadcast",
        "description": "Geostationary satellite to 60cm home dish",
        "tx_power_w": 120.0, "tx_antenna_gain_dbi": 35.0, "tx_losses_db": 2.0,
        "frequency_mhz": 12000, "distance_km": 36000,
        "rx_antenna_gain_dbi": 33.0, "rx_noise_temp_k": 200,
        "rx_losses_db": 0.5, "data_rate_bps": 30e6,
        "required_eb_no_db": 7.0, "atmospheric_loss_db": 0.5,
    },
    {
        "id": "mars_xband",
        "name": "Mars X-Band Downlink",
        "description": "Mars orbiter (MRO) to DSN 34m antenna",
        "tx_power_w": 100.0, "tx_antenna_gain_dbi": 46.7, "tx_losses_db": 1.0,
        "frequency_mhz": 8400, "distance_km": 225e6,
        "rx_antenna_gain_dbi": 68.0, "rx_noise_temp_k": 25,
        "rx_losses_db": 0.5, "data_rate_bps": 6e6,
        "required_eb_no_db": 3.0, "atmospheric_loss_db": 0.2,
    },
    {
        "id": "jwst_kaband",
        "name": "JWST Ka-Band Data Link",
        "description": "James Webb Space Telescope at L2 to DSN 34m",
        "tx_power_w": 14.0, "tx_antenna_gain_dbi": 46.0, "tx_losses_db": 1.0,
        "frequency_mhz": 25900, "distance_km": 1.5e6,
        "rx_antenna_gain_dbi": 68.0, "rx_noise_temp_k": 35,
        "rx_losses_db": 0.5, "data_rate_bps": 28e6,
        "required_eb_no_db": 3.0, "atmospheric_loss_db": 0.3,
    },
    {
        "id": "voyager_sband",
        "name": "Voyager 1 S-Band Carrier",
        "description": "Voyager 1 at 164 AU to DSN 70m antenna",
        "tx_power_w": 22.4, "tx_antenna_gain_dbi": 48.0, "tx_losses_db": 0.5,
        "frequency_mhz": 8420, "distance_km": 164 * 149597870.7,
        "rx_antenna_gain_dbi": 74.0, "rx_noise_temp_k": 20,
        "rx_losses_db": 0.3, "data_rate_bps": 160,
        "required_eb_no_db": 2.5, "atmospheric_loss_db": 0.1,
    },
    {
        "id": "starlink_kuband",
        "name": "Starlink User Terminal",
        "description": "Starlink satellite at 550km to user dish",
        "tx_power_w": 2.0, "tx_antenna_gain_dbi": 38.0, "tx_losses_db": 1.0,
        "frequency_mhz": 12000, "distance_km": 550,
        "rx_antenna_gain_dbi": 34.0, "rx_noise_temp_k": 200,
        "rx_losses_db": 1.0, "data_rate_bps": 100e6,
        "required_eb_no_db": 5.0, "atmospheric_loss_db": 0.4,
    },
    {
        "id": "lunar_sband",
        "name": "Lunar Mission S-Band",
        "description": "Lunar orbiter to DSN 34m antenna",
        "tx_power_w": 20.0, "tx_antenna_gain_dbi": 20.0, "tx_losses_db": 1.0,
        "frequency_mhz": 2250, "distance_km": 384400,
        "rx_antenna_gain_dbi": 56.0, "rx_noise_temp_k": 50,
        "rx_losses_db": 0.5, "data_rate_bps": 256e3,
        "required_eb_no_db": 5.0, "atmospheric_loss_db": 0.2,
    },
]


# ── Core calculations ─────────────────────────────────────────────────

def calculate_link_budget(
    tx_power_w: float,
    tx_antenna_gain_dbi: float,
    tx_losses_db: float,
    frequency_mhz: float,
    distance_km: float,
    rx_antenna_gain_dbi: float,
    rx_noise_temp_k: float,
    rx_losses_db: float,
    data_rate_bps: float,
    required_eb_no_db: float,
    atmospheric_loss_db: float = 0.0,
    rain_fade_db: float = 0.0,
    pointing_loss_db: float = 0.5,
) -> dict:
    """Calculate complete link budget and determine if link closes."""

    freq_hz = frequency_mhz * 1e6
    dist_m = distance_km * 1e3
    wavelength = C / freq_hz

    # Transmitter EIRP
    tx_power_dbw = 10 * math.log10(tx_power_w)
    eirp_dbw = tx_power_dbw + tx_antenna_gain_dbi - tx_losses_db

    # Free space path loss (FSPL)
    if dist_m <= 0:
        return {"error": "Distance must be positive"}
    fspl_db = 20 * math.log10(4 * math.pi * dist_m / wavelength)

    # Total path losses
    total_path_loss_db = fspl_db + atmospheric_loss_db + rain_fade_db + pointing_loss_db

    # Received power
    received_power_dbw = eirp_dbw + rx_antenna_gain_dbi - total_path_loss_db - rx_losses_db

    # System noise
    noise_power_dbw = 10 * math.log10(K_BOLTZMANN * rx_noise_temp_k * data_rate_bps)

    # Eb/No (energy per bit to noise density)
    eb_no_db = received_power_dbw - noise_power_dbw + 10 * math.log10(data_rate_bps)
    # Correct formula: Eb/No = C/N + bandwidth/datarate, simplified:
    # Eb/No = EIRP + Gr - FSPL - Losses - k - Ts - Rb(dB)
    noise_density_dbw_hz = 10 * math.log10(K_BOLTZMANN * rx_noise_temp_k)  # dBW/Hz
    eb_no_db = eirp_dbw + rx_antenna_gain_dbi - total_path_loss_db - rx_losses_db - noise_density_dbw_hz - 10 * math.log10(data_rate_bps)

    # Link margin
    margin_db = eb_no_db - required_eb_no_db
    link_closes = margin_db >= 0

    # Signal travel time
    travel_time_s = dist_m / C

    # Determine band
    band = "Unknown"
    for bname, binfo in FREQUENCY_BANDS.items():
        center = binfo["center_mhz"]
        if 0.5 * center <= frequency_mhz <= 2 * center:
            band = binfo["name"]
            break

    return {
        "link_closes": link_closes,
        "margin_db": round(margin_db, 2),
        "status": "LINK CLOSED" if link_closes else "LINK DOES NOT CLOSE",
        "recommendation": _get_recommendation(margin_db),

        # Transmitter
        "tx_power_dbw": round(tx_power_dbw, 2),
        "eirp_dbw": round(eirp_dbw, 2),

        # Path
        "fspl_db": round(fspl_db, 2),
        "total_path_loss_db": round(total_path_loss_db, 2),
        "wavelength_m": round(wavelength, 6),
        "frequency_band": band,
        "signal_travel_time_s": round(travel_time_s, 3),
        "signal_travel_time_display": _format_travel_time(travel_time_s),

        # Receiver
        "received_power_dbw": round(received_power_dbw, 2),
        "noise_density_dbw_hz": round(noise_density_dbw_hz, 2),

        # Performance
        "eb_no_db": round(eb_no_db, 2),
        "required_eb_no_db": round(required_eb_no_db, 2),

        # Input echo
        "inputs": {
            "tx_power_w": tx_power_w,
            "tx_antenna_gain_dbi": tx_antenna_gain_dbi,
            "frequency_mhz": frequency_mhz,
            "distance_km": distance_km,
            "rx_antenna_gain_dbi": rx_antenna_gain_dbi,
            "rx_noise_temp_k": rx_noise_temp_k,
            "data_rate_bps": data_rate_bps,
        },
    }


def _get_recommendation(margin_db: float) -> str:
    if margin_db >= 10:
        return "Excellent link margin. Consider increasing data rate or reducing transmitter power."
    elif margin_db >= 6:
        return "Good link margin with comfortable safety margin for weather and pointing errors."
    elif margin_db >= 3:
        return "Adequate margin but tight. May experience outages during rain or poor pointing."
    elif margin_db >= 0:
        return "Marginal link. Works in ideal conditions but vulnerable to any degradation."
    elif margin_db >= -3:
        return "Link does not close. Consider: larger antenna, higher power, lower data rate, or lower frequency."
    else:
        return "Significant link deficit. Major changes needed: much larger antenna, higher EIRP, or drastically lower data rate."


def _format_travel_time(seconds: float) -> str:
    if seconds < 0.001:
        return f"{seconds * 1e6:.0f} µs"
    if seconds < 1:
        return f"{seconds * 1000:.1f} ms"
    if seconds < 60:
        return f"{seconds:.1f} s"
    if seconds < 3600:
        return f"{seconds / 60:.1f} min"
    return f"{seconds / 3600:.1f} hours"


# ── AI natural language interface ─────────────────────────────────────

async def ai_link_budget(query: str) -> dict:
    """Parse natural language query into link budget parameters using AI."""
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return {"error": "AI unavailable — use manual parameters"}

    prompt = f"""You are a satellite communications engineer. Parse this natural language query into link budget parameters.

Query: "{query}"

Return ONLY a JSON object with these fields (use reasonable defaults for anything not specified):
{{
  "tx_power_w": number,
  "tx_antenna_gain_dbi": number,
  "tx_losses_db": number (default 1.0),
  "frequency_mhz": number,
  "distance_km": number,
  "rx_antenna_gain_dbi": number,
  "rx_noise_temp_k": number (default 200),
  "rx_losses_db": number (default 1.0),
  "data_rate_bps": number,
  "required_eb_no_db": number (default 6.0),
  "atmospheric_loss_db": number (default 0.3),
  "description": "brief description of the scenario"
}}

Common reference values:
- LEO altitude: 400-800 km, distance from ground: 500-1500 km
- GEO altitude: 35,786 km, distance: 36,000 km
- Moon distance: 384,400 km
- Mars distance: 55-400 million km (avg 225M km)
- CubeSat: 1-2W TX, 2 dBi antenna
- Small ground station: 12-20 dBi
- DSN 34m: 56-68 dBi, 25-50K noise temp
- DSN 70m: 74 dBi, 20K noise temp
- S-band: ~2200 MHz, X-band: ~8400 MHz, Ka-band: ~32000 MHz"""

    try:
        import json
        model = os.environ.get("OPENROUTER_MODEL", "mistralai/mistral-small-2603")
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": model,
                    "messages": [{"role": "user", "content": prompt}],
                    "max_tokens": 400,
                    "temperature": 0.2,
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"].strip()
            # Strip markdown fences
            if content.startswith("```"):
                content = content.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            params = json.loads(content)

            # Run the calculation
            result = calculate_link_budget(
                tx_power_w=params.get("tx_power_w", 1.0),
                tx_antenna_gain_dbi=params.get("tx_antenna_gain_dbi", 2.0),
                tx_losses_db=params.get("tx_losses_db", 1.0),
                frequency_mhz=params.get("frequency_mhz", 437),
                distance_km=params.get("distance_km", 500),
                rx_antenna_gain_dbi=params.get("rx_antenna_gain_dbi", 12.0),
                rx_noise_temp_k=params.get("rx_noise_temp_k", 200),
                rx_losses_db=params.get("rx_losses_db", 1.0),
                data_rate_bps=params.get("data_rate_bps", 9600),
                required_eb_no_db=params.get("required_eb_no_db", 6.0),
                atmospheric_loss_db=params.get("atmospheric_loss_db", 0.3),
            )
            result["ai_description"] = params.get("description", "")
            result["ai_parsed_query"] = query
            return result

    except Exception as e:
        print(f"[link_budget] AI parse failed: {e}")
        return {"error": f"Could not parse query: {e}"}


# ── Entry points ──────────────────────────────────────────────────────

def get_presets() -> dict:
    """Return preset link budget scenarios."""
    return {
        "presets": PRESETS,
        "frequency_bands": FREQUENCY_BANDS,
    }


def get_link_budget(
    tx_power_w: float = 1.0,
    tx_antenna_gain_dbi: float = 2.0,
    tx_losses_db: float = 1.0,
    frequency_mhz: float = 437.0,
    distance_km: float = 500.0,
    rx_antenna_gain_dbi: float = 12.0,
    rx_noise_temp_k: float = 200.0,
    rx_losses_db: float = 1.0,
    data_rate_bps: float = 9600.0,
    required_eb_no_db: float = 6.0,
    atmospheric_loss_db: float = 0.3,
    rain_fade_db: float = 0.0,
    pointing_loss_db: float = 0.5,
    preset: str | None = None,
) -> dict:
    """Calculate link budget from parameters or preset."""
    if preset:
        p = next((pr for pr in PRESETS if pr["id"] == preset), None)
        if p:
            return calculate_link_budget(
                tx_power_w=p["tx_power_w"],
                tx_antenna_gain_dbi=p["tx_antenna_gain_dbi"],
                tx_losses_db=p["tx_losses_db"],
                frequency_mhz=p["frequency_mhz"],
                distance_km=p["distance_km"],
                rx_antenna_gain_dbi=p["rx_antenna_gain_dbi"],
                rx_noise_temp_k=p["rx_noise_temp_k"],
                rx_losses_db=p["rx_losses_db"],
                data_rate_bps=p["data_rate_bps"],
                required_eb_no_db=p["required_eb_no_db"],
                atmospheric_loss_db=p["atmospheric_loss_db"],
            )
        return {"error": f"Unknown preset: {preset}"}

    return calculate_link_budget(
        tx_power_w=tx_power_w,
        tx_antenna_gain_dbi=tx_antenna_gain_dbi,
        tx_losses_db=tx_losses_db,
        frequency_mhz=frequency_mhz,
        distance_km=distance_km,
        rx_antenna_gain_dbi=rx_antenna_gain_dbi,
        rx_noise_temp_k=rx_noise_temp_k,
        rx_losses_db=rx_losses_db,
        data_rate_bps=data_rate_bps,
        required_eb_no_db=required_eb_no_db,
        atmospheric_loss_db=atmospheric_loss_db,
        rain_fade_db=rain_fade_db,
        pointing_loss_db=pointing_loss_db,
    )
