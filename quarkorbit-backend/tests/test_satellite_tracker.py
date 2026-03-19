import pytest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

SAMPLE_TLE_TEXT = (
    "ISS (ZARYA)\n"
    "1 25544U 98067A   24001.00000000  .00010000  00000-0  20000-3 0  9999\n"
    "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.50000000000000\n"
)

def test_tle_endpoint_returns_satellites():
    with patch("tools.satellite_tracker.fetch_tles", new=AsyncMock(return_value={
        "satellites": [
            {"id": 25544, "name": "ISS (ZARYA)", "category": "stations",
             "line1": "1 25544U 98067A   24001.00000000  .00010000  00000-0  20000-3 0  9999",
             "line2": "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.50000000000000"}
        ],
        "cached_at": "2026-03-19T10:00:00Z",
        "count": 1
    })):
        r = client.get("/api/satellites/tle")
        assert r.status_code == 200
        data = r.json()
        assert "satellites" in data
        assert data["count"] >= 1
        assert "cached_at" in data

def test_tle_satellite_has_required_fields():
    with patch("tools.satellite_tracker.fetch_tles", new=AsyncMock(return_value={
        "satellites": [
            {"id": 25544, "name": "ISS (ZARYA)", "category": "stations",
             "line1": "1 25544U 98067A   24001.00000000  .00010000  00000-0  20000-3 0  9999",
             "line2": "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.50000000000000"}
        ],
        "cached_at": "2026-03-19T10:00:00Z",
        "count": 1
    })):
        r = client.get("/api/satellites/tle")
        sat = r.json()["satellites"][0]
        assert "id" in sat
        assert "name" in sat
        assert "category" in sat
        assert "line1" in sat
        assert "line2" in sat

def test_parse_tle_text():
    from tools.satellite_tracker import parse_tle_text
    sats = parse_tle_text(SAMPLE_TLE_TEXT, "stations")
    assert len(sats) == 1
    assert sats[0]["name"] == "ISS (ZARYA)"
    assert sats[0]["id"] == 25544
    assert sats[0]["category"] == "stations"
    assert sats[0]["line1"].startswith("1 ")
    assert sats[0]["line2"].startswith("2 ")

def test_deduplicate_prefers_specific_category():
    from tools.satellite_tracker import deduplicate_satellites
    sats = [
        {"id": 25544, "name": "ISS (ZARYA)", "category": "active",
         "line1": "L1", "line2": "L2"},
        {"id": 25544, "name": "ISS (ZARYA)", "category": "stations",
         "line1": "L1", "line2": "L2"},
    ]
    result = deduplicate_satellites(sats)
    assert len(result) == 1
    assert result[0]["category"] == "stations"
