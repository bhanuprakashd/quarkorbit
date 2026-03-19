# Debris Predictor Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the `GET /api/debris` backend endpoint using NASA NeoWs data and wire up the products page link so the already-built frontend becomes functional.

**Architecture:** A new `debris_predictor.py` tool module fetches NASA NeoWs close-approach data for the next 7 days, transforms each NEO to the frontend schema (risk score + trajectory points), caches for 1 hour, and returns top 20 objects. `main.py` adds the endpoint. Products page gets an `href`.

**Tech Stack:** FastAPI, `requests`, NASA NeoWs API (`NASA_API_KEY` env var), in-memory dict cache.

---

## File Map

| File | Action |
|------|--------|
| `quarkorbit-backend/tools/debris_predictor.py` | New — fetch, transform, cache |
| `quarkorbit-backend/tests/test_debris_predictor.py` | New — unit tests |
| `quarkorbit-backend/main.py` | Add import + `GET /api/debris` |
| `quarkorbit/app/products/page.tsx` | Add `href` to space2 card |

---

## Task 1: `debris_predictor.py` — fetch, transform, cache

**Files:**
- Create: `quarkorbit-backend/tools/debris_predictor.py`
- Create: `quarkorbit-backend/tests/test_debris_predictor.py`

Context: Follow the pattern in `quarkorbit-backend/tools/satellite_tracker.py` — module-level cache dict, TTL check, `logger = logging.getLogger(__name__)`. The `requests` library is already used in `main.py`.

- [ ] **Step 1: Write failing tests first**

Create `quarkorbit-backend/tests/test_debris_predictor.py`:

