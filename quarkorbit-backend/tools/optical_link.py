"""
Optical Link Budget Calculator — Calculate laser/optical communication
link budget for space missions. Key differences from RF: diffraction-limited
beam, atmospheric turbulence, background noise from Sun.

Pure physics, no external APIs needed.
"""

import math

# ── Constants ─────────────────────────────────────────────────────────

C = 299792458            # speed of light (m/s)
H_PLANCK = 6.62607015e-34  # Planck constant (J·s)
K_BOLTZMANN = 1.38064852e-23

# ── Preset scenarios ──────────────────────────────────────────────────

PRESETS = [
    {
        "id": "nasa_lcrd",
        "name": "NASA LCRD (LEO-GEO)",
        "description": "Laser Communications Relay Demo — LEO satellite to GEO relay at 1550nm",
        "tx_power_w": 0.5, "tx_aperture_m": 0.108, "wavelength_nm": 1550,
        "distance_km": 36000, "rx_aperture_m": 0.108,
        "pointing_accuracy_urad": 2.0, "atmospheric_seeing": "good",
    },
    {
        "id": "esa_edrs",
        "name": "ESA EDRS (LEO-GEO)",
        "description": "European Data Relay System — 1064nm inter-satellite laser link",
        "tx_power_w": 2.0, "tx_aperture_m": 0.135, "wavelength_nm": 1064,
        "distance_km": 45000, "rx_aperture_m": 0.135,
        "pointing_accuracy_urad": 1.5, "atmospheric_seeing": "space",
    },
    {
        "id": "llcd_lunar",
        "name": "Lunar Laser Comm Demo (LLCD)",
        "description": "NASA LLCD — Moon to Earth optical link, record 622 Mbps",
        "tx_power_w": 0.5, "tx_aperture_m": 0.10, "wavelength_nm": 1550,
        "distance_km": 384400, "rx_aperture_m": 0.40,
        "pointing_accuracy_urad": 3.0, "atmospheric_seeing": "good",
    },
    {
        "id": "mars_optical",
        "name": "Mars Optical Comm",
        "description": "Hypothetical Mars-Earth laser downlink at closest approach",
        "tx_power_w": 4.0, "tx_aperture_m": 0.22, "wavelength_nm": 1550,
        "distance_km": 55760000, "rx_aperture_m": 1.0,
        "pointing_accuracy_urad": 0.5, "atmospheric_seeing": "good",
    },
    {
        "id": "leo_crosslink",
        "name": "LEO Inter-Satellite Crosslink",
        "description": "Starlink-style laser inter-satellite link at 1550nm",
        "tx_power_w": 1.0, "tx_aperture_m": 0.05, "wavelength_nm": 1550,
        "distance_km": 5000, "rx_aperture_m": 0.05,
        "pointing_accuracy_urad": 5.0, "atmospheric_seeing": "space",
    },
    {
        "id": "geo_ground",
        "name": "GEO to Ground Station",
        "description": "Geostationary satellite optical downlink to ground telescope",
        "tx_power_w": 1.0, "tx_aperture_m": 0.15, "wavelength_nm": 1550,
        "distance_km": 36000, "rx_aperture_m": 1.0,
        "pointing_accuracy_urad": 2.0, "atmospheric_seeing": "moderate",
    },
]

# ── Atmospheric seeing profiles ──────────────────────────────────────

SEEING_PROFILES = {
    "space": {"name": "Space (No atmosphere)", "transmission": 1.0, "turbulence_loss_db": 0.0, "scintillation_loss_db": 0.0},
    "excellent": {"name": "Excellent (mountain observatory)", "transmission": 0.85, "turbulence_loss_db": 1.0, "scintillation_loss_db": 0.5},
    "good": {"name": "Good (clear night)", "transmission": 0.75, "turbulence_loss_db": 2.0, "scintillation_loss_db": 1.0},
    "moderate": {"name": "Moderate (typical clear)", "transmission": 0.60, "turbulence_loss_db": 3.5, "scintillation_loss_db": 2.0},
    "poor": {"name": "Poor (hazy/turbulent)", "transmission": 0.35, "turbulence_loss_db": 6.0, "scintillation_loss_db": 4.0},
}


# ── Core calculations ─────────────────────────────────────────────────

