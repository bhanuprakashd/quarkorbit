# Space Mission Planning Assistant — Deep Research Report

**Date:** 2026-03-18
**Purpose:** Comprehensive reference for designing and implementing a web-based AI Space Mission Planning Assistant using Claude API + FastAPI.

---

## 1. Public APIs & Data Sources

### 1.1 NASA JPL HORIZONS System

**Base URL:** `https://ssd.jpl.nasa.gov/api/horizons.api`
**Version:** 1.3 (June 2025)
**Method:** GET, no auth required
**Format:** `?format=json` or `?format=text`

**Key parameters:**

| Parameter | Description | Example |
|-----------|-------------|---------|
| `COMMAND` | Target body ID | `'499'` = Mars, `'399'` = Earth, `'1;'` = Ceres |
| `EPHEM_TYPE` | Output type | `OBSERVER`, `VECTORS`, `ELEMENTS`, `APPROACH`, `SPK` |
| `START_TIME` | Start date | `'2026-01-01'` |
| `STOP_TIME` | End date | `'2026-06-01'` |
| `STEP_SIZE` | Step interval | `'1 d'`, `'1 h'`, `'10 min'` |
| `CENTER` | Observer origin | `'500@399'` (geocenter), `'@ssb'` (solar system barycenter) |
| `OUT_UNITS` | Units | `KM-S`, `AU-D`, `KM-D` |

**EPHEM_TYPE use cases for mission planning:**
- `VECTORS` — Cartesian state vectors; use for trajectory propagation and programming
- `ELEMENTS` — Osculating orbital elements; use for celestial mechanics analysis
- `APPROACH` — Close approach tables to planets; use for encounter/flyby planning
- `SPK` — Binary SPK trajectory files; use for mission navigation and visualization plug-ins

**Example — Planetary position vectors for Mars:**
```
GET https://ssd.jpl.nasa.gov/api/horizons.api?format=json
  &COMMAND='499'&EPHEM_TYPE='VECTORS'&CENTER='@ssb'
  &START_TIME='2026-01-01'&STOP_TIME='2026-06-01'&STEP_SIZE='1%20d'
  &OBJ_DATA='NO'&MAKE_EPHEM='YES'&OUT_UNITS='AU-D'
```

**Important constraint:** NASA CORS policy prohibits embedding this API directly in a browser (no client-side calls). All requests must be proxied through a backend server.

**Major body IDs (common):**
- 10 = Sun, 199 = Mercury, 299 = Venus, 399 = Earth, 499 = Mars
- 599 = Jupiter, 699 = Saturn, 799 = Uranus, 899 = Neptune
- 301 = Moon, 401 = Phobos, 402 = Deimos

---

### 1.2 NASA JPL SSD/CNEOS Additional APIs

All at `https://ssd-api.jpl.nasa.gov/` — no auth, fair-use policy (one request at a time):

| API | Endpoint | Mission Relevance |
|-----|----------|-------------------|
| **Horizons** | `/api/horizons.api` | Ephemeris, state vectors, orbital elements |
| **Close Approach (CAD)** | `/cad.api` | Planetary encounter windows |
| **Scout** | `/scout.api` | Near-Earth object trajectory data |
| **SBDB** | `/sbdb.api` | Small-body database (asteroids/comets) |
| **Fireball** | `/fireball.api` | Entry events |
| **Mission Design** | `/mdesign.api` | Porkchop plots, launch window data |

**The `/mdesign.api` endpoint is directly relevant** — it returns porkchop plot data (C3 vs launch date vs arrival date for interplanetary missions).

---

### 1.3 NASA SPICE / SpiceyPy

- **spiceypy** v8.0.2 — Python wrapper for NASA NAIF CSPICE toolkit
- Used for high-fidelity mission navigation: reference frame transforms, spacecraft trajectory reconstruction, time system conversions
- Requires downloading SPICE kernel files (`.bsp`, `.tls`, `.pck`) from NAIF
- Overkill for MVP; poliastro already uses SPICE kernels under the hood via astropy

**Key SPICE kernel types:**
- SPK (spacecraft/planet ephemeris)
- PCK (planetary constants)
- LSK (leap second kernel)
- FK (frame kernel)

---

### 1.4 NASA api.nasa.gov

Base URL: `https://api.nasa.gov/` — Free API key (demo key: `DEMO_KEY`, rate-limited to 30 req/hour)