```python
from unittest.mock import patch, MagicMock
import math
import pytest
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from tools.debris_predictor import (
    compute_trajectory,
    compute_risk_score,
    transform_neo,
    fetch_debris,
)

# --- compute_trajectory ---

def test_trajectory_returns_20_points():
    pts = compute_trajectory("12345", 0.01)
    assert len(pts) == 20

def test_trajectory_points_are_xyz_triples():
    pts = compute_trajectory("12345", 0.01)
    for pt in pts:
        assert len(pt) == 3
        assert all(isinstance(v, float) for v in pt)

def test_trajectory_different_ids_different_angles():
    pts_a = compute_trajectory("aaa", 0.01)
    pts_b = compute_trajectory("zzz", 0.01)
    assert pts_a[0] != pts_b[0]

# --- compute_risk_score ---

def test_risk_score_large_close_is_high():
    # 2000m diameter, 50000 km miss → risk > 50
    score = compute_risk_score(2000, 50_000)
    assert score > 50

def test_risk_score_small_distant_is_low():
    # 10m diameter, 5_000_000 km miss → risk <= 30
    score = compute_risk_score(10, 5_000_000)
    assert score <= 30

def test_risk_score_capped_at_100():
    score = compute_risk_score(99999, 1)
    assert score <= 100

# --- transform_neo ---

SAMPLE_NEO = {
    "id": "3542519",
    "name": "(2010 PK9)",
    "absolute_magnitude_h": 20.5,
    "is_potentially_hazardous_asteroid": True,
    "estimated_diameter": {
        "meters": {"estimated_diameter_min": 200.0, "estimated_diameter_max": 400.0}
    },
    "close_approach_data": [{
        "close_approach_date": "2026-03-25",
        "relative_velocity": {"kilometers_per_second": "12.5"},
        "miss_distance": {
            "kilometers": "500000.0",
            "astronomical": "0.00334",
        },
    }],
    "orbital_data": {
        "orbit_class": {"orbit_class_type": "Apollo"},
        "inclination": "15.0",
    },
}

def test_transform_neo_returns_all_fields():
    obj = transform_neo(SAMPLE_NEO)
    required = ["id", "name", "diameter_m", "velocity_km_s", "miss_distance_km",
                "distance_au", "impact_probability", "risk_score", "close_approach_date",
                "orbit_class", "h_mag", "trajectory"]
    for field in required:
        assert field in obj, f"Missing field: {field}"

def test_transform_neo_diameter_is_average():
    obj = transform_neo(SAMPLE_NEO)
    assert obj["diameter_m"] == pytest.approx(300.0, rel=0.01)

def test_transform_neo_hazardous_impact_probability():
    obj = transform_neo(SAMPLE_NEO)
    assert obj["impact_probability"] == 0.001

def test_transform_neo_trajectory_length():
    obj = transform_neo(SAMPLE_NEO)
    assert len(obj["trajectory"]) == 20

def test_transform_neo_skips_missing_orbital_data():
    neo = dict(SAMPLE_NEO)
    neo.pop("orbital_data")
    result = transform_neo(neo)
    assert result is None

def test_fetch_debris_summary_has_all_keys():
    with patch("tools.debris_predictor.requests.get", return_value=make_nasa_mock(SAMPLE_NASA_RESPONSE)):
        with patch.dict("os.environ", {"NASA_API_KEY": "test-key"}):
            import tools.debris_predictor as dp
            dp._cache["data"] = None
            dp._cache["expires"] = 0.0
            result = fetch_debris()
    summary = result["summary"]
    for key in ["total_objects", "high_risk", "medium_risk", "low_risk", "next_close_approach"]:
        assert key in summary, f"Missing summary key: {key}"
    assert len(result["debris"]) <= 20

# --- fetch_debris (with mocked NASA) ---

SAMPLE_NASA_RESPONSE = {
    "near_earth_objects": {
        "2026-03-25": [SAMPLE_NEO],
    }
}

def make_nasa_mock(data):
    mock = MagicMock()
    mock.status_code = 200
    mock.json.return_value = data
    mock.raise_for_status = MagicMock()
    return mock

def test_fetch_debris_returns_debris_and_summary():
    with patch("tools.debris_predictor.requests.get", return_value=make_nasa_mock(SAMPLE_NASA_RESPONSE)):
        with patch.dict("os.environ", {"NASA_API_KEY": "test-key"}):
            with patch("tools.debris_predictor.time.time", return_value=0):
                # Reset cache
                import tools.debris_predictor as dp
                dp._cache["data"] = None
                dp._cache["expires"] = 0.0
                result = fetch_debris()
    assert "debris" in result
    assert "summary" in result
    assert isinstance(result["debris"], list)

def test_fetch_debris_missing_api_key_returns_error():
    import tools.debris_predictor as dp
    dp._cache["data"] = None
    dp._cache["expires"] = 0.0
    with patch.dict("os.environ", {}, clear=True):
        result = fetch_debris()
    assert result["debris"] == []
    assert "error" in result

def test_fetch_debris_uses_cache_on_second_call():
    import tools.debris_predictor as dp
    dp._cache["data"] = {"debris": [], "summary": {"total_objects": 0, "high_risk": 0, "medium_risk": 0, "low_risk": 0, "next_close_approach": ""}}
    dp._cache["expires"] = 9_999_999_999.0  # far future
    with patch("tools.debris_predictor.requests.get") as mock_get:
        result = fetch_debris()
        mock_get.assert_not_called()
    assert result == dp._cache["data"]
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend && python -m pytest tests/test_debris_predictor.py -v 2>&1 | tail -10
```

Expected: ImportError or ModuleNotFoundError — `tools/debris_predictor.py` doesn't exist yet.

- [ ] **Step 3: Implement `debris_predictor.py`**

Create `quarkorbit-backend/tools/debris_predictor.py`:

```python
"""
NASA NeoWs debris/NEO fetcher with in-memory cache.
Fetches close-approach data for the next 7 days and transforms
it into the DebrisObject schema expected by the frontend.
"""

import logging
import math
import os
import time
from datetime import date, timedelta
from typing import Optional

import requests

logger = logging.getLogger(__name__)

_CACHE_TTL = 3600  # seconds
_cache: dict = {"data": None, "expires": 0.0}

NASA_NEOWS_URL = "https://api.nasa.gov/neo/rest/v1/feed"


def compute_trajectory(neo_id: str, miss_distance_au: float, inclination: float = 0.0) -> list:
    """Compute 20 AU-scale trajectory points for a NEO approaching Earth (origin)."""
    angle = (hash(neo_id) % 360) * math.pi / 180
    inc = math.radians(inclination * 0.1)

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


def compute_risk_score(diameter_m: float, miss_distance_km: float) -> int:
    """Score 0–100 based on size and proximity. >50=HIGH, >30=MEDIUM, <=30=LOW."""
    size_score = min(50.0, diameter_m * 0.05)
    proximity_score = min(50.0, (1.0 / max(miss_distance_km, 1)) * 5e6)
    return min(100, int(size_score + proximity_score))


def transform_neo(neo: dict) -> Optional[dict]:
    """Transform a NASA NeoWs NEO object to the frontend DebrisObject schema.
    Returns None if the NEO lacks required orbital data."""
    if "orbital_data" not in neo:
        return None

    try:
        approach = neo["close_approach_data"][0]
        diam = neo["estimated_diameter"]["meters"]
        diameter_m = (diam["estimated_diameter_min"] + diam["estimated_diameter_max"]) / 2
        miss_km = float(approach["miss_distance"]["kilometers"])
        miss_au = float(approach["miss_distance"]["astronomical"])
        velocity = float(approach["relative_velocity"]["kilometers_per_second"])
        inclination = float(neo["orbital_data"].get("inclination", "0"))

        return {
            "id": neo["id"],
            "name": neo["name"],
            "diameter_m": round(diameter_m, 2),
            "velocity_km_s": round(velocity, 3),
            "miss_distance_km": round(miss_km, 1),
            "distance_au": round(miss_au, 6),
            "impact_probability": 0.001 if neo.get("is_potentially_hazardous_asteroid") else 0.0001,
            "risk_score": compute_risk_score(diameter_m, miss_km),
            "close_approach_date": approach["close_approach_date"],
            "orbit_class": neo["orbital_data"]["orbit_class"]["orbit_class_type"],
            "h_mag": float(neo.get("absolute_magnitude_h", 0)),
            "trajectory": compute_trajectory(neo["id"], miss_au, inclination),
        }
    except (KeyError, IndexError, ValueError, ZeroDivisionError) as exc:
        logger.warning("Skipping NEO %s: %s", neo.get("id", "?"), exc)
        return None


def fetch_debris() -> dict:
    """Fetch NEO close-approach data from NASA NeoWs. Cached for 1 hour."""
    now = time.time()
    if _cache["data"] is not None and now < _cache["expires"]:
        return _cache["data"]

    api_key = os.environ.get("NASA_API_KEY", "")
    if not api_key:
        return {
            "debris": [],
            "summary": {"total_objects": 0, "high_risk": 0, "medium_risk": 0, "low_risk": 0, "next_close_approach": ""},
            "error": "NASA_API_KEY not configured",
        }

    start = date.today()
    end = start + timedelta(days=7)

    try:
        resp = requests.get(
            NASA_NEOWS_URL,
            params={
                "start_date": start.isoformat(),
                "end_date": end.isoformat(),
                "api_key": api_key,
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
    except Exception as exc:
        logger.error("NASA NeoWs fetch failed: %s", exc)
        return {
            "debris": [],
            "summary": {"total_objects": 0, "high_risk": 0, "medium_risk": 0, "low_risk": 0, "next_close_approach": ""},
            "error": str(exc),
        }

    # Flatten all NEOs across all dates
    all_neos = []
    for daily_list in data.get("near_earth_objects", {}).values():
        for neo in daily_list:
            obj = transform_neo(neo)
            if obj is not None:
                all_neos.append(obj)

    # Sort by risk_score descending, take top 20
    all_neos.sort(key=lambda x: x["risk_score"], reverse=True)
    top = all_neos[:20]

    high = sum(1 for o in top if o["risk_score"] > 50)
    medium = sum(1 for o in top if 30 < o["risk_score"] <= 50)
    low = sum(1 for o in top if o["risk_score"] <= 30)

    # Soonest close approach
    sorted_by_date = sorted(top, key=lambda x: x["close_approach_date"])
    next_approach = sorted_by_date[0]["close_approach_date"] if sorted_by_date else ""

    result = {
        "debris": top,
        "summary": {
            "total_objects": len(top),
            "high_risk": high,
            "medium_risk": medium,
            "low_risk": low,
            "next_close_approach": next_approach,
        },
    }

    _cache["data"] = result
    _cache["expires"] = now + _CACHE_TTL
    return result
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend && python -m pytest tests/test_debris_predictor.py -v 2>&1 | tail -20
```

