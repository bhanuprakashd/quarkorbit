# Mission Planning Assistant Design

> **Status**: Approved for implementation

**Goal:** A conversational AI assistant that answers real space mission planning questions using actual orbital mechanics computations — delta-V budgets, launch windows, Hohmann transfers, and interplanetary trajectories.

**Architecture:** FastAPI backend with a Claude-powered tool-use loop; five computation tools backed by pykep + skyfield. Single Next.js chat page on Vercel. No new infrastructure — same Railway + Vercel stack as the research tool.

**Tech Stack:** Python/FastAPI (Railway), pykep 2.6 (ESA), skyfield 1.54, anthropic SDK (`claude-sonnet-4-6`), Next.js 14 TypeScript (Vercel)

---

## 1. Backend Module (`tools/mission_planner.py`)

### Library Dependencies (add to `requirements.txt`)
```
pykep==2.6
skyfield==1.54
anthropic>=0.40.0
```

### Five Tools Given to Claude

#### Tool 1: `hohmann_transfer`
Compute delta-V and transfer time between two circular Earth orbits.

**Input schema:**
```json
{
  "r1_km": "number — departure orbit radius from Earth center (km). LEO = 6771, GEO = 42164",
  "r2_km": "number — arrival orbit radius from Earth center (km). Must be > r1_km for outbound."
}
```

**Output:**
```json
{
  "r1_km": 6771,
  "r2_km": 42164,
  "dv1_km_s": 2.42,
  "dv2_km_s": 1.47,
  "total_dv_km_s": 3.89,
  "transfer_time_days": 5.25
}
```

**Implementation using vis-viva equation:**
```python
import math

MU_EARTH = 398600.4418  # km³/s²

def hohmann_transfer(r1_km: float, r2_km: float) -> dict:
    if r1_km <= 0 or r2_km <= 0:
        return {"error": "Radii must be positive"}
    if r1_km == r2_km:
        return {"error": "r1 and r2 must be different"}

    # Semi-major axis of transfer ellipse
    a = (r1_km + r2_km) / 2.0

    # Velocities on transfer ellipse at periapsis and apoapsis
    v_circ1 = math.sqrt(MU_EARTH / r1_km)
    v_circ2 = math.sqrt(MU_EARTH / r2_km)
    v_t1 = math.sqrt(MU_EARTH * (2.0 / r1_km - 1.0 / a))
    v_t2 = math.sqrt(MU_EARTH * (2.0 / r2_km - 1.0 / a))

    dv1 = abs(v_t1 - v_circ1)
    dv2 = abs(v_circ2 - v_t2)

    # Transfer time = half the period of the ellipse
    transfer_time_s = math.pi * math.sqrt(a**3 / MU_EARTH)
    transfer_time_days = transfer_time_s / 86400.0

    return {
        "r1_km": r1_km,
        "r2_km": r2_km,
        "dv1_km_s": round(dv1, 4),
        "dv2_km_s": round(dv2, 4),
        "total_dv_km_s": round(dv1 + dv2, 4),
        "transfer_time_days": round(transfer_time_days, 2),
    }
```

**Note:** Do NOT use this tool for lunar missions. The Moon is not in a circular Earth orbit and lunar gravity is not accounted for. Use `delta_v_budget` with `mission_type=lunar` instead.

---

#### Tool 2: `lambert_trajectory`
Compute delta-V for an interplanetary transfer between two specific dates.

**Input schema:**
```json
{
  "departure_body": "string — planet name e.g. 'earth', 'mars', 'venus', 'jupiter'",
  "arrival_body": "string — planet name",
  "departure_date": "string — ISO date YYYY-MM-DD",
  "arrival_date": "string — ISO date YYYY-MM-DD. Must be after departure_date."
}
```

**Output:**
```json
{
  "departure_body": "earth",
  "arrival_body": "mars",
  "departure_date": "2026-06-15",
  "arrival_date": "2026-12-01",
  "tof_days": 169,
  "dv_departure_km_s": 3.61,
  "dv_arrival_km_s": 0.98,
  "total_dv_km_s": 4.59
}
```