def calculate_optical_link(
    tx_power_w: float = 0.5,
    tx_aperture_m: float = 0.108,
    wavelength_nm: float = 1550.0,
    distance_km: float = 36000.0,
    rx_aperture_m: float = 0.108,
    pointing_accuracy_urad: float = 2.0,
    atmospheric_seeing: str = "good",
    preset: str | None = None,
) -> dict:
    """Calculate complete optical communication link budget."""

    if preset:
        p = next((pr for pr in PRESETS if pr["id"] == preset), None)
        if p:
            return calculate_optical_link(
                tx_power_w=p["tx_power_w"],
                tx_aperture_m=p["tx_aperture_m"],
                wavelength_nm=p["wavelength_nm"],
                distance_km=p["distance_km"],
                rx_aperture_m=p["rx_aperture_m"],
                pointing_accuracy_urad=p["pointing_accuracy_urad"],
                atmospheric_seeing=p["atmospheric_seeing"],
            )
        return {"error": f"Unknown preset: {preset}"}

    wavelength_m = wavelength_nm * 1e-9
    distance_m = distance_km * 1e3
    pointing_rad = pointing_accuracy_urad * 1e-6
    freq_hz = C / wavelength_m

    if distance_m <= 0:
        return {"error": "Distance must be positive"}
    if tx_aperture_m <= 0 or rx_aperture_m <= 0:
        return {"error": "Aperture diameters must be positive"}

    # ── Beam divergence (diffraction-limited half-angle) ──
    beam_divergence_rad = 1.22 * wavelength_m / tx_aperture_m
    beam_divergence_urad = beam_divergence_rad * 1e6

    # ── Beam footprint at distance ──
    beam_footprint_m = 2 * beam_divergence_rad * distance_m
    beam_footprint_km = beam_footprint_m / 1e3

    # ── Transmit gain (diffraction-limited antenna) ──
    tx_gain = (math.pi * tx_aperture_m / wavelength_m) ** 2
    tx_gain_db = 10 * math.log10(tx_gain) if tx_gain > 0 else 0

    # ── Receive gain ──
    rx_area = math.pi * (rx_aperture_m / 2) ** 2
    rx_gain = (math.pi * rx_aperture_m / wavelength_m) ** 2
    rx_gain_db = 10 * math.log10(rx_gain) if rx_gain > 0 else 0

    # ── Free space path loss ──
    fspl = (4 * math.pi * distance_m / wavelength_m) ** 2
    fspl_db = 10 * math.log10(fspl)

    # ── Pointing loss ──
    # Strehl-like pointing loss: exp(-(theta/divergence)^2)
    pointing_ratio = pointing_rad / beam_divergence_rad if beam_divergence_rad > 0 else 0
    pointing_loss_factor = math.exp(-(pointing_ratio ** 2))
    pointing_loss_db = -10 * math.log10(pointing_loss_factor) if pointing_loss_factor > 0 else 30

    # ── Atmospheric effects ──
    seeing = SEEING_PROFILES.get(atmospheric_seeing, SEEING_PROFILES["good"])
    atm_transmission = seeing["transmission"]
    atm_transmission_db = 10 * math.log10(atm_transmission) if atm_transmission > 0 else -30
    turbulence_loss_db = seeing["turbulence_loss_db"]
    scintillation_loss_db = seeing["scintillation_loss_db"]

    # ── Received power ──
    tx_power_dbw = 10 * math.log10(tx_power_w)
    received_power_dbw = (
        tx_power_dbw + tx_gain_db + rx_gain_db
        - fspl_db - pointing_loss_db
        + atm_transmission_db - turbulence_loss_db - scintillation_loss_db
    )
    received_power_w = 10 ** (received_power_dbw / 10)

    # ── Photon rate ──
    photon_energy = H_PLANCK * freq_hz
    photons_per_second = received_power_w / photon_energy if photon_energy > 0 else 0

    # ── Achievable data rate ──
    # Using PPM-16 with 1 photon/bit sensitivity + 6 dB margin
    sensitivity_photons_per_bit = 5  # typical for PPM-16 with APD
    achievable_bps = photons_per_second / sensitivity_photons_per_bit if sensitivity_photons_per_bit > 0 else 0

    # ── Format data rate ──
    if achievable_bps >= 1e9:
        data_rate_display = f"{achievable_bps / 1e9:.2f} Gbps"
    elif achievable_bps >= 1e6:
        data_rate_display = f"{achievable_bps / 1e6:.2f} Mbps"
    elif achievable_bps >= 1e3:
        data_rate_display = f"{achievable_bps / 1e3:.2f} kbps"
    else:
        data_rate_display = f"{achievable_bps:.1f} bps"

    # ── Signal travel time ──
    travel_time_s = distance_m / C

    # ── Total link losses ──
    total_loss_db = fspl_db + pointing_loss_db - atm_transmission_db + turbulence_loss_db + scintillation_loss_db

    # ── Link feasibility ──
    # Link is feasible if received power is enough for at least 1 kbps
    link_feasible = achievable_bps >= 1000
    margin_db = received_power_dbw - (-50)  # reference: -50 dBW as minimum usable

    return {
        "link_feasible": link_feasible,
        "status": "LINK FEASIBLE" if link_feasible else "LINK NOT FEASIBLE",
        "recommendation": _get_recommendation(achievable_bps, margin_db),

        # Beam
        "beam_divergence_urad": round(beam_divergence_urad, 2),
        "beam_footprint_km": round(beam_footprint_km, 3),

        # Gains
        "tx_gain_db": round(tx_gain_db, 2),
        "rx_gain_db": round(rx_gain_db, 2),
        "tx_power_dbw": round(tx_power_dbw, 2),

        # Losses
        "fspl_db": round(fspl_db, 2),
        "pointing_loss_db": round(pointing_loss_db, 2),
        "atmospheric_transmission_db": round(atm_transmission_db, 2),
        "turbulence_loss_db": round(turbulence_loss_db, 2),
        "scintillation_loss_db": round(scintillation_loss_db, 2),
        "total_loss_db": round(total_loss_db, 2),

        # Received
        "received_power_dbw": round(received_power_dbw, 2),
        "received_power_w": received_power_w,

        # Performance
        "photons_per_second": round(photons_per_second, 0),
        "achievable_data_rate_bps": round(achievable_bps, 0),
        "data_rate_display": data_rate_display,
        "margin_db": round(margin_db, 2),

        # Path
        "signal_travel_time_s": round(travel_time_s, 4),
        "signal_travel_time_display": _format_travel_time(travel_time_s),
        "wavelength_nm": wavelength_nm,
        "frequency_thz": round(freq_hz / 1e12, 2),

        # Atmospheric
        "atmospheric_seeing": seeing["name"],

        # Input echo
        "inputs": {
            "tx_power_w": tx_power_w,
            "tx_aperture_m": tx_aperture_m,
            "wavelength_nm": wavelength_nm,
            "distance_km": distance_km,
            "rx_aperture_m": rx_aperture_m,
            "pointing_accuracy_urad": pointing_accuracy_urad,
            "atmospheric_seeing": atmospheric_seeing,
        },
    }


