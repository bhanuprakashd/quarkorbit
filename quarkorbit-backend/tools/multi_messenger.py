"""
Multi-Messenger Astronomy Hub — Unified gravitational wave, electromagnetic,
neutrino & cosmic ray correlation engine.

Aggregates alerts from ALL astronomical messenger channels into one dashboard.
Sources: GWOSC (GW events), NOAA GOES (X-ray flares, proton flux), GCN Circulars.
"""

import asyncio
import math
import os
import re
import time
from datetime import datetime, timezone, timedelta

import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_MAX_CACHE = 100
_CACHE_TTL = 300  # 5 minutes — transient alerts need freshness

# ── URLs ──────────────────────────────────────────────────────────────
GWOSC_URL = "https://gwosc.org/eventapi/json/allevents/"
NOAA_XRAY_URL = "https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json"
NOAA_PROTON_URL = "https://services.swpc.noaa.gov/json/goes/primary/integral-protons-1-day.json"
GCN_API_URL = "https://gcn.nasa.gov/circulars"

# Neutron star mass upper limit
NS_MAX = 3.0

# Speed of light (km/s)
C_KMS = 299792.458


# ── Helpers ───────────────────────────────────────────────────────────

def _safe_float(v, default=None):
    """Safely convert value to float."""
    if v is None:
        return default
    try:
        f = float(v)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except (ValueError, TypeError):
        return default


def _safe_str(v, default=""):
    """Safely convert value to string."""
    if v is None:
        return default
    return str(v).strip()


def _gps_to_utc(gps_time: float) -> str:
    """Convert GPS time to UTC ISO string."""
    gps_epoch = 315964800
    leap_seconds = 18
    unix_time = gps_time + gps_epoch - leap_seconds
    try:
        dt = datetime.fromtimestamp(unix_time, tz=timezone.utc)
        return dt.isoformat()
    except (OSError, ValueError):
        return None


def _classify_merger(m1, m2):
    """Classify GW merger type."""
    if m1 is None or m2 is None:
        return "Unknown"
    if m1 > NS_MAX and m2 > NS_MAX:
        return "BBH"
    if m1 <= NS_MAX and m2 <= NS_MAX:
        return "BNS"
    return "NSBH"


def _snr_significance(snr):
    """Map SNR to significance level."""
    if snr is None:
        return "routine"
    if snr > 20:
        return "exceptional"
    if snr > 12:
        return "high"
    if snr > 8:
        return "moderate"
    return "routine"


def _xray_significance(xray_class: str) -> str:
    """Map X-ray flare class to significance."""
    if not xray_class:
        return "routine"
    c = xray_class[0].upper()
    if c == "X":
        return "exceptional"
    if c == "M":
        return "high"
    if c == "C":
        return "moderate"
    return "routine"


def _detect_messenger(subject: str, body: str) -> str:
    """Detect messenger type from GCN circular text."""
    text = (subject + " " + body).lower()
    if "gw" in text or "gravitational" in text or "ligo" in text or "virgo" in text:
        return "gravitational_wave"
    if "neutrino" in text or "icecube" in text or "km3net" in text:
        return "neutrino"
    if "frb" in text or "fast radio burst" in text:
        return "radio"
    if "grb" in text or "gamma-ray" in text or "x-ray" in text or "optical" in text or "swift" in text or "fermi" in text:
        return "electromagnetic"
    return "electromagnetic"


def _parse_iso_safe(s: str):
    """Parse ISO-ish timestamp string to datetime, or None."""
    if not s:
        return None
    try:
        s = s.replace("Z", "+00:00")
        if "T" not in s and len(s) >= 10:
            s = s[:10] + "T00:00:00+00:00"
        return datetime.fromisoformat(s)
    except (ValueError, TypeError):
        return None


# ── Fetch Sources ─────────────────────────────────────────────────────