**Implementation:**
```python
import pykep as pk
from datetime import datetime

PLANET_MAP = {
    "mercury": "mercury", "venus": "venus", "earth": "earth",
    "mars": "mars", "jupiter": "jupiter", "saturn": "saturn",
    "uranus": "uranus", "neptune": "neptune",
}

def lambert_trajectory(departure_body: str, arrival_body: str,
                       departure_date: str, arrival_date: str) -> dict:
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

    p1 = pk.planet.jpl_lp(PLANET_MAP[db])
    p2 = pk.planet.jpl_lp(PLANET_MAP[ab])

    r1, v1 = p1.eph(t1)
    r2, v2 = p2.eph(t2)

    try:
        lambert = pk.lambert_problem(r1=r1, r2=r2, tof=tof_s, mu=pk.MU_SUN)
    except Exception:
        return {"error": "No valid Lambert solution for these dates and bodies"}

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
```

---

#### Tool 3: `launch_windows`
Return top 5 lowest delta-V launch windows for a mission within a date range.

**Input schema:**
```json
{
  "departure_body": "string — planet name",
  "arrival_body": "string — planet name",
  "year_start": "integer — e.g. 2026",
  "year_end": "integer — e.g. 2027. Maximum range: 2 years."
}
```

**Output:**
```json
{
  "departure_body": "earth",
  "arrival_body": "mars",
  "windows": [
    { "departure_date": "2026-06-15", "arrival_date": "2026-12-01", "tof_days": 169, "total_dv_km_s": 4.59 },
    ...
  ],
  "best_window": { "departure_date": "...", ... },
  "note": "Computed over 2026-01-01 to 2027-12-31"
}
```

**Implementation — performance-capped grid search:**
- Departure grid: every **14 days** (not 7) over the date range
- TOF grid: 60, 90, 120, 150, 180, 210, 240, 300 days (8 values)
- Hard cap: if `year_end - year_start > 2`, return `{"error": "Maximum search range is 2 years"}`
- A 2-year search = ~52 departure dates × 8 TOF = ~416 Lambert solves. Each pykep solve is <1 ms → total <500 ms, well within Railway's 30 s timeout.
- Skip Lambert solves that throw exceptions (no valid solution).
- Return top 5 by `total_dv_km_s` + `best_window` (lowest overall).

---

#### Tool 4: `planetary_positions`
Return positions of planets at a given date.

**Input schema:**
```json
{
  "bodies": ["string"] — planet names, e.g. ["mars", "jupiter"],
  "date": "string — ISO date YYYY-MM-DD or 'today'"
}
```

**Output:**
```json
{
  "date": "2026-03-18",
  "positions": [
    {
      "body": "mars",
      "distance_from_sun_au": 1.42,
      "distance_from_earth_au": 1.18,
      "ra_hours": 5.23,
      "dec_deg": 24.1
    }
  ]
}
```

**Implementation:** Use skyfield built-in ephemeris (no external API call):
```python
from skyfield.api import load
from skyfield.data import mpc

ts = load.timescale()
planets = load('de421.bsp')  # downloads once, ~17 MB, cached

def planetary_positions(bodies: list, date: str) -> dict:
    # parse date, get skyfield Time object
    # for each body: planets[body].at(t).observe(planets['earth']).apparent()
    # return RA, Dec, distance
```

---

#### Tool 5: `delta_v_budget`
Return a structured full-mission delta-V budget with phase breakdown.

**Input schema:**
```json
{
  "mission_type": "string — one of: earth_orbit, lunar, interplanetary, gto_to_geo",
  "destination": "string — e.g. 'LEO 400km', 'Mars', 'GEO', 'Moon'",
  "departure_date": "string — optional ISO date, used for interplanetary missions"
}
```

