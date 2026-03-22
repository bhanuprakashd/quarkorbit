"""
N-Body Gravitational Simulator — Pure Python Newtonian physics.
Velocity Verlet integration for stable, energy-conserving orbital simulations.
Supports preset systems (solar system, moons, binary stars) and custom bodies.
"""

import math
import time

# ── Constants ─────────────────────────────────────────────────────────
G = 6.674e-11  # m^3 kg^-1 s^-2
AU = 149597870700.0  # meters per AU
DAY = 86400.0  # seconds per day

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 3600  # 1 hour


# ── Preset Systems ────────────────────────────────────────────────────

PRESETS = {
    "inner_solar": {
        "name": "Inner Solar System",
        "description": "Sun, Mercury, Venus, Earth, Mars — the rocky planets",
        "bodies": [
            {"name": "Sun", "mass": 1.989e30, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 696340, "color": "#ffdd00"},
            {"name": "Mercury", "mass": 3.285e23, "x": 57.9e9, "y": 0, "z": 0, "vx": 0, "vy": 47360, "vz": 0, "radius_km": 2440, "color": "#b0b0b0"},
            {"name": "Venus", "mass": 4.867e24, "x": 108.2e9, "y": 0, "z": 0, "vx": 0, "vy": 35020, "vz": 0, "radius_km": 6052, "color": "#e8cda0"},
            {"name": "Earth", "mass": 5.972e24, "x": 149.6e9, "y": 0, "z": 0, "vx": 0, "vy": 29780, "vz": 0, "radius_km": 6371, "color": "#2277ff"},
            {"name": "Mars", "mass": 6.39e23, "x": 227.9e9, "y": 0, "z": 0, "vx": 0, "vy": 24070, "vz": 0, "radius_km": 3390, "color": "#cc4422"},
        ],
        "default_duration_days": 687,
        "default_steps": 2000,
    },
    "outer_solar": {
        "name": "Outer Solar System",
        "description": "Sun, Jupiter, Saturn, Uranus, Neptune — the gas and ice giants",
        "bodies": [
            {"name": "Sun", "mass": 1.989e30, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 696340, "color": "#ffdd00"},
            {"name": "Jupiter", "mass": 1.898e27, "x": 778.5e9, "y": 0, "z": 0, "vx": 0, "vy": 13070, "vz": 0, "radius_km": 69911, "color": "#d4a574"},
            {"name": "Saturn", "mass": 5.683e26, "x": 1434e9, "y": 0, "z": 0, "vx": 0, "vy": 9680, "vz": 0, "radius_km": 58232, "color": "#e8d5a3"},
            {"name": "Uranus", "mass": 8.681e25, "x": 2871e9, "y": 0, "z": 0, "vx": 0, "vy": 6800, "vz": 0, "radius_km": 25362, "color": "#7fdbda"},
            {"name": "Neptune", "mass": 1.024e26, "x": 4495e9, "y": 0, "z": 0, "vx": 0, "vy": 5430, "vz": 0, "radius_km": 24622, "color": "#3344ff"},
        ],
        "default_duration_days": 60190,
        "default_steps": 3000,
    },
    "earth_moon": {
        "name": "Earth-Moon System",
        "description": "Earth and Moon — tidal locking and orbital resonance",
        "bodies": [
            {"name": "Earth", "mass": 5.972e24, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 6371, "color": "#2277ff"},
            {"name": "Moon", "mass": 7.342e22, "x": 384400e3, "y": 0, "z": 0, "vx": 0, "vy": 1022, "vz": 0, "radius_km": 1737, "color": "#aaaaaa"},
        ],
        "default_duration_days": 29.5,
        "default_steps": 1000,
    },
    "jupiter_moons": {
        "name": "Jupiter + Galilean Moons",
        "description": "Jupiter with Io, Europa, Ganymede, Callisto — discovered by Galileo in 1610",
        "bodies": [
            {"name": "Jupiter", "mass": 1.898e27, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 69911, "color": "#d4a574"},
            {"name": "Io", "mass": 8.932e22, "x": 421700e3, "y": 0, "z": 0, "vx": 0, "vy": 17334, "vz": 0, "radius_km": 1822, "color": "#ddcc44"},
            {"name": "Europa", "mass": 4.800e22, "x": 671034e3, "y": 0, "z": 0, "vx": 0, "vy": 13740, "vz": 0, "radius_km": 1561, "color": "#c8b89a"},
            {"name": "Ganymede", "mass": 1.482e23, "x": 1070412e3, "y": 0, "z": 0, "vx": 0, "vy": 10880, "vz": 0, "radius_km": 2634, "color": "#9a8a7a"},
            {"name": "Callisto", "mass": 1.076e23, "x": 1882709e3, "y": 0, "z": 0, "vx": 0, "vy": 8204, "vz": 0, "radius_km": 2410, "color": "#666666"},
        ],
        "default_duration_days": 16.7,
        "default_steps": 1500,
    },
    "sun_earth_mars": {
        "name": "Sun-Earth-Mars",
        "description": "Three-body problem — Earth and Mars orbiting the Sun",
        "bodies": [
            {"name": "Sun", "mass": 1.989e30, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 696340, "color": "#ffdd00"},
            {"name": "Earth", "mass": 5.972e24, "x": 149.6e9, "y": 0, "z": 0, "vx": 0, "vy": 29780, "vz": 0, "radius_km": 6371, "color": "#2277ff"},
            {"name": "Mars", "mass": 6.39e23, "x": 0, "y": 227.9e9, "z": 0, "vx": -24070, "vy": 0, "vz": 0, "radius_km": 3390, "color": "#cc4422"},
        ],
        "default_duration_days": 780,
        "default_steps": 2000,
    },
    "binary_star": {
        "name": "Binary Star System",
        "description": "Two Sun-like stars in mutual orbit with a circumbinary planet",
        "bodies": [
            {"name": "Star A", "mass": 1.989e30, "x": -0.5 * AU, "y": 0, "z": 0, "vx": 0, "vy": -14900, "vz": 0, "radius_km": 696340, "color": "#ffdd00"},
            {"name": "Star B", "mass": 1.5e30, "x": 0.5 * AU, "y": 0, "z": 0, "vx": 0, "vy": 19800, "vz": 0, "radius_km": 580000, "color": "#ffaa33"},
            {"name": "Planet", "mass": 5.972e24, "x": 3.0 * AU, "y": 0, "z": 0, "vx": 0, "vy": 18500, "vz": 0, "radius_km": 6371, "color": "#44aaff"},
        ],
        "default_duration_days": 1200,
        "default_steps": 3000,
    },
    "asteroid_deflection": {
        "name": "Asteroid Deflection",
        "description": "Earth, Moon, and an incoming asteroid — can we deflect it?",
        "bodies": [
            {"name": "Earth", "mass": 5.972e24, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 6371, "color": "#2277ff"},
            {"name": "Moon", "mass": 7.342e22, "x": 384400e3, "y": 0, "z": 0, "vx": 0, "vy": 1022, "vz": 0, "radius_km": 1737, "color": "#aaaaaa"},
            {"name": "Asteroid", "mass": 1.0e12, "x": -2.0e9, "y": 5.0e9, "z": 0, "vx": 800, "vy": -1200, "vz": 0, "radius_km": 0.5, "color": "#ff4444"},
        ],
        "default_duration_days": 120,
        "default_steps": 2000,
    },
    "trappist1": {
        "name": "TRAPPIST-1 System",
        "description": "Ultra-cool dwarf star with 7 Earth-sized exoplanets — the most studied exoplanet system",
        "bodies": [
            {"name": "TRAPPIST-1", "mass": 1.78e29, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 84135, "color": "#ff6644"},
            {"name": "TRAPPIST-1b", "mass": 6.08e24, "x": 1.72e9, "y": 0, "z": 0, "vx": 0, "vy": 82700, "vz": 0, "radius_km": 7022, "color": "#cc8866"},
            {"name": "TRAPPIST-1c", "mass": 6.97e24, "x": 2.36e9, "y": 0, "z": 0, "vx": 0, "vy": 70700, "vz": 0, "radius_km": 6892, "color": "#bb9977"},
            {"name": "TRAPPIST-1d", "mass": 2.06e24, "x": 3.30e9, "y": 0, "z": 0, "vx": 0, "vy": 59800, "vz": 0, "radius_km": 4987, "color": "#aa7766"},
            {"name": "TRAPPIST-1e", "mass": 4.13e24, "x": 4.40e9, "y": 0, "z": 0, "vx": 0, "vy": 51800, "vz": 0, "radius_km": 5797, "color": "#6699cc"},
            {"name": "TRAPPIST-1f", "mass": 5.54e24, "x": 5.69e9, "y": 0, "z": 0, "vx": 0, "vy": 45600, "vz": 0, "radius_km": 6543, "color": "#7788aa"},
            {"name": "TRAPPIST-1g", "mass": 6.95e24, "x": 6.88e9, "y": 0, "z": 0, "vx": 0, "vy": 41400, "vz": 0, "radius_km": 7150, "color": "#8899bb"},
            {"name": "TRAPPIST-1h", "mass": 2.01e24, "x": 9.28e9, "y": 0, "z": 0, "vx": 0, "vy": 35600, "vz": 0, "radius_km": 4828, "color": "#5566aa"},
        ],
        "default_duration_days": 20,
        "default_steps": 2000,
    },
    "figure_eight": {
        "name": "Figure-8 Three-Body",
        "description": "Cris Moore's famous figure-8 solution — three equal masses trace a single orbit",
        "bodies": [
            {"name": "Body A", "mass": 1.989e30, "x": -0.97000436 * AU, "y": 0.24308753 * AU, "z": 0,
             "vx": 0.4662036850 * 29780, "vy": 0.4323657300 * 29780, "vz": 0, "radius_km": 50000, "color": "#ff4444"},
            {"name": "Body B", "mass": 1.989e30, "x": 0.97000436 * AU, "y": -0.24308753 * AU, "z": 0,
             "vx": 0.4662036850 * 29780, "vy": 0.4323657300 * 29780, "vz": 0, "radius_km": 50000, "color": "#44ff44"},
            {"name": "Body C", "mass": 1.989e30, "x": 0, "y": 0, "z": 0,
             "vx": -0.93240737 * 29780, "vy": -0.86473146 * 29780, "vz": 0, "radius_km": 50000, "color": "#4444ff"},
        ],
        "default_duration_days": 365,
        "default_steps": 3000,
    },
    "full_solar": {
        "name": "Full Solar System",
        "description": "All 8 planets orbiting the Sun",
        "bodies": [
            {"name": "Sun", "mass": 1.989e30, "x": 0, "y": 0, "z": 0, "vx": 0, "vy": 0, "vz": 0, "radius_km": 696340, "color": "#ffdd00"},
            {"name": "Mercury", "mass": 3.285e23, "x": 57.9e9, "y": 0, "z": 0, "vx": 0, "vy": 47360, "vz": 0, "radius_km": 2440, "color": "#b0b0b0"},
            {"name": "Venus", "mass": 4.867e24, "x": 108.2e9, "y": 0, "z": 0, "vx": 0, "vy": 35020, "vz": 0, "radius_km": 6052, "color": "#e8cda0"},
            {"name": "Earth", "mass": 5.972e24, "x": 149.6e9, "y": 0, "z": 0, "vx": 0, "vy": 29780, "vz": 0, "radius_km": 6371, "color": "#2277ff"},
            {"name": "Mars", "mass": 6.39e23, "x": 227.9e9, "y": 0, "z": 0, "vx": 0, "vy": 24070, "vz": 0, "radius_km": 3390, "color": "#cc4422"},
            {"name": "Jupiter", "mass": 1.898e27, "x": 778.5e9, "y": 0, "z": 0, "vx": 0, "vy": 13070, "vz": 0, "radius_km": 69911, "color": "#d4a574"},
            {"name": "Saturn", "mass": 5.683e26, "x": 1434e9, "y": 0, "z": 0, "vx": 0, "vy": 9680, "vz": 0, "radius_km": 58232, "color": "#e8d5a3"},
            {"name": "Uranus", "mass": 8.681e25, "x": 2871e9, "y": 0, "z": 0, "vx": 0, "vy": 6800, "vz": 0, "radius_km": 25362, "color": "#7fdbda"},
            {"name": "Neptune", "mass": 1.024e26, "x": 4495e9, "y": 0, "z": 0, "vx": 0, "vy": 5430, "vz": 0, "radius_km": 24622, "color": "#3344ff"},
        ],
        "default_duration_days": 60190,
        "default_steps": 4000,
    },
}


