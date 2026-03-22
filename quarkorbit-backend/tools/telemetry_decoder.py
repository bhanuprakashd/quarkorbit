"""
Satellite Telemetry Decoder — Reference database of satellite beacon frequencies,
modulation types, data formats, and telemetry protocols.
No external APIs — curated database of 30+ satellites.
"""

# ── Protocol Database ─────────────────────────────────────────────────

PROTOCOLS = {
    "ax25": {
        "name": "AX.25",
        "full_name": "Amateur X.25 Packet Radio Protocol",
        "description": "The most widely used amateur satellite data protocol. Based on X.25 packet switching, adapted for radio. Uses HDLC framing with NRZI encoding.",
        "layer": "Data Link (Layer 2)",
        "frame_structure": ["Flag (0x7E)", "Address (14 bytes)", "Control (1-2 bytes)", "PID (1 byte)", "Info (1-256 bytes)", "FCS (2 bytes)", "Flag (0x7E)"],
        "modulation": ["AFSK 1200 baud", "FSK 9600 baud", "GMSK 9600 baud"],
        "typical_use": "Amateur satellites, CubeSats, ISS APRS",
        "data_rates": "1200 bps (AFSK), 9600 bps (FSK/GMSK)",
        "error_detection": "CRC-16 (FCS field)",
        "addressing": "Callsign-based (6 chars + SSID)",
    },
    "ccsds": {
        "name": "CCSDS",
        "full_name": "Consultative Committee for Space Data Systems",
        "description": "International standard for space communication. Used by NASA, ESA, JAXA, and most professional missions. Defines packet structure, telemetry, telecommand, and file delivery.",
        "layer": "All layers (complete protocol stack)",
        "frame_structure": ["Sync Marker (4 bytes)", "Version", "Spacecraft ID", "Virtual Channel", "Frame Counter", "Data Field", "CRC/RS Check"],
        "modulation": ["BPSK", "QPSK", "8PSK", "OQPSK", "GMSK"],
        "typical_use": "NASA missions, ESA missions, deep space probes",
        "data_rates": "10 bps (Voyager) to 800 Mbps (LCRD)",
        "error_detection": "Reed-Solomon, LDPC, Turbo codes, Convolutional",
        "addressing": "Spacecraft ID + Virtual Channel ID",
    },
    "cubesat_space_protocol": {
        "name": "CSP",
        "full_name": "CubeSat Space Protocol",
        "description": "Lightweight network protocol designed for CubeSats. Small header overhead, supports routing between subsystems. Originally developed at Aalborg University.",
        "layer": "Network (Layer 3)",
        "frame_structure": ["Priority (2 bits)", "Source (5 bits)", "Destination (5 bits)", "Dest Port (6 bits)", "Src Port (6 bits)", "Flags (8 bits)", "Data"],
        "modulation": ["FSK", "GMSK", "GFSK"],
        "typical_use": "CubeSats, small satellites, educational missions",
        "data_rates": "1200 - 115200 bps",
        "error_detection": "CRC-32, HMAC",
        "addressing": "5-bit node addresses (0-31)",
    },
    "morse_cw": {
        "name": "Morse/CW",
        "full_name": "Continuous Wave Morse Code",
        "description": "Oldest and simplest satellite beacon format. Used for satellite identification and basic telemetry. Extremely robust — can be decoded by ear with minimal equipment.",
        "layer": "Physical / Application",
        "frame_structure": ["Callsign", "Telemetry values (encoded as numbers/letters)"],
        "modulation": ["CW (On-Off Keying)"],
        "typical_use": "Satellite ID beacons, emergency beacons, amateur sats",
        "data_rates": "5-20 WPM (~1-4 bps effective)",
        "error_detection": "None (human ear is the decoder)",
        "addressing": "Callsign identification",
    },
    "sstv": {
        "name": "SSTV",
        "full_name": "Slow-Scan Television",
        "description": "Analog image transmission protocol used by ISS and amateur satellites. Transmits still images over narrow bandwidth audio channels.",
        "layer": "Application",
        "frame_structure": ["VIS code (mode ID)", "Scan lines (color encoded as audio tones)"],
        "modulation": ["FM audio subcarrier"],
        "typical_use": "ISS SSTV events, amateur satellites",
        "data_rates": "~36-120 seconds per image",
        "error_detection": "None (visual inspection)",
        "addressing": "Broadcast",
    },
    "aprs": {
        "name": "APRS",
        "full_name": "Automatic Packet Reporting System",
        "description": "Position reporting and messaging system used on ISS digipeater. Runs over AX.25. Ham radio operators can be digipeated through ISS.",
        "layer": "Application (over AX.25)",
        "frame_structure": ["AX.25 frame with APRS data type indicator", "Position/Message/Telemetry payload"],
        "modulation": ["AFSK 1200 baud"],
        "typical_use": "ISS digipeater, position reporting",
        "data_rates": "1200 bps",
        "error_detection": "AX.25 FCS",
        "addressing": "Callsign-based",
    },
    "lora": {
        "name": "LoRa",
        "full_name": "Long Range Modulation",
        "description": "Spread-spectrum modulation increasingly used on CubeSats for IoT-from-space applications. Excellent sensitivity at very low data rates.",
        "layer": "Physical",
        "frame_structure": ["Preamble", "Sync Word", "Header", "Payload", "CRC"],
        "modulation": ["CSS (Chirp Spread Spectrum)"],
        "typical_use": "IoT CubeSats, Lacuna Space, Swarm",
        "data_rates": "300 bps - 50 kbps",
        "error_detection": "CRC, Forward Error Correction (CR 4/5 to 4/8)",
        "addressing": "Device Address",
    },
}