def _get_recommendation(data_rate: float, margin_db: float) -> str:
    if data_rate >= 1e9:
        return "Excellent optical link. Multi-Gbps throughput achievable — suitable for high-resolution imaging and video relay."
    elif data_rate >= 100e6:
        return "Strong optical link with hundreds of Mbps throughput. Good for science data relay and real-time telemetry."
    elif data_rate >= 1e6:
        return "Viable optical link in Mbps range. Adequate for most telemetry and moderate data volumes."
    elif data_rate >= 1e3:
        return "Marginal optical link. Consider larger apertures, higher TX power, or reduced atmospheric path."
    else:
        return "Link not viable at useful data rates. Major improvements needed: larger optics, higher power, or shorter path."


def _format_travel_time(seconds: float) -> str:
    if seconds < 0.001:
        return f"{seconds * 1e6:.0f} us"
    if seconds < 1:
        return f"{seconds * 1000:.1f} ms"
    if seconds < 60:
        return f"{seconds:.1f} s"
    if seconds < 3600:
        return f"{seconds / 60:.1f} min"
    return f"{seconds / 3600:.1f} hours"


# ── Entry points ──────────────────────────────────────────────────────

def get_presets() -> dict:
    """Return preset optical link scenarios and seeing profiles."""
    return {
        "presets": PRESETS,
        "seeing_profiles": SEEING_PROFILES,
    }


def get_optical_link(
    tx_power_w: float = 0.5,
    tx_aperture_m: float = 0.108,
    wavelength_nm: float = 1550.0,
    distance_km: float = 36000.0,
    rx_aperture_m: float = 0.108,
    pointing_accuracy_urad: float = 2.0,
    atmospheric_seeing: str = "good",
    preset: str | None = None,
) -> dict:
    """Calculate optical link budget from parameters or preset."""
    return calculate_optical_link(
        tx_power_w=tx_power_w,
        tx_aperture_m=tx_aperture_m,
        wavelength_nm=wavelength_nm,
        distance_km=distance_km,
        rx_aperture_m=rx_aperture_m,
        pointing_accuracy_urad=pointing_accuracy_urad,
        atmospheric_seeing=atmospheric_seeing,
        preset=preset,
    )