# ── Physics Engine ────────────────────────────────────────────────────

def _compute_accelerations(positions: list[list[float]], masses: list[float], n: int) -> list[list[float]]:
    """Compute gravitational accelerations for all bodies."""
    acc = [[0.0, 0.0, 0.0] for _ in range(n)]
    for i in range(n):
        for j in range(i + 1, n):
            dx = positions[j][0] - positions[i][0]
            dy = positions[j][1] - positions[i][1]
            dz = positions[j][2] - positions[i][2]
            r_sq = dx * dx + dy * dy + dz * dz
            # Softening to avoid singularity at very close approach
            softening = 1e6  # 1000 km softening length
            r_sq += softening * softening
            r = math.sqrt(r_sq)
            r_cubed = r_sq * r
            f = G / r_cubed
            fx = f * dx
            fy = f * dy
            fz = f * dz
            acc[i][0] += fx * masses[j]
            acc[i][1] += fy * masses[j]
            acc[i][2] += fz * masses[j]
            acc[j][0] -= fx * masses[i]
            acc[j][1] -= fy * masses[i]
            acc[j][2] -= fz * masses[i]
    return acc


def _compute_total_energy(positions: list[list[float]], velocities: list[list[float]],
                          masses: list[float], n: int) -> float:
    """Compute total energy (kinetic + potential) of the system."""
    energy = 0.0
    # Kinetic energy
    for i in range(n):
        v_sq = velocities[i][0]**2 + velocities[i][1]**2 + velocities[i][2]**2
        energy += 0.5 * masses[i] * v_sq
    # Potential energy
    for i in range(n):
        for j in range(i + 1, n):
            dx = positions[j][0] - positions[i][0]
            dy = positions[j][1] - positions[i][1]
            dz = positions[j][2] - positions[i][2]
            r = math.sqrt(dx * dx + dy * dy + dz * dz)
            if r > 0:
                energy -= G * masses[i] * masses[j] / r
    return energy


