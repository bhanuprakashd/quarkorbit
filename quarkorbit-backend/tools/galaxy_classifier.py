"""
Galaxy Classifier — Query real galaxy data from SDSS + NED,
classify morphology using OpenRouter vision models.
"""

import asyncio
import json
import os
import time
import httpx

# ── Cache ─────────────────────────────────────────────────────────────
_cache: dict = {}
_CACHE_TTL = 3600

# ── Featured galaxies (real data from NED/SDSS) ─────────────────────
FEATURED_GALAXIES = [
    {"name": "M31", "common": "Andromeda Galaxy", "ra": 10.6847, "dec": 41.2687, "type": "SA(s)b", "redshift": -0.001, "distance_mly": 2.537, "magnitude": 3.44},
    {"name": "M51", "common": "Whirlpool Galaxy", "ra": 202.4696, "dec": 47.1952, "type": "SA(s)bc", "redshift": 0.001544, "distance_mly": 23.0, "magnitude": 8.4},
    {"name": "M87", "common": "Virgo A", "ra": 187.7059, "dec": 12.3911, "type": "E+0-1", "redshift": 0.004283, "distance_mly": 53.5, "magnitude": 8.6},
    {"name": "M104", "common": "Sombrero Galaxy", "ra": 189.9976, "dec": -11.6231, "type": "SA(s)a", "redshift": 0.003416, "distance_mly": 29.3, "magnitude": 8.0},
    {"name": "M82", "common": "Cigar Galaxy", "ra": 148.9685, "dec": 69.6797, "type": "I0", "redshift": 0.000677, "distance_mly": 11.4, "magnitude": 8.41},
    {"name": "M101", "common": "Pinwheel Galaxy", "ra": 210.8023, "dec": 54.3490, "type": "SAB(rs)cd", "redshift": 0.000804, "distance_mly": 20.9, "magnitude": 7.86},
    {"name": "M64", "common": "Black Eye Galaxy", "ra": 194.1826, "dec": 21.6828, "type": "(R)SA(rs)ab", "redshift": 0.001361, "distance_mly": 17.0, "magnitude": 8.52},
    {"name": "NGC 1300", "common": "Barred Spiral", "ra": 49.9208, "dec": -19.4111, "type": "SB(rs)bc", "redshift": 0.005271, "distance_mly": 61.3, "magnitude": 10.4},
    {"name": "M74", "common": "Phantom Galaxy", "ra": 24.1740, "dec": 15.7833, "type": "SA(s)c", "redshift": 0.002190, "distance_mly": 30.0, "magnitude": 9.4},
    {"name": "NGC 4038", "common": "Antennae Galaxies", "ra": 180.4712, "dec": -18.8670, "type": "SB(s)m pec", "redshift": 0.005477, "distance_mly": 45.0, "magnitude": 10.3},
    {"name": "M81", "common": "Bode's Galaxy", "ra": 148.8882, "dec": 69.0653, "type": "SA(s)ab", "redshift": -0.000113, "distance_mly": 11.7, "magnitude": 6.94},
    {"name": "M33", "common": "Triangulum Galaxy", "ra": 23.4621, "dec": 30.6602, "type": "SA(s)cd", "redshift": -0.000597, "distance_mly": 2.73, "magnitude": 5.72},
    {"name": "NGC 1365", "common": "Great Barred Spiral", "ra": 53.4015, "dec": -36.1404, "type": "SBb(s)b", "redshift": 0.005457, "distance_mly": 56.0, "magnitude": 9.6},
    {"name": "M49", "common": "Virgo Elliptical", "ra": 187.4450, "dec": 8.0004, "type": "E2", "redshift": 0.003272, "distance_mly": 55.9, "magnitude": 8.4},
    {"name": "NGC 2841", "common": "Flocculent Spiral", "ra": 140.5108, "dec": 50.9764, "type": "SA(r)b", "redshift": 0.002124, "distance_mly": 46.0, "magnitude": 9.2},
    {"name": "M63", "common": "Sunflower Galaxy", "ra": 198.9553, "dec": 42.0293, "type": "SA(rs)bc", "redshift": 0.001684, "distance_mly": 29.3, "magnitude": 8.59},
    {"name": "NGC 4565", "common": "Needle Galaxy", "ra": 189.0866, "dec": 25.9876, "type": "SA(s)b", "redshift": 0.004103, "distance_mly": 42.7, "magnitude": 9.6},
    {"name": "M77", "common": "Cetus A (Seyfert)", "ra": 40.6696, "dec": -0.0133, "type": "SAB(rs)b", "redshift": 0.003793, "distance_mly": 47.0, "magnitude": 8.9},
    {"name": "NGC 6744", "common": "Milky Way Twin", "ra": 287.4422, "dec": -63.8573, "type": "SAB(r)bc", "redshift": 0.002834, "distance_mly": 30.0, "magnitude": 8.3},
    {"name": "M66", "common": "Leo Triplet member", "ra": 170.0626, "dec": 12.9915, "type": "SAB(s)b", "redshift": 0.002425, "distance_mly": 31.0, "magnitude": 8.9},
]