**Output:**
```json
{
  "mission_type": "interplanetary",
  "destination": "Mars",
  "phases": [
    { "phase": "Launch to LEO",          "dv_km_s": 9.4,  "notes": "Typical rocket ascent" },
    { "phase": "Trans-Mars Injection",   "dv_km_s": 3.6,  "notes": "Computed via Lambert" },
    { "phase": "Mars Orbit Insertion",   "dv_km_s": 1.0,  "notes": "Aerobraking saves ~0.5 km/s" },
    { "phase": "Descent/Landing",        "dv_km_s": 0.0,  "notes": "Aerobraking + retrorockets" }
  ],
  "total_dv_km_s": 14.0,
  "propellant_fraction": 0.76,
  "isp_assumed_s": 450,
  "notes": "Propellant fraction via Tsiolkovsky: 1 - exp(-dv / (Isp * g0))"
}
```

**Propellant fraction:** Tsiolkovsky rocket equation: `mf/m0 = exp(-delta_v / (Isp * g0))`, so `propellant_fraction = 1 - exp(-delta_v / (Isp * 9.80665e-3))` (km/s units).

Use `Isp=450s` for chemical propulsion (default), `Isp=3000s` for electric (note in response if used).

---

### TOOL_DEFINITIONS (full Anthropic format)

This is the exact list passed as `tools=` to the API:

```python
TOOL_DEFINITIONS = [
    {
        "name": "hohmann_transfer",
        "description": "Calculate delta-V and transfer time for a Hohmann transfer between two circular Earth orbits. Use for Earth orbit changes (LEO→GEO, LEO→MEO, etc.). Do NOT use for lunar or interplanetary missions.",
        "input_schema": {
            "type": "object",
            "properties": {
                "r1_km": {"type": "number", "description": "Departure orbit radius from Earth center in km. LEO=6771, GEO=42164."},
                "r2_km": {"type": "number", "description": "Arrival orbit radius from Earth center in km."},
            },
            "required": ["r1_km", "r2_km"],
        },
    },
    {
        "name": "lambert_trajectory",
        "description": "Calculate delta-V for an interplanetary trajectory between two planets on specific dates. Returns transfer delta-V at departure and arrival.",
        "input_schema": {
            "type": "object",
            "properties": {
                "departure_body": {"type": "string", "description": "Departure planet name (lowercase): earth, mars, venus, jupiter, saturn, uranus, neptune."},
                "arrival_body": {"type": "string", "description": "Arrival planet name (lowercase)."},
                "departure_date": {"type": "string", "description": "Departure date in YYYY-MM-DD format."},
                "arrival_date": {"type": "string", "description": "Arrival date in YYYY-MM-DD format. Must be after departure_date."},
            },
            "required": ["departure_body", "arrival_body", "departure_date", "arrival_date"],
        },
    },
    {
        "name": "launch_windows",
        "description": "Find the best launch windows (lowest delta-V) for an interplanetary mission within a date range. Returns top 5 windows.",
        "input_schema": {
            "type": "object",
            "properties": {
                "departure_body": {"type": "string", "description": "Departure planet name (lowercase)."},
                "arrival_body": {"type": "string", "description": "Arrival planet name (lowercase)."},
                "year_start": {"type": "integer", "description": "Start year for search (e.g. 2026)."},
                "year_end": {"type": "integer", "description": "End year for search. Maximum range is 2 years from year_start."},
            },
            "required": ["departure_body", "arrival_body", "year_start", "year_end"],
        },
    },
    {
        "name": "planetary_positions",
        "description": "Get current or future positions of planets — distance from Sun, distance from Earth, right ascension, declination.",
        "input_schema": {
            "type": "object",
            "properties": {
                "bodies": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "List of planet names (lowercase): mercury, venus, mars, jupiter, saturn, uranus, neptune.",
                },
                "date": {"type": "string", "description": "Date in YYYY-MM-DD format, or 'today'."},
            },
            "required": ["bodies", "date"],
        },
    },
    {
        "name": "delta_v_budget",
        "description": "Get a structured full-mission delta-V budget with phase breakdown and propellant fraction estimate.",
        "input_schema": {
            "type": "object",
            "properties": {
                "mission_type": {"type": "string", "description": "One of: earth_orbit, lunar, interplanetary, gto_to_geo."},
                "destination": {"type": "string", "description": "Mission destination, e.g. 'LEO 400km', 'Mars', 'GEO', 'Moon'."},
                "departure_date": {"type": "string", "description": "Optional ISO date for interplanetary missions. Used to compute actual Lambert delta-V."},
            },
            "required": ["mission_type", "destination"],
        },
    },
]
```

