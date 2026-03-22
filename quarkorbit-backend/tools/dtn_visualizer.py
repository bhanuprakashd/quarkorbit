"""
DTN (Delay-Tolerant Networking) Visualizer — Simulate how data travels
across the interplanetary internet using store-and-forward protocols.

Shows message propagation through relay nodes with realistic delays.
Pure computation, no external APIs needed.
"""

import math

C = 299792458  # speed of light (m/s)

# ── Scenario definitions ──────────────────────────────────────────────

SCENARIOS = {
    "earth_mars": {
        "id": "earth_mars",
        "name": "Earth to Mars Direct",
        "description": "Direct relay from Earth DSN to Mars orbiter to rover",
        "nodes": [
            {"id": "earth_dsn", "name": "Earth DSN (Goldstone)", "type": "ground_station", "x": 0, "y": 50},
            {"id": "mars_orbiter", "name": "Mars Reconnaissance Orbiter", "type": "orbiter", "x": 60, "y": 30},
            {"id": "mars_rover", "name": "Curiosity Rover", "type": "surface", "x": 80, "y": 70},
        ],
        "hops": [
            {
                "from": "earth_dsn", "to": "mars_orbiter",
                "distance_km": 225000000, "protocol": "LTP",
                "data_volume_mb": 250, "bandwidth_kbps": 2000,
                "contact_window_min": 480,
                "description": "X-band uplink via DSN 34m antenna",
            },
            {
                "from": "mars_orbiter", "to": "mars_rover",
                "distance_km": 300, "protocol": "BP",
                "data_volume_mb": 250, "bandwidth_kbps": 128,
                "contact_window_min": 8,
                "description": "UHF proximity link during orbital pass",
            },
        ],
    },
    "earth_moon_mars": {
        "id": "earth_moon_mars",
        "name": "Earth-Moon-Mars Relay Chain",
        "description": "Multi-hop relay using lunar gateway as intermediate store",
        "nodes": [
            {"id": "earth_dsn", "name": "Earth DSN (Madrid)", "type": "ground_station", "x": 0, "y": 50},
            {"id": "lunar_gateway", "name": "Lunar Gateway", "type": "relay", "x": 25, "y": 30},
            {"id": "mars_relay", "name": "Mars Relay Satellite", "type": "relay", "x": 65, "y": 40},
            {"id": "mars_base", "name": "Mars Surface Base", "type": "surface", "x": 85, "y": 65},
        ],
        "hops": [
            {
                "from": "earth_dsn", "to": "lunar_gateway",
                "distance_km": 384400, "protocol": "LTP",
                "data_volume_mb": 500, "bandwidth_kbps": 100000,
                "contact_window_min": 720,
                "description": "Ka-band optical uplink to Lunar Gateway",
            },
            {
                "from": "lunar_gateway", "to": "mars_relay",
                "distance_km": 224600000, "protocol": "LTP",
                "data_volume_mb": 500, "bandwidth_kbps": 5000,
                "contact_window_min": 600,
                "description": "Optical inter-relay link during alignment",
            },
            {
                "from": "mars_relay", "to": "mars_base",
                "distance_km": 400, "protocol": "BP",
                "data_volume_mb": 500, "bandwidth_kbps": 256,
                "contact_window_min": 10,
                "description": "UHF proximity link to surface base",
            },
        ],
    },
    "jupiter_data_return": {
        "id": "jupiter_data_return",
        "name": "Jupiter Mission Data Return",
        "description": "Europa Clipper-style data return via Jupiter orbit relay",
        "nodes": [
            {"id": "europa_probe", "name": "Europa Surface Probe", "type": "surface", "x": 85, "y": 60},
            {"id": "europa_clipper", "name": "Europa Clipper Orbiter", "type": "orbiter", "x": 65, "y": 35},
            {"id": "jupiter_relay", "name": "Jupiter Relay Orbiter", "type": "relay", "x": 45, "y": 50},
            {"id": "earth_dsn", "name": "Earth DSN (Canberra)", "type": "ground_station", "x": 5, "y": 50},
        ],
        "hops": [
            {
                "from": "europa_probe", "to": "europa_clipper",
                "distance_km": 200, "protocol": "BP",
                "data_volume_mb": 50, "bandwidth_kbps": 64,
                "contact_window_min": 5,
                "description": "Low-power UHF uplink during flyby",
            },
            {
                "from": "europa_clipper", "to": "jupiter_relay",
                "distance_km": 670000, "protocol": "BP",
                "data_volume_mb": 50, "bandwidth_kbps": 1000,
                "contact_window_min": 120,
                "description": "X-band relay during orbital alignment",
            },
            {
                "from": "jupiter_relay", "to": "earth_dsn",
                "distance_km": 628730000, "protocol": "LTP",
                "data_volume_mb": 50, "bandwidth_kbps": 500,
                "contact_window_min": 600,
                "description": "Ka-band downlink via DSN 70m antenna",
            },
        ],
    },
    "starlink_mesh": {
        "id": "starlink_mesh",
        "name": "LEO Constellation Mesh Relay",
        "description": "Inter-satellite laser links across Starlink-style constellation",
        "nodes": [
            {"id": "ground_user", "name": "User Terminal (NYC)", "type": "ground_station", "x": 0, "y": 60},
            {"id": "sat_1", "name": "LEO Sat #1 (overhead)", "type": "orbiter", "x": 15, "y": 25},
            {"id": "sat_2", "name": "LEO Sat #2 (crosslink)", "type": "orbiter", "x": 40, "y": 20},
            {"id": "sat_3", "name": "LEO Sat #3 (crosslink)", "type": "orbiter", "x": 65, "y": 25},
            {"id": "ground_pop", "name": "Ground PoP (London)", "type": "ground_station", "x": 85, "y": 60},
        ],
        "hops": [
            {
                "from": "ground_user", "to": "sat_1",
                "distance_km": 550, "protocol": "TCP",
                "data_volume_mb": 100, "bandwidth_kbps": 200000,
                "contact_window_min": 5,
                "description": "Ku-band uplink from user terminal",
            },
            {
                "from": "sat_1", "to": "sat_2",
                "distance_km": 2500, "protocol": "TCP",
                "data_volume_mb": 100, "bandwidth_kbps": 10000000,
                "contact_window_min": 15,
                "description": "Optical inter-satellite link (1550nm laser)",
            },
            {
                "from": "sat_2", "to": "sat_3",
                "distance_km": 2500, "protocol": "TCP",
                "data_volume_mb": 100, "bandwidth_kbps": 10000000,
                "contact_window_min": 15,
                "description": "Optical inter-satellite link (1550nm laser)",
            },
            {
                "from": "sat_3", "to": "ground_pop",
                "distance_km": 550, "protocol": "TCP",
                "data_volume_mb": 100, "bandwidth_kbps": 200000,
                "contact_window_min": 5,
                "description": "Ka-band downlink to ground gateway",
            },
        ],
    },
    "voyager_return": {
        "id": "voyager_return",
        "name": "Voyager Deep Space Return",
        "description": "Data return from Voyager 1 at 164 AU — extreme DTN scenario",
        "nodes": [
            {"id": "voyager", "name": "Voyager 1 (164 AU)", "type": "probe", "x": 90, "y": 50},
            {"id": "earth_dsn", "name": "Earth DSN (All 3 complexes)", "type": "ground_station", "x": 5, "y": 50},
        ],
        "hops": [
            {
                "from": "voyager", "to": "earth_dsn",
                "distance_km": 164 * 149597870.7, "protocol": "custom",
                "data_volume_mb": 0.0012, "bandwidth_kbps": 0.16,
                "contact_window_min": 720,
                "description": "S-band at 22.4W TX, 3.7m dish to DSN 70m — 160 bps",
            },
        ],
    },
    "artemis_network": {
        "id": "artemis_network",
        "name": "Artemis Lunar Network",
        "description": "NASA Artemis comms architecture — crew on lunar surface to Mission Control",
        "nodes": [
            {"id": "lunar_crew", "name": "Artemis Crew (South Pole)", "type": "surface", "x": 75, "y": 65},
            {"id": "lunar_relay", "name": "Lunar Relay Satellite", "type": "relay", "x": 50, "y": 25},
            {"id": "tdrs", "name": "TDRS Satellite", "type": "relay", "x": 25, "y": 35},
            {"id": "mission_control", "name": "JSC Mission Control", "type": "ground_station", "x": 0, "y": 55},
        ],
        "hops": [
            {
                "from": "lunar_crew", "to": "lunar_relay",
                "distance_km": 5000, "protocol": "BP",
                "data_volume_mb": 100, "bandwidth_kbps": 50000,
                "contact_window_min": 240,
                "description": "S-band EVA suit radio + Ka-band habitat link",
            },
            {
                "from": "lunar_relay", "to": "tdrs",
                "distance_km": 350000, "protocol": "LTP",
                "data_volume_mb": 100, "bandwidth_kbps": 600000,
                "contact_window_min": 480,
                "description": "Optical relay link to TDRS constellation",
            },
            {
                "from": "tdrs", "to": "mission_control",
                "distance_km": 36000, "protocol": "TCP",
                "data_volume_mb": 100, "bandwidth_kbps": 300000,
                "contact_window_min": 1440,
                "description": "Ku/Ka-band TDRS downlink to White Sands",
            },
        ],
    },
}