async def _fetch_gwosc(client: httpx.AsyncClient) -> list[dict]:
    """Fetch gravitational wave events from GWOSC."""
    try:
        resp = await client.get(GWOSC_URL)
        resp.raise_for_status()
        raw = resp.json()
    except Exception as e:
        print(f"[multi_messenger] GWOSC fetch failed: {e}")
        return []

    events_raw = raw.get("events", {})
    events = []
    seen = set()

    for key, ev in events_raw.items():
        name = ev.get("commonName", key.split("-v")[0])
        if name in seen:
            continue
        seen.add(name)

        catalog = _safe_str(ev.get("catalog.shortName"))
        if "marginal" in catalog.lower():
            continue

        m1 = _safe_float(ev.get("mass_1_source"))
        m2 = _safe_float(ev.get("mass_2_source"))
        snr = _safe_float(ev.get("network_matched_filter_snr"))
        gps = _safe_float(ev.get("GPS"))
        dist = _safe_float(ev.get("luminosity_distance"))
        redshift = _safe_float(ev.get("redshift"))

        timestamp = _gps_to_utc(gps) if gps else None
        merger_type = _classify_merger(m1, m2)

        events.append({
            "id": f"gw_{name}",
            "name": name,
            "messenger": "gravitational_wave",
            "timestamp": timestamp,
            "description": f"{merger_type} merger — {m1 or '?'}+{m2 or '?'} M☉ at {dist or '?'} Mpc" if m1 else f"Gravitational wave event {name}",
            "significance": _snr_significance(snr),
            "coordinates": None,
            "details": {
                "type": merger_type,
                "mass_1": m1,
                "mass_2": m2,
                "distance_mpc": round(dist, 1) if dist else None,
                "redshift": round(redshift, 3) if redshift else None,
                "snr": round(snr, 1) if snr else None,
                "catalog": catalog,
            },
            "multi_messenger_candidate": False,
            "correlated_events": [],
        })

    # Sort by timestamp descending, keep 20 most recent
    events.sort(key=lambda e: e["timestamp"] or "", reverse=True)
    return events[:20]


async def _fetch_xray_flares(client: httpx.AsyncClient) -> list[dict]:
    """Fetch NOAA GOES X-ray flares (electromagnetic messenger)."""
    try:
        resp = await client.get(NOAA_XRAY_URL)
        resp.raise_for_status()
        raw = resp.json()
    except Exception as e:
        print(f"[multi_messenger] NOAA X-ray fetch failed: {e}")
        return []

    events = []
    for i, flare in enumerate(raw[:30]):
        xclass = _safe_str(flare.get("classtype") or flare.get("max_class"))
        begin = _safe_str(flare.get("begin_time") or flare.get("time_tag"))
        peak_flux = _safe_float(flare.get("max_xrlong") or flare.get("current_flux"))

        if not xclass and not begin:
            continue

        events.append({
            "id": f"xray_{i}_{begin[:13] if begin else 'unknown'}",
            "name": f"X-ray Flare {xclass}" if xclass else "X-ray Event",
            "messenger": "electromagnetic",
            "timestamp": begin if begin else None,
            "description": f"Solar X-ray flare class {xclass}" + (f" — peak flux {peak_flux:.2e} W/m²" if peak_flux else ""),
            "significance": _xray_significance(xclass),
            "coordinates": None,
            "details": {
                "class": xclass,
                "peak_flux": peak_flux,
                "begin_time": _safe_str(flare.get("begin_time")),
                "end_time": _safe_str(flare.get("end_time")),
                "max_time": _safe_str(flare.get("max_time")),
            },
            "multi_messenger_candidate": False,
            "correlated_events": [],
        })

    return events