---

### Claude Tool-Use Loop

```python
import anthropic
import json

ANTHROPIC_API_KEY = os.environ["ANTHROPIC_API_KEY"]
client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)

MODEL = "claude-sonnet-4-6"  # Use this exact string
MAX_MESSAGES = 40  # Truncate to last 40 messages if conversation exceeds this

SYSTEM_PROMPT = """You are MissionAI, an expert space mission planning assistant at QuarkOrbit.
You help scientists, engineers and students plan space missions.
When asked about delta-V, launch windows, or trajectories, always use the tools to compute exact values.
Present results clearly with units. Explain the physics briefly after giving numbers.
Use km/s for velocities, days for durations, AU for interplanetary distances."""

TOOL_DISPATCH = {
    "hohmann_transfer": hohmann_transfer,
    "lambert_trajectory": lambert_trajectory,
    "launch_windows": launch_windows,
    "planetary_positions": planetary_positions,
    "delta_v_budget": delta_v_budget,
}

async def chat(messages: list[dict]) -> dict:
    """
    Run one turn of the Claude tool-use loop.
    Returns: { "response": str, "tool_calls": list[dict] }
    """
    # Truncate conversation to avoid context overflow
    if len(messages) > MAX_MESSAGES:
        messages = messages[-MAX_MESSAGES:]

    tool_calls_made = []

    while True:
        response = client.messages.create(
            model=MODEL,
            max_tokens=2048,
            system=SYSTEM_PROMPT,
            tools=TOOL_DEFINITIONS,
            messages=messages,
        )

        if response.stop_reason == "end_turn":
            # Extract text block — fall back to empty string if none
            text = next(
                (b.text for b in response.content if hasattr(b, "text")),
                ""
            )
            return {"response": text, "tool_calls": tool_calls_made}

        elif response.stop_reason == "tool_use":
            messages = list(messages)  # copy to avoid mutating input
            messages.append({"role": "assistant", "content": response.content})

            tool_results = []
            for block in response.content:
                if block.type == "tool_use":
                    fn = TOOL_DISPATCH.get(block.name)
                    if fn is None:
                        result = {"error": f"Unknown tool: {block.name}"}
                    else:
                        try:
                            result = fn(**block.input)
                        except Exception as e:
                            result = {"error": str(e)}

                    tool_calls_made.append({
                        "tool": block.name,
                        "input": block.input,
                        "result": result,
                    })
                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": json.dumps(result),
                    })

            messages.append({"role": "user", "content": tool_results})

        else:
            # Handles "max_tokens", "stop_sequence", or any future stop reasons
            raise RuntimeError(f"Unexpected stop_reason: {response.stop_reason}")
```

---

## 2. API Endpoint (`main.py`)

```
POST /api/mission-planner/chat
Content-Type: application/json

Request body:
{
  "messages": [
    { "role": "user", "content": "What delta-V do I need to reach Mars?" }
  ]
}

Response body (200):
{
  "response": "To reach Mars in 2026, you need approximately...",
  "tool_calls": [
    {
      "tool": "launch_windows",
      "input": { "departure_body": "earth", "arrival_body": "mars", "year_start": 2026, "year_end": 2027 },
      "result": { "windows": [...], "best_window": {...} }
    }
  ]
}

Response body (400):
{ "detail": "messages list is required and must be non-empty" }

Response body (503):
{ "detail": "AI service temporarily unavailable" }
```