**Mission-planning-relevant endpoints:**

| API | Endpoint | Use Case |
|-----|----------|----------|
| **NeoWs** | `/neo/rest/v1/feed` | Near-Earth object tracking |
| **DONKI** | `/DONKI/CME` | Space weather (solar flares, CMEs) — critical for mission planning |
| **InSight** | `/insight_weather/` | Mars weather data |
| **Exoplanet Archive** | `exoplanetarchive.ipac.caltech.edu/TAP/sync` | TAP/ADQL SQL queries, live JSON |

**DONKI** is relevant for launch window go/no-go decisions (solar proton events can damage spacecraft).

---

### 1.5 Space-Track.org (TLE Catalog)

**Base URL:** `https://www.space-track.org`
**Auth:** Free account required; session cookie via POST
**Auth endpoint:** `POST /ajaxauth/login` with `identity=EMAIL&password=PASS`

**Key query patterns:**
```
# TLE for a specific satellite (NORAD ID)
GET /basicspacedata/query/class/gp/CATNR/25544/format/json

# All active LEO satellites (last 30 days)
GET /basicspacedata/query/class/gp/EPOCH/%3Enow-30/MEAN_MOTION/%3E11.25
    /ECCENTRICITY/%3C0.25/DATA_SET_TYPE/GP/orderby/NORAD_CAT_ID/format/json
```

TLEs from here feed directly into sgp4 for satellite position propagation.

---

### 1.6 CelesTrak

**URL:** `https://celestrak.org`
Free TLE catalog, no auth for basic queries.
**GP element sets:** `https://celestrak.org/SOCRATES/` (conjunction analysis)
TLE files available as plain text at `https://celestrak.org/SOCRATES/query.php`
Also provides station-keeping and catalog data for common satellites.

---

### 1.7 ESA/ESAC

- **Gaia Archive TAP:** `https://gea.esac.esa.int/tap-server/tap`
- **Planetary Science Archive:** `https://archives.esac.esa.int/psa/`
- **ESDC APIs:** Mission data for Mars Express, Rosetta, BepiColombo via IVOA TAP protocol
- Less directly useful for mission design compared to JPL; better for science data retrieval post-mission

---

## 2. Python Libraries for Orbital Mechanics

### 2.1 poliastro

| Property | Value |
|----------|-------|
| Latest version | 0.17.0 (PyPI shows 0.12.0 as pip-installable; docs show 0.17.0) |
| GitHub stars | 987 |
| **Status** | **ARCHIVED** (last push: Oct 2023, 142 open issues) |
| License | MIT |

**Capabilities (still fully functional, just unmaintained):**
- `Orbit.from_classical()` — create orbit from a, e, i, RAAN, argp, nu
- `Orbit.from_vectors()` — create orbit from r, v vectors
- `orbit.propagate(time)` — Kepler/cowell/farnocchia propagators
- `Hohmann(orbit_i, orbit_f)` — compute delta-v for Hohmann transfer
- `bielliptic(orbit_i, orbit_b, orbit_f)` — bi-elliptic transfer
- `lambert(k, r0, r, tof)` — Lambert's problem solver (two-point boundary)
- `Ephem.from_body(body, time_range)` — planetary ephemerides via SPICE
- `StaticOrbitPlotter`, `OrbitPlotter3D` — trajectory visualization

**Verdict:** Excellent for MVP; archived means use with pinned version, not for long-term production. Fork risk is low since it's pure Python with stable math.

---

### 2.2 astropy

| Property | Value |
|----------|-------|
| Latest version | 7.2.0 |
| Status | Actively maintained |
| License | BSD-3 |

**Mission-planning-relevant modules:**
- `astropy.time.Time` — time system conversions (UTC, TDB, TT, JD, MJD, ISO)
- `astropy.coordinates.SkyCoord` — celestial coordinate transforms (ICRS, GCRS, ITRS, Heliocentric)
- `astropy.coordinates.get_body_barycentric_posvel()` — planet positions without SPICE
- `astropy.units` — physical units (km, AU, m/s, rad, deg) with automatic conversion
- `astropy.constants` — GM values for all planets
- `astropy.io.fits` — reading mission data files

**Use in mission planning:** Astropy is the foundational layer. Use it for time handling, coordinate frames, and unit safety. poliastro depends on it.

