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
        assert "waypoints" in route
        assert "total_dv_km_s" in route
        assert "route_type" in route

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