async def _fetch_proton_flux(client: httpx.AsyncClient) -> tuple[list[dict], dict]:
    """Fetch NOAA proton flux (cosmic ray messenger). Returns events + summary."""
    try:
        resp = await client.get(NOAA_PROTON_URL)
        resp.raise_for_status()
        raw = resp.json()
    except Exception as e:
        print(f"[multi_messenger] NOAA proton fetch failed: {e}")
        return [], {"current_level": "Unknown", "proton_flux_10mev": None}

    if not raw:
        return [], {"current_level": "Background", "proton_flux_10mev": None}

    # Get the latest reading
    latest = raw[-1] if raw else {}
    flux_10 = _safe_float(latest.get("flux") or latest.get("proton_flux"))
    energy = _safe_str(latest.get("energy"))
    ts = _safe_str(latest.get("time_tag"))

    # Determine radiation storm level from 10 MeV proton flux
    if flux_10 is not None:
        if flux_10 >= 100000:
            storm_level = "S5 — Extreme"
            sig = "exceptional"
        elif flux_10 >= 10000:
            storm_level = "S4 — Severe"
            sig = "exceptional"
        elif flux_10 >= 1000:
            storm_level = "S3 — Strong"
            sig = "high"
        elif flux_10 >= 100:
            storm_level = "S2 — Moderate"
            sig = "moderate"
        elif flux_10 >= 10:
            storm_level = "S1 — Minor"
            sig = "moderate"
        else:
            storm_level = "Background"
            sig = "routine"
    else:
        storm_level = "Background"
        sig = "routine"

    summary = {
        "current_level": storm_level,
        "proton_flux_10mev": round(flux_10, 2) if flux_10 else None,
    }

    events = []
    # Only create an event if flux is elevated
    if flux_10 and flux_10 >= 10:
        events.append({
            "id": f"proton_{ts[:13] if ts else 'now'}",
            "name": f"Radiation Storm {storm_level.split(' — ')[0]}",
            "messenger": "cosmic_ray",
            "timestamp": ts,
            "description": f"Solar proton event — {storm_level}, flux {flux_10:.1f} pfu at ≥10 MeV",
            "significance": sig,
            "coordinates": None,
            "details": {
                "storm_level": storm_level,
                "flux_10mev": round(flux_10, 2) if flux_10 else None,
                "energy": energy,
            },
            "multi_messenger_candidate": False,
            "correlated_events": [],
        })
    else:
        # Add a status event for the dashboard
        events.append({
            "id": f"proton_status_{ts[:13] if ts else 'now'}",
            "name": "Cosmic Ray Background",
            "messenger": "cosmic_ray",
            "timestamp": ts,
            "description": f"Proton flux at background level — {flux_10:.2f} pfu" if flux_10 else "Proton flux nominal",
            "significance": "routine",
            "coordinates": None,
            "details": {
                "storm_level": "Background",
                "flux_10mev": round(flux_10, 2) if flux_10 else None,
                "energy": energy,
            },
            "multi_messenger_candidate": False,
            "correlated_events": [],
        })

    return events, summary