---

### 2.3 python-sgp4

| Property | Value |
|----------|-------|
| Latest version | 2.25 |
| Status | Actively maintained |

**What it computes:**
- Propagates Earth satellite TLEs using SGP4/SDP4 algorithms (2020 update)
- Input: Two-line element set (TLE) strings
- Output: Position and velocity vectors in True Equator Mean Equinox (TEME) frame
- Handles drag, atmospheric, lunar/solar perturbations for LEO

```python
from sgp4.api import Satrec, WGS84
sat = Satrec.twoline2rv(line1, line2)
e, r, v = sat.sgp4(jd_epoch, fr)  # returns error, position(km), velocity(km/s)
```

**Use case:** Earth satellite tracking, constellation analysis, ISS pass prediction.

---

### 2.4 skyfield

| Property | Value |
|----------|-------|
| Latest version | 1.54 |
| Status | Actively maintained |
| Author | Brandon Rhodes |

**Capabilities:**
- High-accuracy planetary positions using DE421/DE440 ephemerides (no SPICE needed)
- TLE satellite propagation (wraps sgp4)
- Observer-based computations: rise/set times, azimuth/elevation, distance
- Time handling with UT1, UTC, TT, TDB
- Geometric, astrometric, apparent positions

```python
from skyfield.api import load
planets = load('de421.bsp')
earth, mars = planets['earth'], planets['mars']
ts = load.timescale()
t = ts.utc(2026, 1, 1)
astrometric = earth.at(t).observe(mars)
ra, dec, dist = astrometric.radec()
```

**Verdict for mission planning:** Best for ground-based observation windows, pass prediction, and initial planetary positioning. Simpler than SPICE for most uses.

---

### 2.5 pykep (ESA)

| Property | Value |
|----------|-------|
| Latest version | 2.6 |
| GitHub stars | 398 |
| Status | Actively maintained (last push: Dec 2024) |
| Author | ESA Advanced Concepts Team |

**Capabilities:**
- Lambert problem solver (`pykep.lambert_problem`)
- Multiple gravity assists (MGA trajectory optimization)
- Planet ephemerides (built-in, no SPICE required)
- `pykep.epoch` — time handling
- `pykep.planet.jpl_lp` — low-precision planetary positions
- `pykep.trajopt` — trajectory optimization module

**Key advantage over poliastro:** Not archived, actively developed by ESA, designed specifically for interplanetary trajectory design and optimization.

**Verdict:** Prefer pykep over poliastro for interplanetary mission design. Use poliastro for Earth orbit mechanics.

---

### 2.6 Other Relevant Libraries

| Library | Purpose | Status |
|---------|---------|--------|
| **spiceypy** v8.0.2 | Full NAIF CSPICE wrapper | Active |
| **orekit** (Java + Python) | High-fidelity orbit propagation (269 stars, active) | Active but complex |
| **open-space-toolkit-astrodynamics** | Flight profiles, orbit, attitude | Active (Mar 2026) |
| **scipy.optimize** | Trajectory optimization, Monte Carlo | Core SciPy, always available |
| **plotly / cesiumjs** | 3D orbital visualization in browser | Active |

---

## 3. What Mission Planning Actually Involves

### 3.1 Launch Window Calculation

A launch window is the time interval during which a spacecraft can depart and reach its target with acceptable delta-v. For interplanetary missions:

1. **Porkchop plot** — 2D contour plot of C3 (characteristic energy, km²/s²) vs launch date (x) and arrival date (y). Generated via `mdesign.api` or computed with Lambert solver over a grid.
2. **Synodic period** — time between favorable planet alignments. Earth-Mars synodic period ≈ 780 days (launch opportunities every ~26 months).
3. **Phase angle** — target planet must be at the right angular position relative to Earth at departure.

**Tools:** `pykep.lambert_problem` over date grids, or `ssd-api.jpl.nasa.gov/mdesign.api`

### 3.2 Delta-V Budget

Total delta-v = sum of all velocity changes needed:

| Phase | Delta-V (Earth-Mars example) |
|-------|------------------------------|
| Earth departure (TLI equiv.) | ~3.6 km/s above LEO |
| Mid-course corrections | 0.1–0.5 km/s |
| Mars orbit insertion (MOI) | ~0.9–2.5 km/s |
| Descent/landing | ~0.5–1.0 km/s |
| **Total** | **~5–6 km/s from LEO** |

