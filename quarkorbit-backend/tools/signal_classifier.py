"""
AI Signal Classifier — Classify radio signals by their characteristics.
Includes a database of 40+ known space signal types and AI-powered classification.
"""

import os
import httpx

# ── Signal Database ───────────────────────────────────────────────────

SIGNAL_DATABASE = [
    # Telemetry signals
    {"id": 1, "name": "PCM/PSK Telemetry", "category": "telemetry", "modulation": "BPSK", "bandwidth_khz": 10, "frequency_range": "S-band (2.2 GHz)", "pattern": "Continuous", "source": "LEO satellites", "description": "Standard CCSDS telemetry downlink using phase-shift keying. Most common satellite signal."},
    {"id": 2, "name": "GMSK Telemetry", "category": "telemetry", "modulation": "GMSK", "bandwidth_khz": 25, "frequency_range": "UHF (437 MHz)", "pattern": "Continuous", "source": "CubeSats", "description": "Gaussian Minimum Shift Keying used by amateur and small satellites for efficient spectrum use."},
    {"id": 3, "name": "QPSK High-Rate Telemetry", "category": "telemetry", "modulation": "QPSK", "bandwidth_khz": 5000, "frequency_range": "X-band (8.4 GHz)", "pattern": "Continuous", "source": "Deep space probes", "description": "High-rate science data downlink from planetary missions like MRO and Juno."},
    {"id": 4, "name": "OQPSK Telemetry", "category": "telemetry", "modulation": "OQPSK", "bandwidth_khz": 2000, "frequency_range": "Ka-band (26 GHz)", "pattern": "Continuous", "source": "High-throughput satellites", "description": "Offset QPSK used for high data rate links with reduced spectral regrowth."},
    {"id": 5, "name": "FM/PM Analog Telemetry", "category": "telemetry", "modulation": "FM", "bandwidth_khz": 50, "frequency_range": "VHF (136 MHz)", "pattern": "Continuous", "source": "Legacy weather sats", "description": "Analog frequency modulation used by NOAA APT weather satellite imagery."},

    # Beacon signals
    {"id": 6, "name": "CW Beacon", "category": "beacon", "modulation": "CW", "bandwidth_khz": 0.1, "frequency_range": "UHF (435 MHz)", "pattern": "Periodic (10s interval)", "source": "CubeSats", "description": "Continuous wave Morse code beacon transmitting satellite ID and basic health data."},
    {"id": 7, "name": "AIS Maritime Beacon", "category": "beacon", "modulation": "GMSK", "bandwidth_khz": 25, "frequency_range": "VHF (162 MHz)", "pattern": "Burst (every 2-10s)", "source": "Ships/AIS satellites", "description": "Automatic Identification System signals from ships, received by LEO AIS satellites."},
    {"id": 8, "name": "EPIRB Distress Beacon", "category": "beacon", "modulation": "PSK", "bandwidth_khz": 3, "frequency_range": "UHF (406 MHz)", "pattern": "Burst (50s interval)", "source": "Emergency beacons", "description": "Emergency Position-Indicating Radio Beacon detected by COSPAS-SARSAT satellites."},
    {"id": 9, "name": "GPS L1 C/A Signal", "category": "beacon", "modulation": "BPSK", "bandwidth_khz": 2046, "frequency_range": "L-band (1575.42 MHz)", "pattern": "Continuous CDMA", "source": "GPS satellites", "description": "GPS coarse/acquisition signal — PRN spread-spectrum navigation beacon."},
    {"id": 10, "name": "Galileo E1 Signal", "category": "beacon", "modulation": "CBOC", "bandwidth_khz": 4092, "frequency_range": "L-band (1575.42 MHz)", "pattern": "Continuous CDMA", "source": "Galileo satellites", "description": "European GNSS navigation signal with BOC modulation for improved accuracy."},

    # Broadcast signals
    {"id": 11, "name": "DVB-S2 TV Broadcast", "category": "broadcast", "modulation": "8PSK/APSK", "bandwidth_khz": 36000, "frequency_range": "Ku-band (12 GHz)", "pattern": "Continuous", "source": "GEO TV satellites", "description": "Digital Video Broadcasting via satellite — carries hundreds of TV channels per transponder."},
    {"id": 12, "name": "Sirius XM Radio", "category": "broadcast", "modulation": "QPSK/TDM", "bandwidth_khz": 12500, "frequency_range": "S-band (2.32 GHz)", "pattern": "Continuous", "source": "GEO/HEO satellites", "description": "Satellite digital audio radio broadcasting from high-orbit satellites."},
    {"id": 13, "name": "NOAA HRPT Weather", "category": "broadcast", "modulation": "QPSK", "bandwidth_khz": 3000, "frequency_range": "L-band (1698 MHz)", "pattern": "Continuous", "source": "NOAA POES satellites", "description": "High Resolution Picture Transmission — digital weather imagery from polar-orbiting satellites."},
    {"id": 14, "name": "Meteor-M LRPT", "category": "broadcast", "modulation": "QPSK", "bandwidth_khz": 150, "frequency_range": "VHF (137.9 MHz)", "pattern": "Continuous", "source": "Russian weather sats", "description": "Low Rate Picture Transmission — digital weather imagery receivable with simple equipment."},
    {"id": 15, "name": "GOES HRIT", "category": "broadcast", "modulation": "BPSK", "bandwidth_khz": 1750, "frequency_range": "L-band (1694 MHz)", "pattern": "Continuous", "source": "GOES GEO sats", "description": "High Rate Information Transmission — full-resolution weather imagery from geostationary orbit."},

    # Radar signals
    {"id": 16, "name": "SAR Imaging Radar", "category": "radar", "modulation": "LFM chirp", "bandwidth_khz": 150000, "frequency_range": "C-band (5.4 GHz)", "pattern": "Pulsed (PRF 1-4 kHz)", "source": "SAR satellites", "description": "Synthetic Aperture Radar with linear frequency modulation chirp for Earth imaging."},
    {"id": 17, "name": "Altimeter Radar", "category": "radar", "modulation": "LFM chirp", "bandwidth_khz": 320000, "frequency_range": "Ku-band (13.6 GHz)", "pattern": "Pulsed (PRF 4 kHz)", "source": "Altimetry satellites", "description": "Radar altimeter measuring sea surface height — used by Jason/Sentinel-6 missions."},
    {"id": 18, "name": "Planetary Radar", "category": "radar", "modulation": "CW/chirp", "bandwidth_khz": 1000, "frequency_range": "S-band (2.38 GHz)", "pattern": "Long pulse (ms)", "source": "Goldstone/Arecibo", "description": "Ground-based planetary radar for asteroid detection and surface mapping."},
    {"id": 19, "name": "Space Debris Radar", "category": "radar", "modulation": "Pulsed CW", "bandwidth_khz": 50000, "frequency_range": "L-band (1.3 GHz)", "pattern": "Pulsed (PRF 300 Hz)", "source": "Ground tracking", "description": "Space surveillance radar tracking orbital debris and cataloging objects."},
    {"id": 20, "name": "Scatterometer", "category": "radar", "modulation": "Pulsed CW", "bandwidth_khz": 500, "frequency_range": "C-band (5.3 GHz)", "pattern": "Pulsed fan beam", "source": "Ocean wind sats", "description": "Radar scatterometer measuring ocean surface wind speed and direction."},

    # Interference signals
    {"id": 21, "name": "Terrestrial RFI", "category": "interference", "modulation": "Various", "bandwidth_khz": 200, "frequency_range": "UHF (various)", "pattern": "Continuous/sporadic", "source": "Ground transmitters", "description": "Radio frequency interference from cell towers, WiFi, or industrial sources in satellite bands."},
    {"id": 22, "name": "Solar Radio Burst", "category": "interference", "modulation": "Broadband noise", "bandwidth_khz": 500000, "frequency_range": "All (wideband)", "pattern": "Burst (minutes-hours)", "source": "Sun", "description": "Solar radio emissions during flares — can overwhelm satellite receivers."},
    {"id": 23, "name": "Cosmic Noise", "category": "interference", "modulation": "White noise", "bandwidth_khz": 0, "frequency_range": "All (below 1 GHz)", "pattern": "Continuous", "source": "Galactic center", "description": "Galactic background noise — increases system noise temperature at low frequencies."},
    {"id": 24, "name": "Jamming Signal", "category": "interference", "modulation": "Swept CW/noise", "bandwidth_khz": 10000, "frequency_range": "Various", "pattern": "Continuous", "source": "Intentional", "description": "Deliberate interference designed to disrupt satellite communications or navigation."},

    # Deep space signals
    {"id": 25, "name": "Voyager Carrier", "category": "deep_space", "modulation": "Residual carrier", "bandwidth_khz": 0.001, "frequency_range": "S/X-band (8.4 GHz)", "pattern": "Continuous", "source": "Voyager 1/2", "description": "Extremely weak carrier signal from 164+ AU — requires DSN 70m antenna to detect."},
    {"id": 26, "name": "New Horizons X-band", "category": "deep_space", "modulation": "BPSK", "bandwidth_khz": 50, "frequency_range": "X-band (8.4 GHz)", "pattern": "Scheduled", "source": "New Horizons", "description": "Deep space downlink from Kuiper Belt — 1-4 kbps at 50+ AU distance."},
    {"id": 27, "name": "JWST Ka-band Downlink", "category": "deep_space", "modulation": "QPSK", "bandwidth_khz": 28000, "frequency_range": "Ka-band (25.9 GHz)", "pattern": "Scheduled", "source": "JWST at L2", "description": "High-rate science data from James Webb Space Telescope at Sun-Earth L2 point."},
    {"id": 28, "name": "Mars Relay UHF", "category": "deep_space", "modulation": "BPSK", "bandwidth_khz": 256, "frequency_range": "UHF (437 MHz)", "pattern": "Contact windows", "source": "Mars rovers", "description": "Proximity link from Mars surface to orbiting relay satellites (MRO, MAVEN)."},
    {"id": 29, "name": "Cassini S-band Carrier", "category": "deep_space", "modulation": "Residual carrier", "bandwidth_khz": 0.01, "frequency_range": "S-band (2.3 GHz)", "pattern": "Continuous", "source": "Saturn orbit (ended)", "description": "Doppler-tracked carrier for radio science at Saturn — gravity and ring occultation studies."},

    # Science signals
    {"id": 30, "name": "Hydrogen Line (21cm)", "category": "science", "modulation": "Natural emission", "bandwidth_khz": 50, "frequency_range": "L-band (1420.405 MHz)", "pattern": "Continuous", "source": "Interstellar hydrogen", "description": "Neutral hydrogen hyperfine transition — fundamental radio astronomy frequency."},
    {"id": 31, "name": "Pulsar Signal", "category": "science", "modulation": "Pulsed emission", "bandwidth_khz": 100000, "frequency_range": "Various (MHz-GHz)", "pattern": "Periodic (ms-s)", "source": "Neutron stars", "description": "Extremely regular periodic signals from rotating neutron stars — natural cosmic clocks."},
    {"id": 32, "name": "FRB (Fast Radio Burst)", "category": "science", "modulation": "Dispersed burst", "bandwidth_khz": 400000, "frequency_range": "L-band (1.4 GHz)", "pattern": "Single burst (ms)", "source": "Extragalactic", "description": "Mysterious millisecond radio bursts from distant galaxies — origin still debated."},
    {"id": 33, "name": "Quasar Radio Emission", "category": "science", "modulation": "Broadband continuum", "bandwidth_khz": 1000000, "frequency_range": "Multi-band", "pattern": "Continuous (variable)", "source": "Active galaxies", "description": "Radio emission from supermassive black hole jets — used as astrometric reference points."},
    {"id": 34, "name": "Jupiter Decametric", "category": "science", "modulation": "Burst emission", "bandwidth_khz": 10000, "frequency_range": "HF (10-40 MHz)", "pattern": "Burst (Io-related)", "source": "Jupiter", "description": "Powerful radio bursts from Jupiter's magnetosphere, modulated by Io's orbital position."},

    # Communication signals
    {"id": 35, "name": "TDMA Satellite Phone", "category": "communication", "modulation": "QPSK/TDMA", "bandwidth_khz": 200, "frequency_range": "L-band (1.6 GHz)", "pattern": "Burst (frame-based)", "source": "Iridium/Thuraya", "description": "Mobile satellite telephone signal using time-division multiple access."},
    {"id": 36, "name": "VSAT Data Link", "category": "communication", "modulation": "DVB-S2", "bandwidth_khz": 500, "frequency_range": "Ku-band (14 GHz)", "pattern": "Continuous", "source": "VSAT terminals", "description": "Very Small Aperture Terminal data link for enterprise connectivity via GEO satellite."},
    {"id": 37, "name": "Starlink User Beam", "category": "communication", "modulation": "OFDM", "bandwidth_khz": 240000, "frequency_range": "Ku/Ka-band (12 GHz)", "pattern": "Continuous", "source": "Starlink LEO", "description": "Wideband OFDM user beam from Starlink satellites using phased array antennas."},
    {"id": 38, "name": "Inter-Satellite Laser", "category": "communication", "modulation": "OOK/DPSK", "bandwidth_khz": 10000000, "frequency_range": "Optical (1550nm)", "pattern": "Continuous", "source": "LEO crosslinks", "description": "Optical inter-satellite link using laser modulation for Gbps backbone connectivity."},
    {"id": 39, "name": "Military MILSTAR", "category": "communication", "modulation": "FH-DSSS", "bandwidth_khz": 200, "frequency_range": "EHF (44 GHz)", "pattern": "Spread spectrum", "source": "AEHF satellites", "description": "Anti-jam military satellite communications using frequency hopping and direct-sequence spread spectrum."},
    {"id": 40, "name": "Cospas-Sarsat MEOSAR", "category": "communication", "modulation": "BPSK", "bandwidth_khz": 50, "frequency_range": "UHF (406 MHz)", "pattern": "Burst", "source": "SAR payloads", "description": "Search and rescue signal relay via GNSS satellite payloads — near real-time distress alerting."},
    {"id": 41, "name": "EDRS Optical Relay", "category": "communication", "modulation": "BPSK", "bandwidth_khz": 1800000, "frequency_range": "Optical (1064nm)", "pattern": "Scheduled links", "source": "EDRS GEO", "description": "ESA European Data Relay System — optical inter-orbit link at 1.8 Gbps."},
    {"id": 42, "name": "Tracking & Command", "category": "communication", "modulation": "PSK/FSK", "bandwidth_khz": 5, "frequency_range": "S-band (2.1 GHz)", "pattern": "On-demand", "source": "Ground stations", "description": "Satellite command uplink and ranging signal for orbit determination and spacecraft control."},
]