**Validation:** Reject if `messages` is missing or empty. No other validation needed — Claude handles bad questions gracefully.

**No streaming in MVP.** Regular JSON response. Frontend shows a loading spinner while waiting.

---

## 3. Frontend

### New page: `app/tools/mission-planner/page.tsx`

**React state variables:**
```typescript
const [messages, setMessages] = useState<Message[]>([])     // conversation history
const [input, setInput] = useState('')                       // current input field value
const [isLoading, setIsLoading] = useState(false)            // waiting for response
const [toolCalls, setToolCalls] = useState<ToolCall[][]>([]) // per-message tool calls
```

**TypeScript interfaces:**
```typescript
interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface ToolCall {
  tool: string
  input: Record<string, unknown>
  result: Record<string, unknown>
}
```

**Layout:**
- Full-height chat interface (no sidebar)
- Starter prompt cards (4) shown when `messages.length === 0`
- Message list: user messages right-aligned, assistant messages left-aligned with markdown
- Tool call cards rendered above each assistant message that triggered them
- Fixed input bar at the bottom (textarea + send button)
- Loading state: spinner in assistant bubble with "Computing..." text
- **No streaming** — show spinner until full response arrives

**Starter prompts:**
1. "What delta-V do I need to reach Mars in August 2026?"
2. "Calculate a Hohmann transfer from LEO (400 km) to GEO"
3. "What are the best launch windows to Jupiter in 2026-2027?"
4. "Give me the full delta-V budget for a lunar mission"

**Tool call card formats** (one per tool, shown inline above assistant response):

`hohmann_transfer`:
```
⚙ Hohmann Transfer  r1=6,771 km → r2=42,164 km
  ΔV₁: 2.42 km/s  |  ΔV₂: 1.47 km/s  |  Total: 3.89 km/s  |  Transfer: 5.25 days
```

`lambert_trajectory`:
```
⚙ Lambert Trajectory  Earth → Mars
  Depart: 2026-06-15  |  Arrive: 2026-12-01  |  ToF: 169 days
  ΔV dep: 3.61 km/s  |  ΔV arr: 0.98 km/s  |  Total: 4.59 km/s
```

`launch_windows`:
```
⚙ Launch Windows  Earth → Mars  (2026–2027)
  Best: 2026-06-15 → 2026-12-01  |  Total ΔV: 4.59 km/s
  [5 windows found]
```

`planetary_positions`:
```
⚙ Planetary Positions  2026-03-18
  Mars: 1.42 AU from Sun  |  1.18 AU from Earth
  Jupiter: 5.12 AU from Sun  |  4.80 AU from Earth
```

`delta_v_budget`:
```
⚙ Delta-V Budget  Interplanetary → Mars
  Total: 14.0 km/s  |  Propellant fraction: 76%  (Isp=450s)
  [4 phases]
```

---

### New proxy: `app/api/mission-planner/route.ts`
- `POST` — forwards body to `BACKEND_URL/api/mission-planner/chat`
- No caching (`cache: 'no-store'`)
- Returns backend response as-is

### Products page update
- The "Mission Planning Assistant" card gets an `href="/tools/mission-planner"` and a "Launch Tool →" button replacing the existing static content

---

## 4. Environment Variables

| Variable | Where | Notes |
|----------|-------|-------|
| `ANTHROPIC_API_KEY` | Railway env var | Set in Railway dashboard. Never committed to git. |

No frontend env vars needed — all Claude calls go server-side via Railway.

---

## 5. Error Handling