Expected: all 14 tests pass.

- [ ] **Step 5: Commit**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend
git add tools/debris_predictor.py tests/test_debris_predictor.py
git commit -m "feat: add debris_predictor module with NASA NeoWs fetch, transform, cache"
```

---

## Task 2: Wire endpoint in `main.py` + products page `href`

**Files:**
- Modify: `quarkorbit-backend/main.py`
- Modify: `quarkorbit/app/products/page.tsx`

Context: `main.py` imports tools at the top (e.g. `from tools.satellite_tracker import ...` — check existing import pattern). The `/api/satellites/tle` endpoint (lines ~489-495) shows the GET endpoint pattern. The `space2` card in `products/page.tsx` (lines ~125-133) needs `href: '/tools/debris-predictor'` added after `color`.

- [ ] **Step 1: Add import + endpoint to `main.py`**

Find the existing tool imports at the top of `main.py` (look for `from tools.satellite_tracker` or similar). Add after them:

```python
from tools.debris_predictor import fetch_debris
```

Then find the `/api/satellites/tle` endpoint and add the debris endpoint immediately after it:

```python
@app.get("/api/debris")
async def get_debris():
    """Return Near Earth Object close-approach data. Cached for 1 hour."""
    return fetch_debris()
```

- [ ] **Step 2: Add `href` to products page**

In `quarkorbit/app/products/page.tsx`, find the `space2` object:

```typescript
{
  id: 'space2',
  category: 'Space Tech',
  icon: <Rocket size={24} />,
  title: 'Debris Predictor',
  description: 'Orbital debris tracking and collision prediction using ML.',
  difficulty: 'Intermediate',
  color: '#10b981',
},
```

Add `href` after `color`:

```typescript
{
  id: 'space2',
  category: 'Space Tech',
  icon: <Rocket size={24} />,
  title: 'Debris Predictor',
  description: 'Orbital debris tracking and collision prediction using ML.',
  difficulty: 'Intermediate',
  color: '#10b981',
  href: '/tools/debris-predictor',
},
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit && npx tsc --noEmit 2>&1 | head -10
```

Expected: no errors.

- [ ] **Step 4: Commit both changes**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend
git add main.py
git commit -m "feat: add GET /api/debris endpoint"

cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
git add app/products/page.tsx
git commit -m "feat: link debris predictor from products page"
```

---

## Task 3: Update submodule and push

**Files:**
- Modify: `/Users/bhanu.prakash/Documents/kilo` (parent repo)

- [ ] **Step 1: Push backend**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend && git push
```

- [ ] **Step 2: Update parent repo submodule pointer and push**

```bash
cd /Users/bhanu.prakash/Documents/kilo
git add quarkorbit
git commit -m "feat: update frontend submodule — debris predictor products page link"
git push
```

Expected: Vercel redeploys `quarkorbit.in`.

- [ ] **Step 3: Add `NASA_API_KEY` to Railway**

In the Railway dashboard, add `NASA_API_KEY` to the `quarkorbit-backend` service environment variables with the value provided. Redeploy if Railway doesn't auto-deploy on env var change.
