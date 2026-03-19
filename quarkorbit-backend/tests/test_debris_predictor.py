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
    score = compute_risk_score(2000, 50_000)
    assert score > 50

def test_risk_score_small_distant_is_low():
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

# --- fetch_debris ---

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
    import tools.debris_predictor as dp
    dp._cache["data"] = None
    dp._cache["expires"] = 0.0
    with patch("tools.debris_predictor.requests.get", return_value=make_nasa_mock(SAMPLE_NASA_RESPONSE)):
        with patch.dict("os.environ", {"NASA_API_KEY": "test-key"}):
            result = fetch_debris()
    assert "debris" in result
    assert "summary" in result
    assert isinstance(result["debris"], list)

def test_fetch_debris_missing_api_key_returns_mock():
    import tools.debris_predictor as dp
    dp._cache["data"] = None
    dp._cache["expires"] = 0.0
    with patch.dict("os.environ", {}, clear=True):
        result = fetch_debris()
    assert "debris" in result
    assert "summary" in result
    assert len(result["debris"]) > 0
    # All mock objects have computed trajectories (20 points each)
    for obj in result["debris"]:
        assert len(obj["trajectory"]) == 20

def test_fetch_debris_uses_cache_on_second_call():
    import tools.debris_predictor as dp
    dp._cache["data"] = {"debris": [], "summary": {"total_objects": 0, "high_risk": 0, "medium_risk": 0, "low_risk": 0, "next_close_approach": ""}}
    dp._cache["expires"] = 9_999_999_999.0
    with patch("tools.debris_predictor.requests.get") as mock_get:
        result = fetch_debris()
        mock_get.assert_not_called()
    assert result == dp._cache["data"]

def test_fetch_debris_summary_has_all_keys():
    import tools.debris_predictor as dp
    dp._cache["data"] = None
    dp._cache["expires"] = 0.0
    with patch("tools.debris_predictor.requests.get", return_value=make_nasa_mock(SAMPLE_NASA_RESPONSE)):
        with patch.dict("os.environ", {"NASA_API_KEY": "test-key"}):
            result = fetch_debris()
    summary = result["summary"]
    for key in ["total_objects", "high_risk", "medium_risk", "low_risk", "next_close_approach"]:
        assert key in summary, f"Missing summary key: {key}"
    assert len(result["debris"]) <= 20