| Error | Handling |
|-------|----------|
| Anthropic API down/key missing | Catch `anthropic.APIError`, return 503 |
| Lambert no-solution | pykep exception caught, return `{"error": "No valid trajectory..."}`, Claude explains |
| Unknown planet name | Return `{"error": "Unknown body: X"}`, Claude suggests valid names |
| r1 == r2 in Hohmann | Return `{"error": "r1 and r2 must be different"}` |
| `launch_windows` range > 2 years | Return `{"error": "Maximum search range is 2 years"}` |
| `stop_reason` not end_turn/tool_use | Raise RuntimeError, returns 503 to frontend |
| messages list empty | FastAPI 400 validation error |
| Text block missing on end_turn | Fall back to `""`, Claude won't normally do this |

---

## 6. Tests (`test_mission_planner.py`)

**Unit tests (no network):**
```python
def test_hohmann_leo_to_geo():
    result = hohmann_transfer(r1_km=6771, r2_km=42164)
    assert abs(result["total_dv_km_s"] - 3.89) < 0.1
    assert abs(result["transfer_time_days"] - 5.25) < 0.2
    assert result["dv1_km_s"] > 0 and result["dv2_km_s"] > 0

def test_hohmann_invalid_same_radius():
    result = hohmann_transfer(r1_km=6771, r2_km=6771)
    assert "error" in result

def test_hohmann_negative_radius():
    result = hohmann_transfer(r1_km=-100, r2_km=42164)
    assert "error" in result

def test_lambert_invalid_dates():
    result = lambert_trajectory("earth", "mars", "2026-12-01", "2026-06-01")
    assert "error" in result  # arrival before departure

def test_lambert_unknown_body():
    result = lambert_trajectory("earth", "pluto", "2026-06-01", "2027-01-01")
    assert "error" in result

def test_delta_v_budget_lunar():
    result = delta_v_budget("lunar", "Moon")
    assert "phases" in result
    assert result["total_dv_km_s"] > 0
    assert 0 < result["propellant_fraction"] < 1

def test_launch_windows_range_exceeded():
    result = launch_windows("earth", "mars", 2026, 2030)
    assert "error" in result

def test_planetary_positions_today():
    result = planetary_positions(["mars"], "today")
    assert "positions" in result
    assert result["positions"][0]["body"] == "mars"
    assert result["positions"][0]["distance_from_sun_au"] > 0
```

**Integration tests (require network + ANTHROPIC_API_KEY):**
```python
@pytest.mark.skipif(not os.environ.get("ANTHROPIC_API_KEY"), reason="No API key")
def test_chat_hohmann_question():
    result = asyncio.run(chat([
        {"role": "user", "content": "Calculate a Hohmann transfer from LEO 400km to GEO"}
    ]))
    assert "response" in result
    assert len(result["tool_calls"]) > 0
    assert result["tool_calls"][0]["tool"] == "hohmann_transfer"

@pytest.mark.skipif(not os.environ.get("ANTHROPIC_API_KEY"), reason="No API key")
def test_chat_returns_numbers():
    result = asyncio.run(chat([
        {"role": "user", "content": "What is the delta-V for a Hohmann transfer from 400km to 1000km altitude?"}
    ]))
    assert "km/s" in result["response"]
```

---

## 7. File Summary

| File | Change |
|------|--------|
| `quarkorbit-backend/tools/__init__.py` | NEW — empty |
| `quarkorbit-backend/tools/mission_planner.py` | NEW — all 5 tool functions + TOOL_DEFINITIONS + chat() loop |
| `quarkorbit-backend/main.py` | Add `POST /api/mission-planner/chat` endpoint |
| `quarkorbit-backend/requirements.txt` | Add `pykep==2.6`, `skyfield==1.54`, `anthropic>=0.40.0` |
| `quarkorbit-backend/test_mission_planner.py` | NEW — 9 unit tests + 2 integration tests |
| `quarkorbit/app/api/mission-planner/route.ts` | NEW — Next.js POST proxy |
| `quarkorbit/app/tools/mission-planner/page.tsx` | NEW — chat UI with tool call cards |
| `quarkorbit/app/products/page.tsx` | Add href + "Launch Tool →" to Mission Planning Assistant card |
