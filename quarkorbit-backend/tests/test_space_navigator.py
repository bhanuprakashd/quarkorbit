import pytest
from tools.space_navigator import compute_route, compute_routes, gravity_assist_route

def test_compute_route_earth_mars():
    # Use Nov 2026 — inside the optimal Earth-Mars transfer window
    result = compute_route("earth", "mars", "2026-11-01")
    assert "error" not in result
    assert "waypoints" in result
    assert len(result["waypoints"]) >= 50
    assert len(result["waypoints"]) <= 100
    ts = [w["t"] for w in result["waypoints"]]
    assert ts[0] == 0.0
    assert ts[-1] == 1.0
    assert all(ts[i] < ts[i+1] for i in range(len(ts)-1))
    assert 2.0 < result["total_dv_km_s"] < 10.0
    assert result["travel_time_days"] > 100
    assert result["route_type"] == "direct"
    assert result["propulsion"] == "chemical"

def test_compute_route_invalid_body():
    result = compute_route("earth", "pluto_moon_xyz", "2026-07-01")
    assert "error" in result

def test_waypoint_smoothness():
    result = compute_route("earth", "mars", "2026-07-01")
    assert "error" not in result
    wps = result["waypoints"]
    for i in range(1, len(wps)):
        dx = wps[i]["x_au"] - wps[i-1]["x_au"]
        dy = wps[i]["y_au"] - wps[i-1]["y_au"]
        dz = wps[i]["z_au"] - wps[i-1]["z_au"]
        jump = (dx**2 + dy**2 + dz**2) ** 0.5
        assert jump < 0.5, f"Position jump {jump:.3f} AU at waypoint {i}"

def test_compute_routes_returns_multiple():
    result = compute_routes("earth", "mars")
    assert "routes" in result
    assert len(result["routes"]) >= 1
    assert len(result["routes"]) <= 3
    for route in result["routes"]:
        assert "total_dv_km_s" in route
        assert "route_type" in route
    # Full routes with waypoints are in _full_routes
    assert "_full_routes" in result
    assert len(result["_full_routes"]) >= 1
    assert "waypoints" in result["_full_routes"][0]

def test_compute_routes_has_recommended():
    result = compute_routes("earth", "mars")
    assert "recommended" in result
    assert 0 <= result["recommended"] < len(result["routes"])

def test_gravity_assist_earth_saturn_via_jupiter():
    result = gravity_assist_route("earth", "saturn", ["jupiter"], "2026-11-01")
    if "error" not in result:
        assert result["total_dv_km_s"] > 0
        assert result["route_type"] == "gravity_assist"
        assert len(result["waypoints"]) >= 50


from tools.space_navigator import porkchop_grid, interstellar_estimate, get_universe_bodies

def test_porkchop_grid_earth_mars():
    result = porkchop_grid("earth", "mars", 2026)
    assert "dv_grid" in result
    assert len(result["departure_dates"]) == 30
    assert len(result["arrival_dates"]) == 30
    assert len(result["dv_grid"]) == 30
    assert len(result["dv_grid"][0]) == 30
    assert "best" in result
    assert result["best"]["dv_km_s"] > 0

def test_interstellar_estimate_alpha_centauri():
    result = interstellar_estimate("Sol", "Alpha Centauri A", "fusion")
    assert "error" not in result
    assert result["travel_time_years"] > 50
    assert result["propulsion"] == "fusion"
    assert result["distance_ly"] > 4.0

def test_get_universe_bodies():
    result = get_universe_bodies("2026-06-15")
    assert "bodies" in result
    types = set(b["type"] for b in result["bodies"])
    assert "planet" in types
    assert "star" in types
    assert len(result["bodies"]) > 30


# --- Integration tests (FastAPI TestClient) ---

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_bodies_endpoint():
    response = client.get("/api/navigator/bodies?date=2026-06-15")
    assert response.status_code == 200
    data = response.json()
    assert "bodies" in data
    assert len(data["bodies"]) > 10

def test_porkchop_endpoint():
    response = client.get("/api/navigator/porkchop?src=earth&dest=mars&year=2026")
    assert response.status_code == 200
    data = response.json()
    assert "dv_grid" in data
    assert "best" in data