**Tsiolkovsky rocket equation:** `Δv = Isp × g₀ × ln(m₀/mf)`

### 3.3 Hohmann Transfer

Most fuel-efficient two-impulse transfer between coplanar circular orbits:

```
Δv₁ = √(μ/r₁) × (√(2r₂/(r₁+r₂)) - 1)   # departure burn
Δv₂ = √(μ/r₂) × (1 - √(2r₁/(r₁+r₂)))   # arrival burn
Transfer time = π × √((r₁+r₂)³ / (8μ))
```

**poliastro:** `from poliastro.maneuver import Hohmann; man = Hohmann(orbit_i, orbit_f)`

### 3.4 Lambert's Problem

Given two position vectors r₁, r₂ and a time of flight, find the transfer orbit. This is the core of interplanetary trajectory computation.

**pykep:** `l = pykep.lambert_problem(r1, r2, tof, mu)`
**poliastro:** `from poliastro.iod import izzo; v0, v1 = izzo(k, r0, r, tof)`

### 3.5 Gravity Assists / Flybys

Spacecraft gains/loses velocity by flying close to a planet. The trajectory bends around the planet; in the heliocentric frame, speed changes by up to 2× planet's orbital velocity.

**Tools:** pykep MGA (multiple gravity assist) module. Requires defining sequence (e.g., Earth → Venus → Earth → Jupiter) and optimizing timing.

### 3.6 Mission Phases

1. **Launch** — from ground to parking orbit (LEO/GTO)
2. **Cruise** — heliocentric transfer trajectory
3. **Mid-course correction (MCC)** — trajectory correction maneuvers
4. **Arrival** — orbit insertion burn (MOI, LOI, etc.)
5. **Science operations** — orbit maintenance, attitude control
6. **End of life** — deorbit or graveyard orbit

### 3.7 Coverage Analysis (Earth Observation)

For satellite constellations:
- **Ground track** — sub-satellite path; depends on inclination and altitude
- **Access windows** — when satellite has line-of-sight to a ground target
- **Revisit time** — time between successive passes over same location

**Tools:** sgp4 for TLE propagation, then geometry checks (elevation angle > threshold).

---

## 4. Claude API + Tool Use Pattern

### 4.1 How Tool Use Works

1. Define tools as JSON schema array in the API request
2. Send `POST /v1/messages` with `tools` array + conversation `messages`
3. If `response.stop_reason == "tool_use"`: extract `tool_use` blocks (each has `id`, `name`, `input`)
4. Execute tool locally; collect results
5. Append two messages to history:
   - `{"role": "assistant", "content": response.content}` (contains the tool_use block)
   - `{"role": "user", "content": [{"type": "tool_result", "tool_use_id": id, "content": result_string}]}`
6. POST again; repeat until `stop_reason == "end_turn"`

**Key constraint:** `tool_result` blocks must come FIRST in the user message content array. Any explanatory text must come after.

### 4.2 Tool Definition Structure

```python
tools = [
    {
        "name": "get_planetary_positions",
        "description": "Fetch planet position vectors from JPL HORIZONS for a date range. Returns Cartesian state vectors in AU. Use for computing transfer orbits.",
        "input_schema": {
            "type": "object",
            "properties": {
                "body": {"type": "string", "description": "Planet name or HORIZONS ID (e.g., 'Mars' or '499')"},
                "start_date": {"type": "string", "description": "ISO date, e.g. '2026-01-01'"},
                "end_date": {"type": "string", "description": "ISO date"},
                "step_size": {"type": "string", "description": "Step size e.g. '1 d', '1 h'"}
            },
            "required": ["body", "start_date", "end_date"]
        }
    }
]
```

### 4.3 Recommended Tools for Mission Planning Assistant