def _sdss_image_url(ra: float, dec: float, scale: float = 0.4, width: int = 400, height: int = 400) -> str:
    """Generate SDSS SkyServer image cutout URL."""
    return (
        f"https://skyserver.sdss.org/dr18/SkyServerWS/ImgCutout/getjpeg"
        f"?ra={ra}&dec={dec}&scale={scale}&width={width}&height={height}"
    )


async def get_featured_galaxies() -> dict:
    """Return featured galaxies with SDSS image URLs."""
    cache_key = "featured"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    galaxies = []
    for g in FEATURED_GALAXIES:
        galaxies.append({
            **g,
            "image_url": _sdss_image_url(g["ra"], g["dec"]),
            "image_url_large": _sdss_image_url(g["ra"], g["dec"], scale=0.2, width=600, height=600),
        })

    data = {"galaxies": galaxies, "total": len(galaxies)}
    _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
    return data


async def search_galaxy(name: str) -> dict:
    """Search for a galaxy using NED (NASA Extragalactic Database)."""
    cache_key = f"search:{name.lower()}"
    now = time.time()
    if cache_key in _cache and now < _cache[cache_key]["expires"]:
        return _cache[cache_key]["data"]

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            # Query NED
            resp = await client.get(
                "https://ned.ipac.caltech.edu/cgi-bin/nph-objsearch",
                params={
                    "objname": name,
                    "extend": "no",
                    "hconst": "67.8",
                    "omegam": "0.308",
                    "omegav": "0.692",
                    "coression_vel": "1",
                    "of": "ascii_tab",
                    "search_type": "Near Name Search",
                    "radius": "2.0",
                },
            )
            resp.raise_for_status()
            lines = resp.text.strip().split("\n")

            results = []
            for line in lines:
                if line.startswith("#") or line.startswith("No.") or not line.strip():
                    continue
                parts = line.split("\t")
                if len(parts) < 8:
                    continue
                try:
                    obj_name = parts[1].strip() if len(parts) > 1 else name
                    ra = float(parts[2]) if len(parts) > 2 and parts[2].strip() else 0
                    dec = float(parts[3]) if len(parts) > 3 and parts[3].strip() else 0
                    obj_type = parts[4].strip() if len(parts) > 4 else ""
                    velocity = parts[5].strip() if len(parts) > 5 else ""
                    redshift = parts[6].strip() if len(parts) > 6 else ""
                    magnitude = parts[7].strip() if len(parts) > 7 else ""

                    results.append({
                        "name": obj_name,
                        "ra": ra,
                        "dec": dec,
                        "type": obj_type,
                        "velocity": velocity,
                        "redshift": float(redshift) if redshift else None,
                        "magnitude": float(magnitude) if magnitude else None,
                        "image_url": _sdss_image_url(ra, dec) if ra and dec else None,
                        "image_url_large": _sdss_image_url(ra, dec, scale=0.2, width=600, height=600) if ra and dec else None,
                    })
                except (ValueError, IndexError):
                    continue

            if not results:
                # Fallback: check featured list
                for g in FEATURED_GALAXIES:
                    if name.lower() in g["name"].lower() or name.lower() in g["common"].lower():
                        results.append({
                            **g,
                            "image_url": _sdss_image_url(g["ra"], g["dec"]),
                            "image_url_large": _sdss_image_url(g["ra"], g["dec"], scale=0.2, width=600, height=600),
                        })

            data = {"galaxies": results[:10], "query": name}
            _cache[cache_key] = {"data": data, "expires": now + _CACHE_TTL}
            return data

    except Exception as e:
        # Fallback to featured list search
        matches = [
            {**g, "image_url": _sdss_image_url(g["ra"], g["dec"]),
             "image_url_large": _sdss_image_url(g["ra"], g["dec"], scale=0.2, width=600, height=600)}
            for g in FEATURED_GALAXIES
            if name.lower() in g["name"].lower() or name.lower() in g.get("common", "").lower()
        ]
        return {"galaxies": matches[:10], "query": name, "fallback": True}


