"""Unit tests for mission planner computation tools."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from tools.mission_planner import (
    hohmann_transfer,
    lambert_trajectory,
    launch_windows,
    planetary_positions,
    delta_v_budget,
)


# ── Hohmann transfer ─────────────────────────────────────────────────

def test_hohmann_leo_to_geo():
    result = hohmann_transfer(r1_km=6771, r2_km=42164)
    assert "error" not in result
    assert abs(result["total_dv_km_s"] - 3.89) < 0.1
    assert abs(result["transfer_time_days"] - 0.22) < 0.05
    assert result["dv1_km_s"] > 0 and result["dv2_km_s"] > 0


def test_hohmann_invalid_same_radius():
    result = hohmann_transfer(r1_km=6771, r2_km=6771)
    assert "error" in result


def test_hohmann_negative_radius():
    result = hohmann_transfer(r1_km=-100, r2_km=42164)
    assert "error" in result


# ── Lambert trajectory ───────────────────────────────────────────────

def test_lambert_invalid_dates():
    """Arrival before departure must return error."""
    result = lambert_trajectory("earth", "mars", "2026-12-01", "2026-06-01")
    assert "error" in result


def test_lambert_unknown_body():
    result = lambert_trajectory("earth", "pluto", "2026-06-01", "2027-01-01")
    assert "error" in result


# ── Launch windows ───────────────────────────────────────────────────

def test_launch_windows_range_exceeded():
    result = launch_windows("earth", "mars", 2026, 2030)
    assert "error" in result


def test_launch_windows_unknown_body():
    result = launch_windows("earth", "pluto", 2026, 2027)
    assert "error" in result


# ── Delta-V budget ───────────────────────────────────────────────────

def test_delta_v_budget_lunar():
    result = delta_v_budget("lunar", "Moon")
    assert "error" not in result
    assert "phases" in result
    assert result["total_dv_km_s"] > 0
    assert 0 < result["propellant_fraction"] < 1


def test_delta_v_budget_unknown_type():
    result = delta_v_budget("warp_drive", "Andromeda")
    assert "error" in result


# ── Planetary positions ──────────────────────────────────────────────

def test_planetary_positions_today():
    result = planetary_positions(["mars"], "today")
    assert "error" not in result
    assert "positions" in result
    assert len(result["positions"]) == 1
    assert result["positions"][0]["body"] == "mars"
    assert result["positions"][0]["distance_from_sun_au"] > 0


# ── Orbit viewer coordinate fields ───────────────────────────────────

def test_lambert_trajectory_includes_r1_r2_au():
    result = lambert_trajectory("earth", "mars", "2026-11-05", "2027-09-01")
    assert "r1_au" in result
    assert "r2_au" in result
    assert len(result["r1_au"]) == 3
    assert len(result["r2_au"]) == 3
    # Earth should be ~1 AU from sun
    import math
    r1_mag = math.sqrt(sum(x**2 for x in result["r1_au"]))
    assert 0.98 < r1_mag < 1.02


def test_launch_windows_best_window_includes_r1_r2_au():
    result = launch_windows("earth", "mars", 2026, 2027)
    assert "r1_au" in result["best_window"]
    assert "r2_au" in result["best_window"]
    assert len(result["best_window"]["r1_au"]) == 3


def test_planetary_positions_includes_cartesian():
    result = planetary_positions(["mars"], "2026-11-05")
    pos = result["positions"][0]
    assert "x_au" in pos
    assert "y_au" in pos
    assert "z_au" in pos
    import math
    r_mag = math.sqrt(pos["x_au"]**2 + pos["y_au"]**2 + pos["z_au"]**2)
    assert 1.3 < r_mag < 1.7  # Mars is ~1.52 AU