def _run_verlet(bodies_data: list[dict], duration_days: float, steps: int) -> dict:
    """Run velocity Verlet integration and return trajectory data."""
    n = len(bodies_data)
    dt = (duration_days * DAY) / steps

    # Initialize positions and velocities (SI units: meters, m/s)
    positions = [[b["x"], b["y"], b["z"]] for b in bodies_data]
    velocities = [[b["vx"], b["vy"], b["vz"]] for b in bodies_data]
    masses = [b["mass"] for b in bodies_data]

    # Store trajectories (sampled positions)
    # Store every position for smooth trajectories
    trajectories = [[] for _ in range(n)]

    # Record initial positions
    for i in range(n):
        trajectories[i].append([
            positions[i][0] / AU,
            positions[i][1] / AU,
            positions[i][2] / AU,
        ])

    # Initial energy
    initial_energy = _compute_total_energy(positions, velocities, masses, n)

    # Compute initial accelerations
    acc = _compute_accelerations(positions, masses, n)

    # Velocity Verlet integration
    for step in range(steps):
        # 1. Update positions: x += v*dt + 0.5*a*dt^2
        for i in range(n):
            positions[i][0] += velocities[i][0] * dt + 0.5 * acc[i][0] * dt * dt
            positions[i][1] += velocities[i][1] * dt + 0.5 * acc[i][1] * dt * dt
            positions[i][2] += velocities[i][2] * dt + 0.5 * acc[i][2] * dt * dt

        # 2. Compute new accelerations
        new_acc = _compute_accelerations(positions, masses, n)

        # 3. Update velocities: v += 0.5*(a_old + a_new)*dt
        for i in range(n):
            velocities[i][0] += 0.5 * (acc[i][0] + new_acc[i][0]) * dt
            velocities[i][1] += 0.5 * (acc[i][1] + new_acc[i][1]) * dt
            velocities[i][2] += 0.5 * (acc[i][2] + new_acc[i][2]) * dt

        acc = new_acc

        # Record positions (convert to AU for frontend)
        for i in range(n):
            trajectories[i].append([
                round(positions[i][0] / AU, 8),
                round(positions[i][1] / AU, 8),
                round(positions[i][2] / AU, 8),
            ])

    # Final energy for conservation check
    final_energy = _compute_total_energy(positions, velocities, masses, n)
    if initial_energy != 0:
        energy_ratio = final_energy / initial_energy
    else:
        energy_ratio = 1.0

    return {
        "trajectories": trajectories,
        "dt_seconds": round(dt, 2),
        "energy_conservation": round(energy_ratio, 6),
        "initial_energy": initial_energy,
        "final_energy": final_energy,
    }