async def _fetch_gcn_circulars(client: httpx.AsyncClient) -> list[dict]:
    """Fetch GCN Circulars (multi-messenger notices)."""
    try:
        resp = await client.get(GCN_API_URL, params={"limit": 30}, headers={"Accept": "application/json"})
        resp.raise_for_status()
        raw = resp.json()
    except Exception as e:
        print(f"[multi_messenger] GCN fetch failed: {e}")
        return []

    # GCN API returns a list or dict with items
    circulars = raw if isinstance(raw, list) else raw.get("items", raw.get("circulars", []))
    if not isinstance(circulars, list):
        circulars = []

    events = []
    for circ in circulars[:30]:
        circ_id = circ.get("circularId") or circ.get("id") or ""
        subject = _safe_str(circ.get("subject"))
        body = _safe_str(circ.get("body", ""))
        date_str = _safe_str(circ.get("createdOn") or circ.get("date") or circ.get("submittedHow"))

        # Parse the date
        ts = None
        if date_str:
            # Try parsing as epoch ms first
            epoch = _safe_float(date_str)
            if epoch and epoch > 1e12:
                try:
                    ts = datetime.fromtimestamp(epoch / 1000, tz=timezone.utc).isoformat()
                except Exception:
                    pass
            if not ts:
                parsed = _parse_iso_safe(date_str)
                ts = parsed.isoformat() if parsed else date_str

        messenger = _detect_messenger(subject, body)
        body_summary = body[:200].replace("\n", " ").strip() if body else ""

        # Significance heuristic based on keywords
        text_lower = (subject + " " + body).lower()
        if any(k in text_lower for k in ["bright", "exceptional", "extraordinary", "x-class"]):
            sig = "exceptional"
        elif any(k in text_lower for k in ["significant", "detection", "confirmed", "counterpart"]):
            sig = "high"
        elif any(k in text_lower for k in ["candidate", "follow-up", "alert"]):
            sig = "moderate"
        else:
            sig = "routine"

        # Try to extract RA/Dec from body
        ra, dec = None, None
        ra_match = re.search(r"RA[:\s=]+([0-9.]+)", body)
        dec_match = re.search(r"Dec[:\s=]+([+-]?[0-9.]+)", body)
        if ra_match:
            ra = _safe_float(ra_match.group(1))
        if dec_match:
            dec = _safe_float(dec_match.group(1))

        events.append({
            "id": f"gcn_{circ_id}",
            "name": subject[:80] if subject else f"GCN #{circ_id}",
            "messenger": messenger,
            "timestamp": ts,
            "description": body_summary if body_summary else subject,
            "significance": sig,
            "coordinates": {"ra": ra, "dec": dec} if ra is not None and dec is not None else None,
            "details": {
                "circular_id": str(circ_id),
                "subject": subject,
                "body_preview": body_summary,
                "source": "GCN Circulars",
            },
            "multi_messenger_candidate": False,
            "correlated_events": [],
        })

    return events


# ── Cross-Correlation ─────────────────────────────────────────────────

def _cross_correlate(events: list[dict]) -> tuple[list[dict], list[dict]]:
    """Check for multi-messenger candidates — temporal coincidence within 1 day."""
    candidates = []

    # Build time index
    timed = []
    for ev in events:
        ts = ev.get("timestamp")
        if ts:
            dt = _parse_iso_safe(ts)
            if dt:
                timed.append((dt, ev))

    timed.sort(key=lambda x: x[0])
    timed = timed[:100]

    # Check each pair for temporal coincidence across different messengers
    flagged_ids = set()
    candidate_groups = {}

    for i in range(len(timed)):
        dt_i, ev_i = timed[i]
        for j in range(i + 1, len(timed)):
            dt_j, ev_j = timed[j]

            # Only compare different messengers
            if ev_i["messenger"] == ev_j["messenger"]:
                continue

            delta = abs((dt_j - dt_i).total_seconds())
            if delta <= 86400:  # 1 day
                # Multi-messenger candidate found
                key = ev_i["id"]
                if key not in candidate_groups:
                    candidate_groups[key] = {
                        "event_name": ev_i["name"],
                        "messengers": {ev_i["messenger"]},
                        "event_ids": {ev_i["id"]},
                        "confidence": "low",
                    }
                candidate_groups[key]["messengers"].add(ev_j["messenger"])
                candidate_groups[key]["event_ids"].add(ev_j["id"])
                flagged_ids.add(ev_i["id"])
                flagged_ids.add(ev_j["id"])

                # Cross-reference
                if ev_j["name"] not in ev_i["correlated_events"]:
                    ev_i["correlated_events"].append(ev_j["name"])
                if ev_i["name"] not in ev_j["correlated_events"]:
                    ev_j["correlated_events"].append(ev_i["name"])

            elif delta > 86400:
                break  # sorted, no more matches

    # Flag events
    for ev in events:
        if ev["id"] in flagged_ids:
            ev["multi_messenger_candidate"] = True

    # Build candidate list
    for group in candidate_groups.values():
        n_messengers = len(group["messengers"])
        if n_messengers >= 3:
            group["confidence"] = "high"
        elif n_messengers >= 2:
            group["confidence"] = "medium"
        group["messengers"] = sorted(group["messengers"])
        del group["event_ids"]
        candidates.append(group)

    return events, candidates