| Tool Name | What It Does | Backend Implementation |
|-----------|-------------|----------------------|
| `get_planetary_positions` | Planet state vectors over time | JPL HORIZONS VECTORS API |
| `compute_hohmann_transfer` | Delta-v for Earth orbit changes | poliastro `Hohmann` maneuver |
| `compute_lambert_arc` | Transfer orbit between two points | pykep `lambert_problem` |
| `get_launch_windows` | Porkchop plot data / optimal windows | JPL `/mdesign.api` or pykep grid search |
| `propagate_orbit` | Propagate orbit forward in time | poliastro `orbit.propagate()` |
| `get_tle_data` | Fetch TLE for a satellite | Space-Track API |
| `propagate_satellite` | Position/velocity from TLE | sgp4 |
| `compute_delta_v_budget` | Total mission delta-v estimate | Tsiolkovsky + phase breakdown |
| `get_space_weather` | Solar events, radiation environment | NASA DONKI API |
| `estimate_propellant_mass` | Rocket equation for given delta-v | Pure math (Tsiolkovsky) |

### 4.4 FastAPI Backend Pattern

```
POST /api/chat
  Body: { session_id: str, message: str, history: [...] }

  Internal loop:
    while True:
        response = anthropic.messages.create(model, messages, tools)
        if response.stop_reason == "end_turn": return response
        if response.stop_reason == "tool_use":
            for block in response.content:
                if block.type == "tool_use":
                    result = dispatch_tool(block.name, block.input)
                    append tool_result to messages
            continue
```

**Recommended model:** `claude-opus-4-6` for complex multi-tool mission planning queries; `claude-sonnet-4-6` for simpler/faster responses.

**Streaming variant:** Use `stream=True` with `anthropic.messages.stream()` context manager; forward SSE to frontend via FastAPI `StreamingResponse`.

---

## 5. Existing Open Source Tools

### 5.1 GMAT (General Mission Analysis Tool)

- **Source:** NASA GSFC, open source (Apache 2.0)
- **GitHub:** `ChristopherRabotin/GMAT` — 56 stars, last push Jun 2024
- **Interface:** GUI (wxWidgets) + script language (.script files)
- **API usability:** GMAT exposes a Python API (`import gmat_py`) since R2022a, but requires GMAT installation; not easily embeddable in a web service
- **Verdict for MVP:** Too heavy. Use as inspiration for what computations to expose; don't integrate directly.

### 5.2 OpenMDAO

- **GitHub:** `OpenMDAO/OpenMDAO` — 705 stars, actively maintained (pushed Mar 2026)
- **Purpose:** Multidisciplinary Design Analysis and Optimization (MDAO) framework from NASA Glenn
- **Relevance:** Used with `dymos` (trajectory optimization library built on OpenMDAO) for optimal trajectory problems
- **Verdict:** Relevant for advanced trajectory optimization (optimal control); overkill for MVP but worth knowing for `dymos` integration later.

### 5.3 dymos

- Built on OpenMDAO; solves optimal control problems for trajectories
- Can minimize delta-v, time of flight, or propellant mass
- More accessible than direct GMAT integration for a Python backend

### 5.4 Orekit (Java / Python)

- **GitHub:** `CS-SI/Orekit` — 269 stars, pushed Mar 2026 (very active)
- **Python bindings:** `orekit_python_artifacts` package via JVM (requires Java)
- High-fidelity propagation with perturbations (J2, drag, solar pressure, third-body)
- **Verdict:** Most professional-grade open source option. Complex setup (JVM dependency). Consider for post-MVP.

### 5.5 Monte Carlo Trajectory Optimization