# ── Public API ────────────────────────────────────────────────────────

def get_preset_systems() -> dict:
    """Return preset simulation systems."""
    cache_key = "presets"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    systems = []
    for sys_id, preset in PRESETS.items():
        systems.append({
            "id": sys_id,
            "name": preset["name"],
            "description": preset["description"],
            "body_count": len(preset["bodies"]),
            "body_names": [b["name"] for b in preset["bodies"]],
            "default_duration_days": preset["default_duration_days"],
            "default_steps": preset["default_steps"],
        })

    data = {"systems": systems, "total": len(systems)}
    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data


def run_simulation(system_id: str, duration_days: float = None, steps: int = None) -> dict:
    """Run N-body simulation for a preset system and return trajectory data."""
    if system_id not in PRESETS:
        return {"error": f"Unknown system: {system_id}. Use /api/nbody/presets to list available systems."}

    preset = PRESETS[system_id]
    if duration_days is None:
        duration_days = preset["default_duration_days"]
    if steps is None:
        steps = preset["default_steps"]

    # Clamp values for safety
    duration_days = max(0.1, min(duration_days, 200000))
    steps = max(100, min(steps, 10000))

    # Check cache
    cache_key = f"sim_{system_id}_{duration_days}_{steps}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    # Run simulation
    result = _run_verlet(preset["bodies"], duration_days, steps)

    # Build response
    bodies_out = []
    for i, body in enumerate(preset["bodies"]):
        bodies_out.append({
            "name": body["name"],
            "mass": body["mass"],
            "radius_km": body["radius_km"],
            "color": body["color"],
            "trajectory": result["trajectories"][i],
        })

    data = {
        "system": {"id": system_id, "name": preset["name"], "description": preset["description"]},
        "bodies": bodies_out,
        "duration_days": duration_days,
        "steps": steps,
        "dt_seconds": result["dt_seconds"],
        "energy_conservation": result["energy_conservation"],
    }

    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data


