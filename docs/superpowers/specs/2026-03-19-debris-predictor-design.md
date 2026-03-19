# Debris Predictor Backend Design

**Goal:** Implement the `GET /api/debris` backend endpoint and wire up the products page link to make the fully-built debris predictor frontend functional.

**Architecture:** One new backend tool module (`debris_predictor.py`) fetches NASA NeoWs close-approach data for the next 7 days, transforms it to the frontend schema with computed risk scores and trajectory points, and caches results for 1 hour. `main.py` adds the endpoint. Products page gets an `href`.

**Tech Stack:** FastAPI, `requests`, NASA NeoWs API (free, `NASA_API_KEY` env var), in-memory cache with TTL.

---

## 1. Data Source

**NASA NeoWs Feed:** `GET https://api.nasa.gov/neo/rest/v1/feed`

Parameters:
- `start_date`: today (UTC)
- `end_date`: today + 7 days
- `api_key`: `NASA_API_KEY` env var

Returns up to ~50 Near Earth Objects with close-approach data. Backend takes top 20 by risk score.

---

## 2. Backend Tool (`quarkorbit-backend/tools/debris_predictor.py`)

### DebrisObject schema (matches frontend exactly)

```python
{
    "id": str,                    # neo.id
    "name": str,                  # neo.name
    "diameter_m": float,          # avg of estimated_diameter.meters.min/max
    "velocity_km_s": float,       # close_approach.relative_velocity.kilometers_per_second
    "miss_distance_km": float,    # close_approach.miss_distance.kilometers
    "distance_au": float,         # close_approach.miss_distance.astronomical
    "impact_probability": float,  # 0.001 if potentially_hazardous, else 0.0001
    "risk_score": int,            # see formula below
    "close_approach_date": str,   # close_approach.close_approach_date (ISO)
    "orbit_class": str,           # neo.orbital_data.orbit_class.orbit_class_type
    "h_mag": float,               # neo.absolute_magnitude_h
    "trajectory": [[x, y, z], ...] # 20 computed points (AU scale)
}
```

### Risk score formula

```python
size_score      = min(50, diameter_m * 0.05)              # 0–50 pts, caps at 1000m diameter
proximity_score = min(50, (1 / miss_distance_km) * 5e6)   # 0–50 pts
risk_score      = int(size_score + proximity_score)
```

Matches frontend thresholds: `> 50` = HIGH, `> 30` = MEDIUM, `≤ 30` = LOW.

### Trajectory computation (20 points, AU scale)

Each object gets a straight-line approach path through Earth (origin). Entry point is 3× miss distance away, exit point is miss distance on the far side. A unique angle per object prevents all paths overlapping:

```python
import math

def compute_trajectory(neo_id: str, miss_distance_au: float, inclination: float = 0.0) -> list:
    # Unique angle per object derived from id hash
    angle = (hash(neo_id) % 360) * math.pi / 180
    inc = math.radians(inclination * 0.1)  # scale down inclination for visual clarity

    start = [
        miss_distance_au * 3 * math.cos(angle),
        miss_distance_au * 3 * math.sin(angle),
        miss_distance_au * math.sin(inc),
    ]
    end = [
        -miss_distance_au * math.cos(angle),
        -miss_distance_au * math.sin(angle),
        0.0,
    ]

    return [
        [
            start[0] + (end[0] - start[0]) * i / 19,
            start[1] + (end[1] - start[1]) * i / 19,
            start[2] + (end[2] - start[2]) * i / 19,
        ]
        for i in range(20)
    ]
```

### Summary object

```python
{
    "total_objects": int,
    "high_risk": int,        # risk_score > 50
    "medium_risk": int,      # 30 < risk_score <= 50
    "low_risk": int,         # risk_score <= 30
    "next_close_approach": str  # close_approach_date of the soonest object
}
```

### Caching

In-memory cache: `_cache = {"data": None, "expires": 0.0}`. TTL = 3600 seconds. On each call, check `time.time() < expires` — if fresh, return cached data; otherwise fetch and refresh.

### Error handling

- NASA API key missing → return `{"debris": [], "summary": {...zeros...}, "error": "NASA_API_KEY not configured"}`
- NASA API returns non-200 → return empty list with error message
- Individual NEO missing `orbital_data` → skip that object (some newly discovered NEOs lack orbital data)
- All objects fail → return empty list, no 500

---

## 3. Endpoint (`quarkorbit-backend/main.py`)

```python
@app.get("/api/debris")
async def get_debris():
    return fetch_debris()
```

`fetch_debris()` is the caching wrapper in `debris_predictor.py`. Import at top of `main.py`:
```python
from tools.debris_predictor import fetch_debris
```

`NASA_API_KEY` is read inside `debris_predictor.py` via `os.environ.get("NASA_API_KEY", "")`.

---

## 4. Products Page (`quarkorbit/app/products/page.tsx`)

Find the `space2` product card object. Add `href: '/tools/debris-predictor'` to match the pattern of `space3` (mission-planner) and `space4` (satellite-tracker).

---

## 5. File Map

| File | Action |
|------|--------|
| `quarkorbit-backend/tools/debris_predictor.py` | New — NASA fetch, transform, cache |
| `quarkorbit-backend/tests/test_debris_predictor.py` | New — unit tests |
| `quarkorbit-backend/main.py` | Add import + `GET /api/debris` endpoint |
| `quarkorbit/app/products/page.tsx` | Add `href` to space2 card |

No changes to `quarkorbit/app/tools/debris-predictor/page.tsx` or `DebrisViewer.tsx` — frontend is complete.

---

## 6. Deployment Notes

- `NASA_API_KEY` must be set in the Railway backend environment.
- Cache prevents hitting NASA rate limits (30 req/hour on DEMO_KEY, generous on personal key).

---

## 7. Out of Scope

- Real orbital propagation (SGP4/Horizons)
- Historical debris data
- User-defined date ranges
- Conjunction Data Messages (CDM) from Space-Track
- Notifications or alerts