CATEGORIES = {
    "telemetry": "Satellite telemetry and housekeeping data downlinks",
    "beacon": "Navigation, identification, and emergency beacon signals",
    "broadcast": "TV, radio, and weather imagery broadcast signals",
    "radar": "Active radar signals for imaging, altimetry, and tracking",
    "interference": "Interference sources including solar, terrestrial, and intentional",
    "deep_space": "Signals from deep space probes and interplanetary missions",
    "science": "Natural radio signals observed by radio telescopes",
    "communication": "Two-way communication links and data relay systems",
}


# ── Database access ───────────────────────────────────────────────────

def get_signal_database(category: str = "all") -> dict:
    """Return signal database, optionally filtered by category."""
    if category == "all":
        signals = SIGNAL_DATABASE
    else:
        signals = [s for s in SIGNAL_DATABASE if s["category"] == category]

    return {
        "signals": signals,
        "total": len(signals),
        "category": category,
        "categories": CATEGORIES,
    }


# ── AI Classification ────────────────────────────────────────────────

async def classify_signal(description: str) -> dict:
    """Use AI to classify a radio signal based on its description."""
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return _fallback_classify(description)

    # Build signal DB context
    db_summary = "\n".join(
        f"- {s['name']}: {s['modulation']}, {s['bandwidth_khz']}kHz, {s['frequency_range']}, {s['pattern']}, {s['category']}"
        for s in SIGNAL_DATABASE
    )

    prompt = f"""You are a radio signal classification expert for space communications. Analyze the following signal description and classify it.

Signal Description: "{description}"

Known signal types in our database:
{db_summary}

Respond with a JSON object:
{{
  "signal_type": "best matching signal type name from database or new type",
  "category": "telemetry|beacon|broadcast|radar|interference|deep_space|science|communication",
  "confidence_pct": number 0-100,
  "likely_source": "what is likely transmitting this signal",
  "protocol": "identified or likely protocol",
  "modulation": "detected modulation type",
  "analysis": "2-3 sentence technical analysis",
  "similar_signals": ["list of 2-3 similar known signal names from database"],
  "frequency_estimate": "estimated frequency band",
  "interesting_fact": "one interesting fact about this type of signal"
}}"""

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
                    "max_tokens": 500,
                    "temperature": 0.3,
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"].strip()
            if content.startswith("```"):
                content = content.split("\n", 1)[1].rsplit("```", 1)[0].strip()
            result = json.loads(content)
            result["query"] = description
            result["method"] = "ai"
            return result
    except Exception as e:
        print(f"[signal_classifier] AI classify failed: {e}")
        return _fallback_classify(description)