def run_custom_simulation(bodies: list[dict], duration_days: float, steps: int) -> dict:
    """Run simulation with user-defined bodies.

    Each body dict must have: name, mass, x, y, z, vx, vy, vz
    Optional: radius_km, color
    """
    if not bodies or len(bodies) < 2:
        return {"error": "At least 2 bodies are required."}
    if len(bodies) > 20:
        return {"error": "Maximum 20 bodies supported."}

    # Clamp values
    duration_days = max(0.1, min(duration_days, 200000))
    steps = max(100, min(steps, 10000))

    # Validate and normalize bodies
    bodies_data = []
    for i, b in enumerate(bodies):
        try:
            bodies_data.append({
                "name": b.get("name", f"Body {i+1}"),
                "mass": float(b["mass"]),
                "x": float(b.get("x", 0)),
                "y": float(b.get("y", 0)),
                "z": float(b.get("z", 0)),
                "vx": float(b.get("vx", 0)),
                "vy": float(b.get("vy", 0)),
                "vz": float(b.get("vz", 0)),
                "radius_km": float(b.get("radius_km", 1000)),
                "color": b.get("color", "#ffffff"),
            })
        except (KeyError, ValueError, TypeError) as e:
            return {"error": f"Invalid body at index {i}: {e}"}

    # Run simulation
    result = _run_verlet(bodies_data, duration_days, steps)

    # Build response
    bodies_out = []
    for i, body in enumerate(bodies_data):
        bodies_out.append({
            "name": body["name"],
            "mass": body["mass"],
            "radius_km": body["radius_km"],
            "color": body["color"],
            "trajectory": result["trajectories"][i],
        })

    return {
        "system": {"id": "custom", "name": "Custom System", "description": "User-defined N-body simulation"},
        "bodies": bodies_out,
        "duration_days": duration_days,
        "steps": steps,
        "dt_seconds": result["dt_seconds"],
        "energy_conservation": result["energy_conservation"],
    }