async def classify_galaxy(name: str, image_url: str, ra: float, dec: float) -> dict:
    """Classify galaxy morphology using OpenRouter vision model."""
    from urllib.parse import urlparse
    ALLOWED_IMAGE_HOSTS = {"skyserver.sdss.org", "sky.esa.int", "stsci.edu", "nasa.gov"}
    parsed = urlparse(image_url)
    if parsed.hostname and not any(parsed.hostname.endswith(h) for h in ALLOWED_IMAGE_HOSTS):
        return {"error": "Image URL must be from a trusted astronomy source"}

    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    model = os.environ.get("OPENROUTER_MODEL", "mistralai/mistral-small-2603")

    if not api_key:
        return {"error": "AI classification unavailable", "classification": _fallback_classify(name)}

    prompt = f"""You are an expert astronomer. Analyze this galaxy image from the Sloan Digital Sky Survey (SDSS).

Galaxy: {name} (RA: {ra:.4f}°, Dec: {dec:.4f}°)

Provide a detailed morphological classification in JSON format:
{{
  "hubble_type": "e.g. SA(s)bc, E2, SB(rs)cd, Irr",
  "morphology": "spiral/elliptical/lenticular/irregular/merger",
  "features": ["list of visible features like spiral arms, bar, ring, dust lane, tidal tails"],
  "bar": true/false,
  "spiral_arms": "none/faint/prominent/grand-design",
  "bulge_prominence": "none/small/moderate/dominant",
  "notes": "1-2 sentence scientific description",
  "confidence": 0.0-1.0
}}

Respond with ONLY the JSON, no other text."""

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={
                    "model": model,
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": prompt},
                                {"type": "image_url", "image_url": {"url": image_url}},
                            ],
                        }
                    ],
                    "max_tokens": 500,
                    "temperature": 0.3,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]

            # Parse JSON from response
            # Strip markdown code fences if present
            content = content.strip()
            if content.startswith("```"):
                # Handle ```json or bare ```
                first_line, rest = content.split("\n", 1)
                content = rest.rsplit("```", 1)[0].strip()
            result = json.loads(content)
            result["source"] = "ai_vision"
            return {"classification": result}

    except Exception as e:
        print(f"[galaxy_classifier] AI classification failed: {e}")
        return {"classification": _fallback_classify(name), "fallback": True}


def _fallback_classify(name: str) -> dict:
    """Fallback classification from known data."""
    for g in FEATURED_GALAXIES:
        if name.lower() in g["name"].lower() or name.lower() in g.get("common", "").lower():
            hubble = g.get("type", "Unknown")
            morph = "spiral" if "S" in hubble and "E" not in hubble[:2] else (
                "elliptical" if hubble.startswith("E") else "irregular" if "I" in hubble else "unknown"
            )
            has_bar = "SB" in hubble or "(s)" in hubble
            is_spiral = morph == "spiral"
            return {
                "hubble_type": hubble,
                "morphology": morph,
                "features": [],
                "bar": has_bar,
                "spiral_arms": "prominent" if is_spiral else "none",
                "bulge_prominence": "dominant" if morph == "elliptical" else ("moderate" if is_spiral else "none"),
                "notes": f"Classification from catalog data for {g.get('common', name)}",
                "confidence": 0.9,
                "source": "catalog",
            }
    return {"hubble_type": "Unknown", "morphology": "unknown", "features": [], "bar": False, "spiral_arms": "unknown", "bulge_prominence": "unknown", "notes": "No catalog data available", "confidence": 0, "source": "none"}