# ── Satellite Beacon Database ─────────────────────────────────────────

SATELLITES = [
    # === ISS ===
    {"name": "ISS", "norad_id": 25544, "category": "crewed",
     "beacons": [
         {"frequency_mhz": 145.800, "mode": "FM/AFSK", "protocol": "APRS Digipeater", "status": "active", "callsign": "RS0ISS"},
         {"frequency_mhz": 437.800, "mode": "FM", "protocol": "Voice repeater", "status": "active", "callsign": "NA1SS"},
         {"frequency_mhz": 145.825, "mode": "AFSK 1200", "protocol": "AX.25 Packet", "status": "active", "callsign": "RS0ISS-11"},
     ],
     "description": "International Space Station — multiple amateur radio systems including APRS digipeater, voice repeater, and SSTV events."},

    # === NOAA Weather Satellites ===
    {"name": "NOAA 15", "norad_id": 25338, "category": "weather",
     "beacons": [
         {"frequency_mhz": 137.620, "mode": "APT", "protocol": "Analog Picture Transmission", "status": "active", "callsign": ""},
         {"frequency_mhz": 1702.5, "mode": "HRPT", "protocol": "High Resolution Picture Transmission", "status": "active", "callsign": ""},
     ],
     "description": "NOAA polar-orbiting weather satellite. APT signal can be received with simple SDR + antenna setup."},

    {"name": "NOAA 18", "norad_id": 28654, "category": "weather",
     "beacons": [
         {"frequency_mhz": 137.9125, "mode": "APT", "protocol": "Analog Picture Transmission", "status": "active", "callsign": ""},
         {"frequency_mhz": 1707.0, "mode": "HRPT", "protocol": "HRPT", "status": "active", "callsign": ""},
     ],
     "description": "NOAA polar-orbiting weather satellite with APT and HRPT downlinks."},

    {"name": "NOAA 19", "norad_id": 33591, "category": "weather",
     "beacons": [
         {"frequency_mhz": 137.100, "mode": "APT", "protocol": "Analog Picture Transmission", "status": "active", "callsign": ""},
         {"frequency_mhz": 1698.0, "mode": "HRPT", "protocol": "HRPT", "status": "active", "callsign": ""},
     ],
     "description": "Last of NOAA POES series. Popular target for amateur satellite image reception."},

    # === Meteor Weather Satellites ===
    {"name": "Meteor-M N2-3", "norad_id": 57166, "category": "weather",
     "beacons": [
         {"frequency_mhz": 137.900, "mode": "LRPT", "protocol": "Low Rate Picture Transmission", "status": "active", "callsign": ""},
     ],
     "description": "Russian polar-orbiting weather satellite with digital LRPT downlink. Better resolution than NOAA APT."},

    # === Amateur Satellites ===
    {"name": "FalconSAT-3", "norad_id": 30776, "category": "amateur",
     "beacons": [
         {"frequency_mhz": 435.103, "mode": "FSK 9600", "protocol": "AX.25", "status": "active", "callsign": "FALCN-3"},
     ],
     "description": "US Air Force Academy CubeSat. One of the longest-operating CubeSats."},

    {"name": "CAS-5A (FO-118)", "norad_id": 54684, "category": "amateur",
     "beacons": [
         {"frequency_mhz": 435.645, "mode": "CW", "protocol": "Morse beacon", "status": "active", "callsign": "BJ1SK"},
         {"frequency_mhz": 435.575, "mode": "USB", "protocol": "Linear transponder", "status": "active", "callsign": ""},
     ],
     "description": "Chinese amateur radio satellite with CW beacon and linear transponder."},

    {"name": "TEVEL (1-8)", "norad_id": 55073, "category": "amateur",
     "beacons": [
         {"frequency_mhz": 436.400, "mode": "FM/BPSK", "protocol": "FM transponder + BPSK beacon", "status": "active", "callsign": "4X4HSC"},
     ],
     "description": "Israeli amateur radio CubeSat constellation for educational outreach."},

    {"name": "PO-101 (Diwata-2B)", "norad_id": 43678, "category": "amateur",
     "beacons": [
         {"frequency_mhz": 145.900, "mode": "FM", "protocol": "Voice repeater", "status": "active", "callsign": "DU9JKA"},
     ],
     "description": "Philippine microsatellite with amateur FM repeater."},

    {"name": "SO-50 (SaudiSat-1C)", "norad_id": 27607, "category": "amateur",
     "beacons": [
         {"frequency_mhz": 436.795, "mode": "FM", "protocol": "FM repeater", "status": "active", "callsign": ""},
     ],
     "description": "Saudi Arabian amateur FM repeater satellite. One of the most used FM sats."},

    {"name": "AO-91 (Fox-1B)", "norad_id": 43017, "category": "amateur",
     "beacons": [
         {"frequency_mhz": 145.960, "mode": "FM", "protocol": "FM repeater", "status": "active", "callsign": ""},
         {"frequency_mhz": 435.250, "mode": "DUV", "protocol": "Data Under Voice telemetry", "status": "active", "callsign": ""},
     ],
     "description": "AMSAT Fox-1B with FM voice repeater and telemetry system."},

    {"name": "IO-117 (GreenCube)", "norad_id": 53106, "category": "amateur",
     "beacons": [
         {"frequency_mhz": 435.310, "mode": "FSK 9600", "protocol": "Digipeater", "status": "active", "callsign": "S52LM"},
     ],
     "description": "Italian CubeSat with 9600 baud digipeater. Experiments with plants in microgravity."},

    # === CubeSats ===
    {"name": "OreSat0", "norad_id": 55582, "category": "cubesat",
     "beacons": [
         {"frequency_mhz": 436.500, "mode": "GMSK 9600", "protocol": "AX.25 / CSP", "status": "active", "callsign": "KJ7SAT"},
     ],
     "description": "Portland State University open-source CubeSat. Fully open hardware and software."},

    {"name": "MESAT-1", "norad_id": 55577, "category": "cubesat",
     "beacons": [
         {"frequency_mhz": 435.800, "mode": "FSK 9600", "protocol": "AX.25", "status": "active", "callsign": "WA7JRC"},
     ],
     "description": "Maine CubeSat for Earth observation and STEM education."},

    {"name": "PicoBus CubeSats", "norad_id": 0, "category": "cubesat",
     "beacons": [
         {"frequency_mhz": 437.375, "mode": "GMSK 9600", "protocol": "CSP", "status": "various", "callsign": "various"},
     ],
     "description": "Collection of PocketQube and CubeSat deployers with various student payloads."},

    {"name": "SatNOGS DB Reference", "norad_id": 0, "category": "cubesat",
     "beacons": [
         {"frequency_mhz": 435.0, "mode": "Various", "protocol": "Various", "status": "reference", "callsign": ""},
     ],
     "description": "SatNOGS database contains 1000+ satellite entries with beacon frequencies and telemetry formats."},

    # === Deep Space ===
    {"name": "Voyager 1", "norad_id": 0, "category": "deep_space",
     "beacons": [
         {"frequency_mhz": 8420.43, "mode": "PM/Coherent", "protocol": "CCSDS", "status": "active", "callsign": ""},
     ],
     "description": "Farthest human-made object at ~164 AU. Communicates at 160 bps via X-band to DSN 70m antennas."},

    {"name": "Voyager 2", "norad_id": 0, "category": "deep_space",
     "beacons": [
         {"frequency_mhz": 8420.43, "mode": "PM/Coherent", "protocol": "CCSDS", "status": "active", "callsign": ""},
     ],
     "description": "Only spacecraft to visit Uranus and Neptune. Communicating from ~137 AU."},

    {"name": "New Horizons", "norad_id": 0, "category": "deep_space",
     "beacons": [
         {"frequency_mhz": 8437.895, "mode": "BPSK", "protocol": "CCSDS", "status": "active", "callsign": ""},
     ],
     "description": "Pluto flyby mission now in Kuiper Belt. X-band downlink at ~1 kbps."},

    {"name": "James Webb Space Telescope", "norad_id": 50463, "category": "deep_space",
     "beacons": [
         {"frequency_mhz": 25900, "mode": "OQPSK", "protocol": "CCSDS", "status": "active", "callsign": ""},
     ],
     "description": "Orbiting L2 point at 1.5M km. Ka-band downlink at up to 28 Mbps to DSN."},

    {"name": "Mars Reconnaissance Orbiter", "norad_id": 0, "category": "deep_space",
     "beacons": [
         {"frequency_mhz": 8439.444, "mode": "BPSK/QPSK", "protocol": "CCSDS", "status": "active", "callsign": ""},
     ],
     "description": "Mars orbiter with highest data rate from Mars: up to 6 Mbps via X-band HGA."},

    {"name": "Perseverance Rover", "norad_id": 0, "category": "deep_space",
     "beacons": [
         {"frequency_mhz": 8395.0, "mode": "BPSK", "protocol": "CCSDS via relay", "status": "active", "callsign": ""},
         {"frequency_mhz": 401.585625, "mode": "BPSK", "protocol": "Proximity-1 (UHF relay to orbiters)", "status": "active", "callsign": ""},
     ],
     "description": "Mars surface rover. Uses UHF relay through Mars orbiters and direct X-band to Earth."},

    # === Navigation Satellites ===
    {"name": "GPS III", "norad_id": 0, "category": "navigation",
     "beacons": [
         {"frequency_mhz": 1575.42, "mode": "BPSK/BOC", "protocol": "L1 C/A + L1C", "status": "active", "callsign": ""},
         {"frequency_mhz": 1227.60, "mode": "BPSK", "protocol": "L2C", "status": "active", "callsign": ""},
         {"frequency_mhz": 1176.45, "mode": "BOC", "protocol": "L5", "status": "active", "callsign": ""},
     ],
     "description": "US Global Positioning System III constellation. Broadcasts on L1, L2, and L5 frequencies."},

    {"name": "Galileo", "norad_id": 0, "category": "navigation",
     "beacons": [
         {"frequency_mhz": 1575.42, "mode": "CBOC", "protocol": "E1 Open Service", "status": "active", "callsign": ""},
         {"frequency_mhz": 1191.795, "mode": "AltBOC", "protocol": "E5", "status": "active", "callsign": ""},
     ],
     "description": "European GNSS constellation. 30 satellites in MEO at 23,222 km altitude."},

    # === Commercial ===
    {"name": "Starlink", "norad_id": 0, "category": "commercial",
     "beacons": [
         {"frequency_mhz": 12000, "mode": "OFDM", "protocol": "Proprietary", "status": "active", "callsign": ""},
         {"frequency_mhz": 14000, "mode": "OFDM", "protocol": "Proprietary (uplink)", "status": "active", "callsign": ""},
     ],
     "description": "SpaceX broadband constellation. 6000+ satellites in LEO at 550 km. Ku/Ka-band."},

    {"name": "Iridium NEXT", "norad_id": 0, "category": "commercial",
     "beacons": [
         {"frequency_mhz": 1616.0, "mode": "QPSK TDMA", "protocol": "Iridium Burst", "status": "active", "callsign": ""},
     ],
     "description": "66-satellite L-band constellation for global voice and data. Crosslinked mesh network."},

    # === Scientific ===
    {"name": "GOES-18", "norad_id": 51850, "category": "weather",
     "beacons": [
         {"frequency_mhz": 1694.1, "mode": "BPSK", "protocol": "HRIT/EMWIN", "status": "active", "callsign": ""},
         {"frequency_mhz": 1681.0, "mode": "BPSK", "protocol": "GRB (full disk imagery)", "status": "active", "callsign": ""},
     ],
     "description": "NOAA geostationary weather satellite. GRB provides full-disk Earth imagery at 0.5 km resolution."},

    {"name": "Hubble Space Telescope", "norad_id": 20580, "category": "scientific",
     "beacons": [
         {"frequency_mhz": 2255.5, "mode": "BPSK", "protocol": "CCSDS via TDRSS relay", "status": "active", "callsign": ""},
     ],
     "description": "Iconic space telescope in LEO. Relays data through TDRSS at S-band and Ku-band."},

    {"name": "PACE (Plankton Aerosol Cloud ocean Ecosystem)", "norad_id": 58934, "category": "scientific",
     "beacons": [
         {"frequency_mhz": 8200, "mode": "OQPSK", "protocol": "CCSDS", "status": "active", "callsign": ""},
     ],
     "description": "NASA ocean-observing satellite launched Feb 2024. X-band science data downlink."},

    {"name": "SWOT", "norad_id": 54754, "category": "scientific",
     "beacons": [
         {"frequency_mhz": 8200, "mode": "QPSK", "protocol": "CCSDS", "status": "active", "callsign": ""},
         {"frequency_mhz": 35750, "mode": "Ka-band SAR", "protocol": "KaRIn interferometer", "status": "active", "callsign": ""},
     ],
     "description": "Surface Water and Ocean Topography satellite. Ka-band SAR interferometer maps Earth's water."},
]