# ── Main ──────────────────────────────────────────────────────────────

async def get_multi_messenger() -> dict:
    """Fetch and unify all multi-messenger astronomy data."""
    cache_key = "multi_messenger"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            gw_task = _fetch_gwosc(client)
            xray_task = _fetch_xray_flares(client)
            proton_task = _fetch_proton_flux(client)
            gcn_task = _fetch_gcn_circulars(client)

            results = await asyncio.gather(
                gw_task, xray_task, proton_task, gcn_task,
                return_exceptions=True,
            )

            gw_events = results[0] if not isinstance(results[0], BaseException) else []
            xray_events = results[1] if not isinstance(results[1], BaseException) else []
            if isinstance(results[2], BaseException):
                proton_events, proton_summary = [], {"current_level": "Unknown", "proton_flux_10mev": None}
            else:
                proton_events, proton_summary = results[2]
            gcn_events = results[3] if not isinstance(results[3], BaseException) else []

        # Merge all events
        all_events = gw_events + xray_events + proton_events + gcn_events

        # Cross-correlate
        all_events, mm_candidates = _cross_correlate(all_events)

        # Sort by timestamp descending
        all_events.sort(key=lambda e: e.get("timestamp") or "", reverse=True)

        # Build messenger summary
        def _messenger_stats(messenger: str) -> dict:
            evts = [e for e in all_events if e["messenger"] == messenger]
            latest = evts[0]["name"] if evts else None
            return {
                "count": len(evts),
                "latest": latest,
            }

        gw_summary = _messenger_stats("gravitational_wave")
        gw_summary["status"] = "active" if gw_events else "quiet"

        em_summary = _messenger_stats("electromagnetic")
        # Find current X-ray class
        xray_classes = [e["details"].get("class") for e in xray_events if e["details"].get("class")]
        em_summary["current_xray_class"] = xray_classes[0] if xray_classes else "Quiet"

        cr_summary = {
            "count": len(proton_events),
            "latest": proton_events[0]["name"] if proton_events else None,
            "current_level": proton_summary["current_level"],
            "proton_flux_10mev": proton_summary["proton_flux_10mev"],
        }

        nu_summary = _messenger_stats("neutrino")
        radio_summary = _messenger_stats("radio")

        # Count by messenger
        by_messenger = {}
        for ev in all_events:
            m = ev["messenger"]
            by_messenger[m] = by_messenger.get(m, 0) + 1

        data = {
            "events": all_events,
            "messenger_summary": {
                "gravitational_wave": gw_summary,
                "electromagnetic": em_summary,
                "cosmic_ray": cr_summary,
                "neutrino": nu_summary,
                "radio": radio_summary,
            },
            "multi_messenger_candidates": mm_candidates,
            "stats": {
                "total_events": len(all_events),
                "multi_messenger_count": len(mm_candidates),
                "by_messenger": by_messenger,
            },
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }

        if len(_cache) >= _MAX_CACHE:
            oldest = min(_cache, key=lambda k: _cache[k].get("expires", 0))
            del _cache[oldest]
        _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
        return data

    except Exception as e:
        print(f"[multi_messenger] Failed: {e}")
        if cache_key in _cache:
            return _cache[cache_key]["data"]
        return {
            "error": "Service temporarily unavailable",
            "events": [],
            "messenger_summary": {},
            "multi_messenger_candidates": [],
            "stats": {"total_events": 0, "multi_messenger_count": 0, "by_messenger": {}},
            "last_updated": datetime.now(timezone.utc).isoformat(),
        }