def _fallback_classify(description: str) -> dict:
    """Simple keyword-based classification fallback."""
    desc_lower = description.lower()

    # Score each signal by keyword match
    best_match = None
    best_score = 0

    for sig in SIGNAL_DATABASE:
        score = 0
        check_fields = f"{sig['name']} {sig['description']} {sig['modulation']} {sig['category']} {sig['source']}".lower()
        words = desc_lower.split()
        for word in words:
            if len(word) > 2 and word in check_fields:
                score += 1
        if score > best_score:
            best_score = score
            best_match = sig

    if best_match and best_score > 0:
        confidence = min(best_score * 20, 85)
        return {
            "signal_type": best_match["name"],
            "category": best_match["category"],
            "confidence_pct": confidence,
            "likely_source": best_match["source"],
            "protocol": "Unknown",
            "modulation": best_match["modulation"],
            "analysis": f"Keyword match identified this as likely {best_match['name']}. {best_match['description']}",
            "similar_signals": [s["name"] for s in SIGNAL_DATABASE if s["category"] == best_match["category"] and s["id"] != best_match["id"]][:3],
            "frequency_estimate": best_match["frequency_range"],
            "interesting_fact": "AI classification unavailable — using keyword matching.",
            "query": description,
            "method": "keyword_fallback",
        }

    return {
        "signal_type": "Unknown Signal",
        "category": "interference",
        "confidence_pct": 10,
        "likely_source": "Unknown",
        "protocol": "Unknown",
        "modulation": "Unknown",
        "analysis": "Could not classify the signal from the description provided. Try including modulation type, frequency, bandwidth, or signal pattern.",
        "similar_signals": [],
        "frequency_estimate": "Unknown",
        "interesting_fact": "There are over 40 common space signal types across 8 categories.",
        "query": description,
        "method": "no_match",
    }