CATEGORIES = {
    "all": "All Satellites",
    "amateur": "Amateur Radio",
    "weather": "Weather Satellites",
    "cubesat": "CubeSats",
    "deep_space": "Deep Space Probes",
    "navigation": "Navigation (GNSS)",
    "commercial": "Commercial",
    "scientific": "Scientific",
    "crewed": "Crewed Spacecraft",
}


# ── Entry points ──────────────────────────────────────────────────────

def get_satellite_beacons(category: str = "all") -> dict:
    """Return satellite beacon database, optionally filtered by category."""
    if category == "all":
        filtered = SATELLITES
    else:
        filtered = [s for s in SATELLITES if s["category"] == category]

    return {
        "satellites": filtered,
        "total": len(filtered),
        "category": category,
        "categories": CATEGORIES,
        "protocols_available": list(PROTOCOLS.keys()),
    }


def decode_format_info(format_name: str) -> dict:
    """Return detailed information about a telemetry protocol/format."""
    key = format_name.lower().replace(" ", "_").replace("-", "_").replace(".", "")
    # Try exact match first
    if key in PROTOCOLS:
        return {"protocol": PROTOCOLS[key]}

    # Fuzzy match
    for k, v in PROTOCOLS.items():
        if format_name.lower() in v["name"].lower() or format_name.lower() in v["full_name"].lower():
            return {"protocol": v}

    return {
        "error": f"Unknown protocol: {format_name}",
        "available": list(PROTOCOLS.keys()),
    }