# ── Protocol descriptions ─────────────────────────────────────────────

PROTOCOLS = {
    "LTP": {
        "name": "Licklider Transmission Protocol",
        "description": "Designed for long-delay, lossy links. Uses link-layer ARQ with deferred retransmission.",
        "best_for": "Deep space links with >1s RTT",
        "overhead_pct": 5,
    },
    "BP": {
        "name": "Bundle Protocol (RFC 9171)",
        "description": "Store-and-forward overlay that creates bundles for custody transfer between DTN nodes.",
        "best_for": "Multi-hop relay chains with intermittent contacts",
        "overhead_pct": 8,
    },
    "TCP": {
        "name": "TCP/IP",
        "description": "Standard Internet protocol. Works well for low-delay links but fails with long RTTs.",
        "best_for": "LEO links with <50ms RTT",
        "overhead_pct": 3,
    },
    "custom": {
        "name": "Custom Command Protocol",
        "description": "Legacy spacecraft protocol with custom framing and forward error correction.",
        "best_for": "Heritage deep space missions",
        "overhead_pct": 10,
    },
}


# ── Simulation ─────────────────────────────────────────────────────────

def simulate_dtn(scenario: str = "earth_mars") -> dict:
    """Simulate DTN message propagation for a given scenario."""

    sc = SCENARIOS.get(scenario)
    if not sc:
        return {"error": f"Unknown scenario: {scenario}. Available: {list(SCENARIOS.keys())}"}

    nodes = sc["nodes"]
    hops = sc["hops"]
    timeline = []
    cumulative_time_s = 0
    total_distance_km = 0

    for i, hop in enumerate(hops):
        dist_m = hop["distance_km"] * 1e3
        light_time_s = dist_m / C
        total_distance_km += hop["distance_km"]

        # Transfer time = data volume / bandwidth
        data_bits = hop["data_volume_mb"] * 8e6
        bandwidth_bps = hop["bandwidth_kbps"] * 1e3
        transfer_time_s = data_bits / bandwidth_bps if bandwidth_bps > 0 else 0

        # Protocol overhead
        proto = PROTOCOLS.get(hop["protocol"], PROTOCOLS["BP"])
        overhead_s = transfer_time_s * proto["overhead_pct"] / 100

        # Store time (wait for contact window) — simulate as 0-30% of window
        store_time_s = hop["contact_window_min"] * 60 * 0.15  # avg wait

        hop_total_s = light_time_s + transfer_time_s + overhead_s + store_time_s
        cumulative_time_s += hop_total_s

        timeline.append({
            "hop": i + 1,
            "from": hop["from"],
            "to": hop["to"],
            "from_name": next((n["name"] for n in nodes if n["id"] == hop["from"]), hop["from"]),
            "to_name": next((n["name"] for n in nodes if n["id"] == hop["to"]), hop["to"]),
            "distance_km": hop["distance_km"],
            "distance_display": _format_distance(hop["distance_km"]),
            "light_time_s": round(light_time_s, 3),
            "light_time_display": _format_time(light_time_s),
            "transfer_time_s": round(transfer_time_s, 2),
            "transfer_time_display": _format_time(transfer_time_s),
            "store_wait_s": round(store_time_s, 1),
            "store_wait_display": _format_time(store_time_s),
            "hop_total_s": round(hop_total_s, 2),
            "hop_total_display": _format_time(hop_total_s),
            "cumulative_s": round(cumulative_time_s, 2),
            "cumulative_display": _format_time(cumulative_time_s),
            "protocol": hop["protocol"],
            "protocol_name": proto["name"],
            "protocol_description": proto["description"],
            "data_volume_mb": hop["data_volume_mb"],
            "bandwidth_kbps": hop["bandwidth_kbps"],
            "contact_window_min": hop["contact_window_min"],
            "description": hop["description"],
        })

    # Node states at each time step
    node_states = []
    for step_idx in range(len(hops) + 1):
        states = {}
        for n in nodes:
            # Before any hop: data at first node only
            # After hop i: data has reached hop[i].to
            if step_idx == 0:
                states[n["id"]] = "has_data" if n["id"] == hops[0]["from"] else "waiting"
            else:
                reached = {hops[0]["from"]}
                for j in range(step_idx):
                    reached.add(hops[j]["to"])
                states[n["id"]] = "has_data" if n["id"] in reached else "waiting"
        node_states.append({
            "step": step_idx,
            "label": "Start" if step_idx == 0 else f"After hop {step_idx}",
            "time_s": 0 if step_idx == 0 else timeline[step_idx - 1]["cumulative_s"],
            "time_display": "T+0" if step_idx == 0 else f"T+{timeline[step_idx - 1]['cumulative_display']}",
            "states": states,
        })

    return {
        "scenario": sc["id"],
        "name": sc["name"],
        "description": sc["description"],
        "nodes": nodes,
        "hops": timeline,
        "node_states": node_states,
        "summary": {
            "total_hops": len(hops),
            "total_distance_km": total_distance_km,
            "total_distance_display": _format_distance(total_distance_km),
            "total_time_s": round(cumulative_time_s, 2),
            "total_time_display": _format_time(cumulative_time_s),
            "protocols_used": list(set(h["protocol"] for h in hops)),
        },
        "protocols": PROTOCOLS,
        "available_scenarios": [
            {"id": s["id"], "name": s["name"], "description": s["description"]}
            for s in SCENARIOS.values()
        ],
    }


def _format_distance(km: float) -> str:
    if km >= 149597870:
        return f"{km / 149597870.7:.1f} AU"
    if km >= 1e6:
        return f"{km / 1e6:.1f}M km"
    if km >= 1e3:
        return f"{km / 1e3:.0f}k km"
    return f"{km:.0f} km"


def _format_time(seconds: float) -> str:
    if seconds < 0.001:
        return f"{seconds * 1e6:.0f} us"
    if seconds < 1:
        return f"{seconds * 1000:.1f} ms"
    if seconds < 60:
        return f"{seconds:.1f} s"
    if seconds < 3600:
        return f"{seconds / 60:.1f} min"
    if seconds < 86400:
        return f"{seconds / 3600:.1f} hours"
    return f"{seconds / 86400:.1f} days"