- Not a single library; typically done with `scipy.optimize.minimize` (gradient-based) or `scipy.optimize.differential_evolution` (global)
- pykep has built-in optimization for MGA trajectories using pygmo (ESA's parallel global optimizer)
- For MVP: skip Monte Carlo; use analytical solutions (Hohmann, Lambert)
- For advanced: `pygmo` + `pykep` for multi-flyby optimization

---

## 6. Realistic MVP Scope (1–2 Weeks)

### What Is Achievable

**Week 1: Backend + Core Computations**

1. **FastAPI app** with `/api/chat` endpoint (tool-use loop with Claude)
2. **Tool: `get_planetary_positions`** — proxy to JPL HORIZONS VECTORS API (1 day)
3. **Tool: `compute_hohmann_transfer`** — analytical formula or poliastro (0.5 days)
4. **Tool: `compute_lambert_arc`** — pykep lambert_problem (1 day)
5. **Tool: `estimate_propellant_mass`** — Tsiolkovsky equation (0.5 days)
6. **Tool: `get_launch_windows`** — porkchop via `/mdesign.api` or pykep grid (1 day)

**Week 2: Frontend + Polish**

1. **React/Next.js chat UI** — chat interface with markdown rendering (2 days)
2. **Orbit visualizer** — plotly or cesium.js 3D orbit plot (1–2 days)
3. **Session management** — conversation history in FastAPI (0.5 days)
4. **Deployment** — Railway (backend) + Vercel (frontend) (0.5 days)

### Feature Set for MVP

| Feature | Feasible in MVP? | Notes |
|---------|-----------------|-------|
| Hohmann transfer calc | Yes | Pure math, <1h to implement |
| Delta-v budget estimate | Yes | Analytical formulas |
| Earth-Mars launch window | Yes | pykep or `/mdesign.api` |
| Planetary positions | Yes | HORIZONS API |
| Satellite TLE propagation | Yes | sgp4 |
| Orbit visualization (2D) | Yes | matplotlib or plotly |
| 3D trajectory animation | Stretch | Cesium.js, complex |
| Gravity assist optimization | No | Too complex for MVP |
| High-fidelity perturbations | No | Orekit/GMAT territory |
| Coverage analysis | Stretch | sgp4 + geometry |

### Recommended Tech Stack

```
Backend:
  - Python 3.11+
  - FastAPI + uvicorn
  - anthropic (Claude claude-sonnet-4-6 / claude-opus-4-6)
  - pykep==2.6        # Lambert, interplanetary
  - poliastro==0.17.0 # Hohmann, Earth orbit (pinned, archived)
  - astropy==7.2.0    # Time/coords/units
  - skyfield==1.54    # Planetary positions, simpler than SPICE
  - sgp4==2.25        # TLE propagation
  - requests          # HORIZONS/DONKI API calls
  - numpy, scipy      # Math backbone

Frontend:
  - Next.js 14 + TypeScript
  - Tailwind CSS
  - react-markdown (chat rendering)
  - Plotly.js or Recharts (orbit plots)
  - Optional: Cesium.js / Resium (3D)
```

### Key Implementation Notes

1. **HORIZONS CORS restriction:** Must proxy through FastAPI backend — never call from browser.
2. **poliastro archived:** Pin to `0.17.0`, works fine. Consider migrating critical functions to pykep long-term.
3. **Space-Track rate limits:** 200 queries/minute max; cache TLE data aggressively (TLEs valid ~2 weeks).
4. **DONKI free tier:** 1000 requests/hour with API key from api.nasa.gov.
5. **Claude tool descriptions matter:** Verbose, specific descriptions dramatically improve tool selection accuracy. Include units, data formats, and when NOT to use each tool.
6. **Session state:** Store full conversation history server-side keyed by session_id; Claude needs full context to reason about multi-step missions.
7. **Tool result formatting:** Return structured JSON strings from tools, not raw API responses — Claude processes them better.

### Minimal Working Example Flow

User: "How much delta-v do I need to get from LEO to Mars in 2026?"

1. Claude calls `get_launch_windows(origin="Earth", destination="Mars", year=2026)`
2. Backend queries `/mdesign.api` → returns optimal launch window (e.g., Nov 2026, C3=8.2 km²/s²)
3. Claude calls `compute_delta_v_budget(departure_c3=8.2, arrival_body="Mars", mission_type="orbit_insertion")`
4. Backend computes: departure Δv from LEO (~3.6 km/s) + MOI (~0.9 km/s) = ~4.5 km/s
5. Claude synthesizes: "The optimal launch window is November 2026. You'll need approximately 4.5 km/s total delta-v from LEO..."

This entire flow is implementable in ~3 days of backend work.

---

## Summary Reference Card

| Area | Primary Choice | Backup |
|------|---------------|--------|
| Ephemeris data | JPL HORIZONS (`/api/horizons.api`) | skyfield + DE440 |
| Interplanetary trajectories | pykep 2.6 | poliastro 0.17.0 |
| Earth satellites | sgp4 2.25 | skyfield |
| Time/coordinates | astropy 7.2.0 | skyfield |
| TLE catalog | Space-Track.org | CelesTrak |
| Space weather | NASA DONKI API | — |
| Launch windows | JPL `/mdesign.api` | pykep grid search |
| AI backbone | Claude claude-opus-4-6 (complex) / claude-sonnet-4-6 (fast) | — |
| Visualization | Plotly.js | Cesium.js |
| Deployment | Railway + Vercel | Render + Netlify |
