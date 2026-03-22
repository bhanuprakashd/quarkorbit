"""
RF Spectrum Visualizer — ITU frequency allocation data for space services.
All static data, no external API needed.
"""

# ── ITU Frequency Allocations for Space Services ─────────────────────

_ALLOCATIONS = [
    # VLF / LF
    {"start_mhz": 0.003, "end_mhz": 0.03, "service": "VLF Maritime/Submarine Comms", "type": "primary", "band": "VLF", "color": "#6366f1", "description": "Very Low Frequency — submarine communications, navigation beacons. Extremely long wavelengths penetrate seawater."},
    {"start_mhz": 0.03, "end_mhz": 0.3, "service": "LF Navigation & Maritime", "type": "primary", "band": "LF", "color": "#6366f1", "description": "Low Frequency — LORAN-C navigation, longwave broadcasting, time signals (WWVB at 60 kHz)."},

    # MF
    {"start_mhz": 0.3, "end_mhz": 3, "service": "MF Broadcasting & Maritime", "type": "primary", "band": "MF", "color": "#8b5cf6", "description": "Medium Frequency — AM radio broadcasting, maritime distress (500 kHz), NDB navigation aids."},

    # HF
    {"start_mhz": 3, "end_mhz": 5, "service": "HF Fixed/Mobile & Amateur (80m/60m)", "type": "primary", "band": "HF", "color": "#a855f7", "description": "Lower HF — amateur radio 80m/60m bands, maritime mobile, aeronautical."},
    {"start_mhz": 5, "end_mhz": 10, "service": "HF Broadcast & Fixed", "type": "primary", "band": "HF", "color": "#a855f7", "description": "Mid HF — shortwave broadcasting, aeronautical mobile, amateur 40m band (7 MHz)."},
    {"start_mhz": 10, "end_mhz": 20, "service": "HF Amateur & Broadcasting", "type": "primary", "band": "HF", "color": "#a855f7", "description": "Upper HF — amateur radio 30m/20m/17m/15m bands, international broadcasting."},
    {"start_mhz": 20, "end_mhz": 30, "service": "HF Amateur & Fixed (10m/12m)", "type": "primary", "band": "HF", "color": "#a855f7", "description": "Upper HF — amateur 12m/10m bands, CB radio (27 MHz), fixed service."},

    # VHF
    {"start_mhz": 30, "end_mhz": 50, "service": "VHF Military & Public Safety", "type": "primary", "band": "VHF", "color": "#3b82f6", "description": "Low VHF — military tactical, public safety, forest service."},
    {"start_mhz": 50, "end_mhz": 54, "service": "Amateur Radio (6m)", "type": "primary", "band": "VHF", "color": "#22c55e", "description": "Amateur radio 6-meter band — sporadic E propagation, meteor scatter, EME."},
    {"start_mhz": 54, "end_mhz": 88, "service": "VHF Television (Ch 2-6)", "type": "primary", "band": "VHF", "color": "#3b82f6", "description": "VHF TV channels 2-6, now largely reallocated post digital transition."},
    {"start_mhz": 88, "end_mhz": 108, "service": "FM Broadcasting", "type": "primary", "band": "VHF", "color": "#ec4899", "description": "FM radio broadcasting — worldwide standard allocation."},
    {"start_mhz": 108, "end_mhz": 137, "service": "Aeronautical Navigation & Comm", "type": "primary", "band": "VHF", "color": "#f97316", "description": "VOR navigation (108-118 MHz), ATC voice (118-137 MHz), ACARS."},
    {"start_mhz": 137, "end_mhz": 138, "service": "Space Operations (Downlink)", "type": "primary", "band": "VHF", "color": "#ef4444", "description": "Meteorological satellite downlink — NOAA APT, Meteor M2 LRPT weather imagery."},
    {"start_mhz": 144, "end_mhz": 148, "service": "Amateur Radio (2m) & Satellite", "type": "primary", "band": "VHF", "color": "#22c55e", "description": "Amateur 2-meter band — FM repeaters, APRS, amateur satellites (OSCAR), ISS voice."},
    {"start_mhz": 148, "end_mhz": 150.05, "service": "Space Operations (Uplink)", "type": "primary", "band": "VHF", "color": "#ef4444", "description": "Satellite uplink — command and control for LEO satellites."},
    {"start_mhz": 150, "end_mhz": 174, "service": "VHF Public Safety & Maritime", "type": "primary", "band": "VHF", "color": "#3b82f6", "description": "Government, public safety, maritime VHF (156-162 MHz), VHF Data Link."},

    # UHF
    {"start_mhz": 225, "end_mhz": 400, "service": "Military UHF SATCOM & Aero", "type": "primary", "band": "UHF", "color": "#f97316", "description": "Military UHF satellite communications (MUOS, UFO), FLTSATCOM, military aeronautical."},
    {"start_mhz": 400, "end_mhz": 406, "service": "Space Research & Met Satellite", "type": "primary", "band": "UHF", "color": "#ef4444", "description": "Meteorological aids, radiosondes (400-406 MHz), space research telemetry."},
    {"start_mhz": 406, "end_mhz": 406.1, "service": "COSPAS-SARSAT Emergency Beacons", "type": "primary", "band": "UHF", "color": "#dc2626", "description": "Emergency Position-Indicating Radio Beacons (EPIRB/ELT/PLB) — international distress frequency."},
    {"start_mhz": 420, "end_mhz": 450, "service": "Amateur Radio (70cm) & Radar", "type": "secondary", "band": "UHF", "color": "#22c55e", "description": "Amateur 70cm band — repeaters, APRS, amateur satellites. Shared with government radar."},
    {"start_mhz": 460, "end_mhz": 470, "service": "UHF Land Mobile", "type": "primary", "band": "UHF", "color": "#3b82f6", "description": "UHF business/industrial radio, GMRS/FRS (462-467 MHz)."},
    {"start_mhz": 470, "end_mhz": 890, "service": "UHF Television / Cellular", "type": "primary", "band": "UHF", "color": "#3b82f6", "description": "UHF TV (now 5G/LTE), FirstNet public safety LTE, wireless microphones."},

    # L-Band
    {"start_mhz": 1164, "end_mhz": 1189, "service": "GNSS (GPS L5, Galileo E5a)", "type": "primary", "band": "L-Band", "color": "#10b981", "description": "GPS L5 signal — modernized civil signal for aviation, carrier phase positioning."},
    {"start_mhz": 1189, "end_mhz": 1215, "service": "GNSS (GPS L2, GLONASS)", "type": "primary", "band": "L-Band", "color": "#10b981", "description": "GPS L2 — semi-codeless civil use, dual-frequency ionospheric correction."},
    {"start_mhz": 1215, "end_mhz": 1240, "service": "GNSS (Galileo E5b) & Radar", "type": "primary", "band": "L-Band", "color": "#10b981", "description": "Galileo E5b navigation, radionavigation-satellite service."},
    {"start_mhz": 1240, "end_mhz": 1300, "service": "Amateur Radio (23cm) & Radar", "type": "secondary", "band": "L-Band", "color": "#22c55e", "description": "Amateur 23cm band — EME (moonbounce), amateur TV, shared with defense radar."},
    {"start_mhz": 1525, "end_mhz": 1559, "service": "Inmarsat / Mobile Satellite", "type": "primary", "band": "L-Band", "color": "#f59e0b", "description": "Mobile-Satellite Service downlink — Inmarsat, Thuraya, MSAT maritime/aeronautical."},
    {"start_mhz": 1559, "end_mhz": 1610, "service": "GNSS (GPS L1, Galileo E1)", "type": "primary", "band": "L-Band", "color": "#10b981", "description": "GPS L1 C/A — primary civil GPS signal (1575.42 MHz), Galileo E1, GLONASS L1."},
    {"start_mhz": 1610, "end_mhz": 1660.5, "service": "Iridium & Mobile Satellite", "type": "primary", "band": "L-Band", "color": "#f59e0b", "description": "Iridium satellite constellation (1616-1626.5 MHz), Globalstar, radio astronomy (1612 MHz OH line)."},
    {"start_mhz": 1660.5, "end_mhz": 1670, "service": "Radio Astronomy (OH Lines)", "type": "primary", "band": "L-Band", "color": "#8b5cf6", "description": "Radio astronomy — hydroxyl (OH) spectral lines at 1665/1667 MHz, deep space research."},

    # S-Band
    {"start_mhz": 2000, "end_mhz": 2025, "service": "Space Operations (S-Band Down)", "type": "primary", "band": "S-Band", "color": "#ef4444", "description": "Space operations downlink — ISS telemetry, LEO satellite data."},
    {"start_mhz": 2025, "end_mhz": 2110, "service": "Space Operations (S-Band Up)", "type": "primary", "band": "S-Band", "color": "#ef4444", "description": "Deep space and near-earth uplink — DSN command, space research telecommand."},
    {"start_mhz": 2110, "end_mhz": 2120, "service": "Deep Space Research (Uplink)", "type": "primary", "band": "S-Band", "color": "#dc2626", "description": "Deep space uplink — Voyager, Pioneer command links at 2113 MHz."},
    {"start_mhz": 2200, "end_mhz": 2290, "service": "Space Research (S-Band Down)", "type": "primary", "band": "S-Band", "color": "#ef4444", "description": "Space research/operations downlink — ISS, Soyuz, weather satellite data."},
    {"start_mhz": 2290, "end_mhz": 2300, "service": "Deep Space Research (Downlink)", "type": "primary", "band": "S-Band", "color": "#dc2626", "description": "Deep space downlink — Mars orbiters, Voyager beacon at 2296 MHz."},
    {"start_mhz": 2300, "end_mhz": 2400, "service": "Amateur & Radar (13cm)", "type": "secondary", "band": "S-Band", "color": "#22c55e", "description": "Amateur 13cm band, radiolocation, telemetry."},
    {"start_mhz": 2400, "end_mhz": 2500, "service": "WiFi / Bluetooth / ISM", "type": "primary", "band": "S-Band", "color": "#06b6d4", "description": "ISM band — WiFi (802.11b/g/n), Bluetooth, microwave ovens, Zigbee."},
    {"start_mhz": 2500, "end_mhz": 2700, "service": "4G LTE / 5G / BRS", "type": "primary", "band": "S-Band", "color": "#3b82f6", "description": "Broadband Radio Service — 4G/5G cellular, WiMAX, MMDS."},

    # C-Band
    {"start_mhz": 3400, "end_mhz": 3800, "service": "5G / C-Band Cellular", "type": "primary", "band": "C-Band", "color": "#3b82f6", "description": "5G NR mid-band — high capacity urban cellular, recently auctioned worldwide."},
    {"start_mhz": 3700, "end_mhz": 4200, "service": "Satellite TV Downlink (C-Band)", "type": "primary", "band": "C-Band", "color": "#f59e0b", "description": "C-band satellite downlink — TV distribution, rain-fade resistant, being cleared for 5G."},
    {"start_mhz": 5725, "end_mhz": 5875, "service": "WiFi 5 GHz / ISM", "type": "primary", "band": "C-Band", "color": "#06b6d4", "description": "5 GHz WiFi (802.11a/n/ac/ax), UNII bands, weather radar (5600-5650 MHz)."},
    {"start_mhz": 5850, "end_mhz": 6425, "service": "Satellite TV Uplink (C-Band)", "type": "primary", "band": "C-Band", "color": "#f59e0b", "description": "C-band satellite uplink — TV contribution links, teleport services."},

    # X-Band
    {"start_mhz": 7250, "end_mhz": 7750, "service": "Military Satellite (X-Band Down)", "type": "primary", "band": "X-Band", "color": "#f97316", "description": "Military X-band satellite downlink — WGS, XTAR, secure military communications."},
    {"start_mhz": 7900, "end_mhz": 8400, "service": "Military Satellite (X-Band Up)", "type": "primary", "band": "X-Band", "color": "#f97316", "description": "Military X-band satellite uplink — WGS, DSCS, tactical SATCOM."},
    {"start_mhz": 8400, "end_mhz": 8500, "service": "Deep Space Downlink (X-Band)", "type": "primary", "band": "X-Band", "color": "#dc2626", "description": "Deep space X-band downlink — primary DSN band for Mars, Jupiter, Saturn missions (8.4 GHz)."},
    {"start_mhz": 9300, "end_mhz": 9500, "service": "Weather & Marine Radar", "type": "primary", "band": "X-Band", "color": "#3b82f6", "description": "Maritime navigation radar, weather radar, airport surface detection."},

    # Ku-Band
    {"start_mhz": 10700, "end_mhz": 11700, "service": "Satellite TV (Ku-Band Down)", "type": "primary", "band": "Ku-Band", "color": "#f59e0b", "description": "Ku-band satellite downlink — Direct-to-Home TV (DirecTV, Dish), Starlink."},
    {"start_mhz": 11700, "end_mhz": 12200, "service": "DBS Satellite TV", "type": "primary", "band": "Ku-Band", "color": "#f59e0b", "description": "Direct Broadcast Satellite — primary DBS TV allocation."},
    {"start_mhz": 12750, "end_mhz": 13250, "service": "VSAT Uplink (Ku-Band)", "type": "primary", "band": "Ku-Band", "color": "#f59e0b", "description": "VSAT terminal uplinks — enterprise data, maritime VSAT, news gathering."},
    {"start_mhz": 14000, "end_mhz": 14500, "service": "Satellite Uplink (Ku-Band)", "type": "primary", "band": "Ku-Band", "color": "#f59e0b", "description": "Ku-band satellite uplink — TV contribution, SNG trucks, Starlink user terminals."},

    # K-Band
    {"start_mhz": 17700, "end_mhz": 19700, "service": "Ka-Band Satellite Downlink", "type": "primary", "band": "Ka-Band", "color": "#a855f7", "description": "Ka-band downlink — high-throughput satellites (HTS), ViaSat, Hughes, Starlink V2."},
    {"start_mhz": 19700, "end_mhz": 20200, "service": "Ka-Band Mobile Satellite Down", "type": "primary", "band": "Ka-Band", "color": "#a855f7", "description": "Ka-band mobile satellite service downlink — aeronautical, maritime broadband."},

    # Ka-Band
    {"start_mhz": 26500, "end_mhz": 27500, "service": "Deep Space (Ka-Band Down)", "type": "primary", "band": "Ka-Band", "color": "#dc2626", "description": "Deep space Ka-band downlink — JWST (25.9 GHz), Mars high-rate data return."},
    {"start_mhz": 27500, "end_mhz": 30000, "service": "Ka-Band Satellite Uplink", "type": "primary", "band": "Ka-Band", "color": "#a855f7", "description": "Ka-band satellite uplink — HTS gateway earth stations, Starlink gateways."},
    {"start_mhz": 31800, "end_mhz": 33400, "service": "Radionavigation & Space Research", "type": "primary", "band": "Ka-Band", "color": "#ef4444", "description": "Space research, inter-satellite links, deep space Ka-band uplink."},
    {"start_mhz": 33400, "end_mhz": 36000, "service": "Radar & Radiolocation", "type": "primary", "band": "Ka-Band", "color": "#3b82f6", "description": "Military radar, fire control, airport surveillance, cloud radar (35 GHz)."},
    {"start_mhz": 37500, "end_mhz": 40000, "service": "V-Band / EHF Satellite", "type": "primary", "band": "Ka-Band", "color": "#a855f7", "description": "EHF military SATCOM (AEHF), V-band satellite downlink, 5G mmWave backhaul."},
]


def get_spectrum_allocations(min_mhz: float = 0, max_mhz: float = 40000) -> dict:
    """Return frequency allocation data filtered by range."""
    filtered = [
        a for a in _ALLOCATIONS
        if a["end_mhz"] > min_mhz and a["start_mhz"] < max_mhz
    ]

    # Band summary
    bands = {}
    for a in filtered:
        b = a["band"]
        if b not in bands:
            bands[b] = {"band": b, "count": 0, "min_mhz": a["start_mhz"], "max_mhz": a["end_mhz"]}
        bands[b]["count"] += 1
        bands[b]["min_mhz"] = min(bands[b]["min_mhz"], a["start_mhz"])
        bands[b]["max_mhz"] = max(bands[b]["max_mhz"], a["end_mhz"])

    return {
        "allocations": filtered,
        "total": len(filtered),
        "bands_summary": list(bands.values()),
        "range": {"min_mhz": min_mhz, "max_mhz": max_mhz},
    }
