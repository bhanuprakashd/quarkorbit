"""
World Space Intelligence — news from space agencies, observatories,
laboratories, and research facilities worldwide.
RSS feeds where available, HTML headline scraping as fallback.
All static mission/facility data is hardcoded (changes rarely).
"""

import asyncio
import re
import time
import defusedxml.ElementTree as ET
from datetime import datetime

import httpx

# ── Agency metadata ──────────────────────────────────────────────────

AGENCIES = {
    "nasa": {"name": "NASA", "country": "United States", "color": "#0b3d91", "logo_emoji": "\U0001f1fa\U0001f1f8", "entity_type": "agency"},
    "esa": {"name": "ESA", "country": "Europe", "color": "#003da5", "logo_emoji": "\U0001f1ea\U0001f1fa", "entity_type": "agency"},
    "isro": {"name": "ISRO", "country": "India", "color": "#ff6f00", "logo_emoji": "\U0001f1ee\U0001f1f3", "entity_type": "agency"},
    "cnsa": {"name": "CNSA", "country": "China", "color": "#de2910", "logo_emoji": "\U0001f1e8\U0001f1f3", "entity_type": "agency"},
    "jaxa": {"name": "JAXA", "country": "Japan", "color": "#1a237e", "logo_emoji": "\U0001f1ef\U0001f1f5", "entity_type": "agency"},
    "cnes": {"name": "CNES", "country": "France", "color": "#002395", "logo_emoji": "\U0001f1eb\U0001f1f7", "entity_type": "agency"},
    "roscosmos": {"name": "Roscosmos", "country": "Russia", "color": "#d32f2f", "logo_emoji": "\U0001f1f7\U0001f1fa", "entity_type": "agency"},
    # ── Observatories & Laboratories ──
    "cern": {"name": "CERN", "country": "International", "color": "#1a5276", "logo_emoji": "\u2699\ufe0f", "entity_type": "facility"},
    "ligo": {"name": "LIGO", "country": "United States", "color": "#6c3483", "logo_emoji": "\U0001f30a", "entity_type": "facility"},
    "eso": {"name": "ESO", "country": "International", "color": "#1b4f72", "logo_emoji": "\U0001f52d", "entity_type": "facility"},
    "stsci": {"name": "STScI", "country": "United States", "color": "#2e4057", "logo_emoji": "\U0001f4ab", "entity_type": "facility"},
    "nrao": {"name": "NRAO", "country": "United States", "color": "#0d6efd", "logo_emoji": "\U0001f4e1", "entity_type": "facility"},
    "ska": {"name": "SKAO", "country": "International", "color": "#198754", "logo_emoji": "\U0001f4e1", "entity_type": "facility"},
    "fermilab": {"name": "Fermilab", "country": "United States", "color": "#0e4d92", "logo_emoji": "\u269b\ufe0f", "entity_type": "facility"},
    "desi": {"name": "DESI", "country": "United States", "color": "#7d3c98", "logo_emoji": "\U0001f30c", "entity_type": "facility"},
    "noirlab": {"name": "NOIRLab", "country": "United States", "color": "#2c3e50", "logo_emoji": "\U0001f52d", "entity_type": "facility"},
    "keck": {"name": "Keck Observatory", "country": "United States", "color": "#b7950b", "logo_emoji": "\U0001f52d", "entity_type": "facility"},
    "chandra": {"name": "Chandra X-ray", "country": "United States", "color": "#8e44ad", "logo_emoji": "\u2728", "entity_type": "facility"},
    "eht": {"name": "Event Horizon Telescope", "country": "International", "color": "#1c2833", "logo_emoji": "\U0001f573\ufe0f", "entity_type": "facility"},
    "icecube": {"name": "IceCube Neutrino", "country": "United States", "color": "#2980b9", "logo_emoji": "\u2744\ufe0f", "entity_type": "facility"},
    "ctao": {"name": "CTAO", "country": "International", "color": "#1abc9c", "logo_emoji": "\U0001f4a5", "entity_type": "facility"},
    "naoj": {"name": "NAOJ", "country": "Japan", "color": "#c0392b", "logo_emoji": "\U0001f1ef\U0001f1f5", "entity_type": "facility"},
    "csiro": {"name": "CSIRO Astronomy", "country": "Australia", "color": "#16a085", "logo_emoji": "\U0001f1e6\U0001f1fa", "entity_type": "facility"},
    "swpc": {"name": "NOAA SWPC", "country": "United States", "color": "#e67e22", "logo_emoji": "\u2600\ufe0f", "entity_type": "facility"},
    "spacex": {"name": "SpaceX", "country": "United States", "color": "#1a1a2e", "logo_emoji": "\U0001f680", "entity_type": "agency"},
    "rubin": {"name": "Vera C. Rubin Observatory", "country": "United States", "color": "#5b2c6f", "logo_emoji": "\U0001f30c", "entity_type": "facility"},
    # ── Media & Publications ──
    "spacecom": {"name": "Space.com", "country": "United States", "color": "#1a1a2e", "logo_emoji": "\U0001f4f0", "entity_type": "media"},
    "astronomy_mag": {"name": "Astronomy Magazine", "country": "United States", "color": "#0d47a1", "logo_emoji": "\U0001f4d6", "entity_type": "media"},
    "skytelescope": {"name": "Sky & Telescope", "country": "United States", "color": "#1565c0", "logo_emoji": "\U0001f52d", "entity_type": "media"},
    "arxiv_astro": {"name": "arXiv Astrophysics", "country": "United States", "color": "#b31b1b", "logo_emoji": "\U0001f4c4", "entity_type": "media"},
    "aviationweek": {"name": "Aviation Week Space", "country": "United States", "color": "#003366", "logo_emoji": "\u2708\ufe0f", "entity_type": "media"},
    "aiaa": {"name": "AIAA", "country": "United States", "color": "#002855", "logo_emoji": "\U0001f680", "entity_type": "media"},
    "sciencedaily": {"name": "ScienceDaily Astronomy", "country": "United States", "color": "#1b5e20", "logo_emoji": "\U0001f52c", "entity_type": "media"},
    "quantum_flagship": {"name": "Quantum Flagship", "country": "Europe", "color": "#6a1b9a", "logo_emoji": "\u269b\ufe0f", "entity_type": "facility"},
}

# ── News source URLs ─────────────────────────────────────────────────

NEWS_SOURCES: dict[str, dict] = {
    "nasa": {"url": "https://www.nasa.gov/rss/dyn/breaking_news.xml", "type": "rss"},
    "esa": {"url": "https://www.esa.int/rssfeed/Our_Activities/Space_Science", "type": "rss"},
    "isro": {"url": "https://www.isro.gov.in/", "type": "html"},
    "jaxa": {"url": "https://global.jaxa.jp/press/", "type": "html"},
    "cnsa": {"url": "https://www.cnsa.gov.cn/english/n6465645/", "type": "html"},
    "cnes": {"url": "https://cnes.fr/en/news", "type": "html"},
    "roscosmos": {"url": "https://en.roscosmos.ru/", "type": "html"},
    # ── Observatories & Labs ──
    "cern": {"url": "https://home.cern/news/news/rss.xml", "type": "rss"},
    "ligo": {"url": "https://www.ligo.caltech.edu/news/rss.xml", "type": "rss"},
    "eso": {"url": "https://www.eso.org/public/news/feed/", "type": "rss"},
    "stsci": {"url": "https://webbtelescope.org/resource-gallery/articles.rss", "type": "rss"},
    "nrao": {"url": "https://public.nrao.edu/news/feed/", "type": "rss"},
    "ska": {"url": "https://www.skao.int/en/news/rss.xml", "type": "rss"},
    "fermilab": {"url": "https://news.fnal.gov/feed/", "type": "rss"},
    "desi": {"url": "https://www.desi.lbl.gov/news/", "type": "html"},
    "noirlab": {"url": "https://noirlab.edu/public/news/feed/", "type": "rss"},
    "keck": {"url": "https://keckobservatory.org/category/news/feed/", "type": "rss"},
    "chandra": {"url": "https://chandra.harvard.edu/press/chronological.html", "type": "html"},
    "eht": {"url": "https://eventhorizontelescope.org/blog", "type": "html"},
    "icecube": {"url": "https://icecube.wisc.edu/news/feed/", "type": "rss"},
    "ctao": {"url": "https://www.ctao.org/news/", "type": "html"},
    "naoj": {"url": "https://www.nao.ac.jp/en/news/", "type": "html"},
    "csiro": {"url": "https://www.csiro.au/en/news/all/articles?topic=astronomy-space", "type": "html"},
    "swpc": {"url": "https://www.swpc.noaa.gov/news", "type": "html"},
    "spacex": {"url": "https://www.spacex.com/updates/", "type": "html"},
    "rubin": {"url": "https://rubinobservatory.org/news", "type": "html"},
    # ── Media & Publications ──
    "spacecom": {"url": "https://www.space.com/feeds/all", "type": "rss"},
    "astronomy_mag": {"url": "https://www.astronomy.com/feed/", "type": "rss"},
    "skytelescope": {"url": "https://skyandtelescope.org/feed/", "type": "rss"},
    "arxiv_astro": {"url": "https://rss.arxiv.org/rss/astro-ph", "type": "rss"},
    "aviationweek": {"url": "https://aviationweek.com/space", "type": "html"},
    "aiaa": {"url": "https://www.aiaa.org/news", "type": "html"},
    "sciencedaily": {"url": "https://www.sciencedaily.com/rss/space_time/astronomy.xml", "type": "rss"},
    "quantum_flagship": {"url": "https://qt.eu/news", "type": "html"},
}

# ── Static data (missions, rockets, satellites) ──────────────────────

STATIC_DATA: dict[str, dict] = {
    "nasa": {
        "active_missions": [
            {"name": "Artemis Program", "type": "crewed", "status": "active", "launched": "2022"},
            {"name": "International Space Station", "type": "crewed station", "status": "active", "launched": "1998"},
            {"name": "James Webb Space Telescope", "type": "telescope", "status": "active", "launched": "2021-12-25"},
            {"name": "Perseverance Rover", "type": "rover", "status": "active", "launched": "2020-07-30"},
            {"name": "Voyager 1 & 2", "type": "deep space probe", "status": "active", "launched": "1977"},
            {"name": "OSIRIS-APEX", "type": "asteroid probe", "status": "active", "launched": "2016-09-08"},
            {"name": "Juno", "type": "orbiter", "status": "active", "launched": "2011-08-05"},
        ],
        "upcoming_missions": [
            {"name": "Artemis III", "type": "crewed lunar landing", "launch_date": "2026"},
            {"name": "Europa Clipper", "type": "orbiter", "launch_date": "2024-10-14"},
            {"name": "Dragonfly", "type": "rotorcraft lander", "launch_date": "2028"},
            {"name": "Nancy Grace Roman Telescope", "type": "telescope", "launch_date": "2027"},
        ],
        "rockets": [
            {"name": "SLS (Space Launch System)", "type": "super-heavy", "status": "operational", "payload_leo_kg": 95000},
            {"name": "Falcon 9 (SpaceX partner)", "type": "medium-lift", "status": "operational", "payload_leo_kg": 22800},
            {"name": "Falcon Heavy (SpaceX partner)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 63800},
            {"name": "Vulcan Centaur (ULA)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 27200},
        ],
        "satellites": [
            {"name": "Hubble Space Telescope", "type": "telescope", "orbit": "LEO", "status": "active"},
            {"name": "TESS", "type": "exoplanet hunter", "orbit": "HEO", "status": "active"},
            {"name": "GOES-16/17/18", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "Landsat 9", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "ICESat-2", "type": "earth science", "orbit": "LEO", "status": "active"},
        ],
    },
    "esa": {
        "active_missions": [
            {"name": "Juice", "type": "Jupiter orbiter", "status": "en route", "launched": "2023-04-14"},
            {"name": "Euclid", "type": "space telescope", "status": "active", "launched": "2023-07-01"},
            {"name": "Solar Orbiter", "type": "solar probe", "status": "active", "launched": "2020-02-10"},
            {"name": "BepiColombo", "type": "Mercury orbiter", "status": "en route", "launched": "2018-10-20"},
            {"name": "Gaia", "type": "astrometry", "status": "active", "launched": "2013-12-19"},
            {"name": "Mars Express", "type": "orbiter", "status": "active", "launched": "2003-06-02"},
        ],
        "upcoming_missions": [
            {"name": "Hera", "type": "asteroid mission", "launch_date": "2024-10-07"},
            {"name": "LISA", "type": "gravitational wave detector", "launch_date": "2035"},
            {"name": "Comet Interceptor", "type": "flyby", "launch_date": "2029"},
            {"name": "PLATO", "type": "exoplanet telescope", "launch_date": "2026"},
        ],
        "rockets": [
            {"name": "Ariane 6", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 21650},
            {"name": "Vega-C", "type": "light-lift", "status": "operational", "payload_leo_kg": 2300},
        ],
        "satellites": [
            {"name": "Sentinel-1/2/3", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Aeolus-2", "type": "wind measurement", "orbit": "LEO", "status": "planned"},
            {"name": "XMM-Newton", "type": "X-ray telescope", "orbit": "HEO", "status": "active"},
            {"name": "INTEGRAL", "type": "gamma-ray observatory", "orbit": "HEO", "status": "active"},
        ],
    },
    "isro": {
        "active_missions": [
            {"name": "Chandrayaan-3 Propulsion Module", "type": "lunar orbiter", "status": "active", "launched": "2023-07-14"},
            {"name": "Aditya-L1", "type": "solar observatory", "status": "active", "launched": "2023-09-02"},
            {"name": "Mars Orbiter Mission 1", "type": "orbiter", "status": "completed", "launched": "2013-11-05"},
            {"name": "AstroSat", "type": "space telescope", "status": "active", "launched": "2015-09-28"},
        ],
        "upcoming_missions": [
            {"name": "Gaganyaan", "type": "crewed spacecraft", "launch_date": "2026"},
            {"name": "Chandrayaan-4", "type": "lunar sample return", "launch_date": "2028"},
            {"name": "Shukrayaan-1", "type": "Venus orbiter", "launch_date": "2028"},
            {"name": "NISAR", "type": "earth observation", "launch_date": "2025"},
        ],
        "rockets": [
            {"name": "PSLV", "type": "medium-lift", "status": "operational", "payload_leo_kg": 3800},
            {"name": "GSLV Mk III (LVM3)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 10000},
            {"name": "SSLV", "type": "small-lift", "status": "operational", "payload_leo_kg": 500},
            {"name": "NGLV (Next Gen)", "type": "heavy-lift reusable", "status": "in development", "payload_leo_kg": 30000},
        ],
        "satellites": [
            {"name": "INSAT Series", "type": "communication", "orbit": "GEO", "status": "active"},
            {"name": "IRNSS/NavIC", "type": "navigation", "orbit": "GEO/GSO", "status": "active"},
            {"name": "Cartosat-3", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "RISAT-2B", "type": "radar imaging", "orbit": "LEO", "status": "active"},
            {"name": "EOS-06 (Oceansat-3)", "type": "ocean monitoring", "orbit": "LEO", "status": "active"},
        ],
    },
    "cnsa": {
        "active_missions": [
            {"name": "Tiangong Space Station", "type": "crewed station", "status": "active", "launched": "2021-04-29"},
            {"name": "Chang'e-6", "type": "lunar sample return", "status": "completed", "launched": "2024-05-03"},
            {"name": "Tianwen-1 / Zhurong", "type": "Mars orbiter+rover", "status": "active/hibernating", "launched": "2020-07-23"},
            {"name": "Chang'e-4", "type": "lunar far-side lander", "status": "active", "launched": "2018-12-07"},
        ],
        "upcoming_missions": [
            {"name": "Chang'e-7", "type": "lunar south pole", "launch_date": "2026"},
            {"name": "Tianwen-2", "type": "asteroid sample return", "launch_date": "2025"},
            {"name": "Xuntian Space Telescope", "type": "space telescope", "launch_date": "2025"},
            {"name": "ILRS (Int'l Lunar Research Station)", "type": "lunar base", "launch_date": "2030s"},
        ],
        "rockets": [
            {"name": "Long March 5", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 25000},
            {"name": "Long March 5B", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 22000},
            {"name": "Long March 7", "type": "medium-lift", "status": "operational", "payload_leo_kg": 13500},
            {"name": "Long March 9", "type": "super-heavy", "status": "in development", "payload_leo_kg": 150000},
        ],
        "satellites": [
            {"name": "BeiDou-3", "type": "navigation", "orbit": "MEO/GEO", "status": "active"},
            {"name": "Fengyun-4", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "Gaofen Series", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Zhongxing Series", "type": "communication", "orbit": "GEO", "status": "active"},
        ],
    },
    "jaxa": {
        "active_missions": [
            {"name": "SLIM", "type": "lunar lander", "status": "completed", "launched": "2023-09-07"},
            {"name": "XRISM", "type": "X-ray telescope", "status": "active", "launched": "2023-09-07"},
            {"name": "Hayabusa2 Extended", "type": "asteroid flyby", "status": "active", "launched": "2014-12-03"},
            {"name": "JAXA ISS Module (Kibo)", "type": "station module", "status": "active", "launched": "2008"},
        ],
        "upcoming_missions": [
            {"name": "MMX (Martian Moons eXploration)", "type": "Phobos sample return", "launch_date": "2026"},
            {"name": "DESTINY+", "type": "asteroid flyby", "launch_date": "2025"},
            {"name": "LiteBIRD", "type": "CMB telescope", "launch_date": "2032"},
            {"name": "LUPEX", "type": "lunar polar rover", "launch_date": "2025"},
        ],
        "rockets": [
            {"name": "H3", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 6500},
            {"name": "Epsilon-S", "type": "small-lift", "status": "in development", "payload_leo_kg": 600},
        ],
        "satellites": [
            {"name": "Himawari-9", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "ALOS-4", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "QZSS (Michibiki)", "type": "navigation", "orbit": "QZO", "status": "active"},
            {"name": "GOSAT-GW", "type": "greenhouse gas monitor", "orbit": "LEO", "status": "active"},
        ],
    },
    "cnes": {
        "active_missions": [
            {"name": "SVOM", "type": "gamma-ray burst observatory", "status": "active", "launched": "2024-06-22"},
            {"name": "MicroCarb", "type": "CO2 monitor", "status": "active", "launched": "2024"},
            {"name": "CSO (Composante Spatiale Optique)", "type": "military observation", "status": "active", "launched": "2018"},
            {"name": "CFOSAT", "type": "ocean wind/wave", "status": "active", "launched": "2018-10-29"},
        ],
        "upcoming_missions": [
            {"name": "MERLIN", "type": "methane monitor", "launch_date": "2028"},
            {"name": "MicroCarb-2", "type": "CO2 monitor", "launch_date": "2027"},
            {"name": "Ariane 6 (shared w/ ESA)", "type": "launcher program", "launch_date": "operational"},
        ],
        "rockets": [
            {"name": "Ariane 6 (co-developed w/ ESA)", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 21650},
            {"name": "Vega-C (co-developed w/ ESA)", "type": "light-lift", "status": "operational", "payload_leo_kg": 2300},
        ],
        "satellites": [
            {"name": "Pleiades Neo", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "SPOT-7", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Syracuse IV", "type": "military communication", "orbit": "GEO", "status": "active"},
        ],
    },
    "roscosmos": {
        "active_missions": [
            {"name": "ISS (Russian Segment)", "type": "crewed station", "status": "active", "launched": "1998"},
            {"name": "Spektr-RG", "type": "X-ray telescope", "status": "active", "launched": "2019-07-13"},
            {"name": "Elektro-L No.4", "type": "weather satellite", "status": "active", "launched": "2023-02-05"},
        ],
        "upcoming_missions": [
            {"name": "Luna-26 (Luna-Resurs Orbiter)", "type": "lunar orbiter", "launch_date": "2027"},
            {"name": "Luna-27 (Luna-Resurs Lander)", "type": "lunar lander", "launch_date": "2028"},
            {"name": "ROS (Russian Orbital Station)", "type": "space station", "launch_date": "2027"},
        ],
        "rockets": [
            {"name": "Soyuz-2", "type": "medium-lift", "status": "operational", "payload_leo_kg": 8200},
            {"name": "Proton-M", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 23000},
            {"name": "Angara A5", "type": "heavy-lift", "status": "operational", "payload_leo_kg": 24500},
        ],
        "satellites": [
            {"name": "GLONASS", "type": "navigation", "orbit": "MEO", "status": "active"},
            {"name": "Elektro-L", "type": "weather", "orbit": "GEO", "status": "active"},
            {"name": "Resurs-P", "type": "earth observation", "orbit": "LEO", "status": "active"},
            {"name": "Luch (Olymp)", "type": "data relay", "orbit": "GEO", "status": "active"},
        ],
    },
    # ── CERN ──
    "cern": {
        "active_missions": [
            {"name": "Large Hadron Collider (LHC)", "type": "particle accelerator", "status": "active", "launched": "2008"},
            {"name": "ATLAS Experiment", "type": "particle detector", "status": "active", "launched": "2008"},
            {"name": "CMS Experiment", "type": "particle detector", "status": "active", "launched": "2008"},
            {"name": "ALICE Experiment", "type": "heavy-ion detector", "status": "active", "launched": "2008"},
            {"name": "LHCb Experiment", "type": "b-physics detector", "status": "active", "launched": "2008"},
            {"name": "CERN Quantum Technology Initiative", "type": "quantum R&D", "status": "active", "launched": "2020"},
        ],
        "upcoming_missions": [
            {"name": "High-Luminosity LHC (HL-LHC)", "type": "accelerator upgrade", "launch_date": "2029"},
            {"name": "Future Circular Collider (FCC)", "type": "next-gen collider", "launch_date": "2040s"},
            {"name": "FASER", "type": "neutrino detector", "launch_date": "operational"},
        ],
    },
    # ── LIGO ──
    "ligo": {
        "active_missions": [
            {"name": "LIGO Hanford (H1)", "type": "gravitational-wave detector", "status": "active", "launched": "2002"},
            {"name": "LIGO Livingston (L1)", "type": "gravitational-wave detector", "status": "active", "launched": "2002"},
            {"name": "Advanced LIGO (O4 run)", "type": "detector upgrade", "status": "active", "launched": "2023"},
            {"name": "Virgo (Italy)", "type": "gravitational-wave detector", "status": "active", "launched": "2003"},
            {"name": "KAGRA (Japan)", "type": "gravitational-wave detector", "status": "active", "launched": "2020"},
        ],
        "upcoming_missions": [
            {"name": "A+ Upgrade", "type": "detector sensitivity upgrade", "launch_date": "2026"},
            {"name": "LIGO-India", "type": "new detector", "launch_date": "2030"},
            {"name": "Cosmic Explorer", "type": "next-gen detector", "launch_date": "2030s"},
            {"name": "Einstein Telescope", "type": "European next-gen detector", "launch_date": "2030s"},
        ],
    },
    # ── ESO (European Southern Observatory) ──
    "eso": {
        "active_missions": [
            {"name": "Very Large Telescope (VLT)", "type": "optical telescope", "status": "active", "launched": "1998"},
            {"name": "ALMA (Atacama Large Millimeter Array)", "type": "radio interferometer", "status": "active", "launched": "2011"},
            {"name": "VLT Interferometer (VLTI)", "type": "optical interferometer", "status": "active", "launched": "2001"},
            {"name": "VISTA", "type": "infrared survey telescope", "status": "active", "launched": "2009"},
            {"name": "VST", "type": "wide-field optical survey", "status": "active", "launched": "2011"},
            {"name": "La Silla Observatory", "type": "multi-telescope facility", "status": "active", "launched": "1969"},
        ],
        "upcoming_missions": [
            {"name": "Extremely Large Telescope (ELT)", "type": "39m optical/infrared telescope", "launch_date": "2028"},
            {"name": "ANDES spectrograph (for ELT)", "type": "high-resolution spectrograph", "launch_date": "2030"},
            {"name": "METIS (for ELT)", "type": "mid-infrared imager", "launch_date": "2030"},
        ],
    },
    # ── STScI (Space Telescope Science Institute) ──
    "stsci": {
        "active_missions": [
            {"name": "James Webb Space Telescope", "type": "infrared space telescope", "status": "active", "launched": "2021-12-25"},
            {"name": "Hubble Space Telescope", "type": "optical/UV space telescope", "status": "active", "launched": "1990-04-24"},
            {"name": "MAST (archive)", "type": "astronomical data archive", "status": "active", "launched": "1997"},
        ],
        "upcoming_missions": [
            {"name": "Nancy Grace Roman Telescope", "type": "wide-field infrared survey", "launch_date": "2027"},
            {"name": "Habitable Worlds Observatory", "type": "direct exoplanet imaging", "launch_date": "2040s"},
        ],
    },
    # ── NRAO (National Radio Astronomy Observatory) ──
    "nrao": {
        "active_missions": [
            {"name": "Very Large Array (VLA)", "type": "radio interferometer", "status": "active", "launched": "1980"},
            {"name": "VLBA", "type": "continental-scale radio interferometer", "status": "active", "launched": "1993"},
            {"name": "Green Bank Telescope (GBT)", "type": "100m radio telescope", "status": "active", "launched": "2000"},
        ],
        "upcoming_missions": [
            {"name": "Next Generation VLA (ngVLA)", "type": "next-gen radio interferometer", "launch_date": "2030s"},
        ],
    },
    # ── SKAO (Square Kilometre Array Observatory) ──
    "ska": {
        "active_missions": [
            {"name": "SKA-Low (Australia)", "type": "low-frequency radio array", "status": "under construction", "launched": "2024"},
            {"name": "SKA-Mid (South Africa)", "type": "mid-frequency radio array", "status": "under construction", "launched": "2024"},
            {"name": "MeerKAT (precursor)", "type": "64-dish radio array", "status": "active", "launched": "2018"},
        ],
        "upcoming_missions": [
            {"name": "SKA Phase 1 operations", "type": "radio interferometer", "launch_date": "2028"},
            {"name": "SKA Phase 2 expansion", "type": "full array deployment", "launch_date": "2030s"},
        ],
    },
    # ── Fermilab ──
    "fermilab": {
        "active_missions": [
            {"name": "Muon g-2", "type": "precision particle physics", "status": "active", "launched": "2018"},
            {"name": "NOvA", "type": "neutrino oscillation experiment", "status": "active", "launched": "2014"},
            {"name": "MicroBooNE", "type": "neutrino detector", "status": "completed", "launched": "2015"},
            {"name": "Short-Baseline Neutrino Program", "type": "neutrino physics", "status": "active", "launched": "2021"},
        ],
        "upcoming_missions": [
            {"name": "DUNE (Deep Underground Neutrino Experiment)", "type": "long-baseline neutrino", "launch_date": "2028"},
            {"name": "PIP-II (Proton Improvement Plan)", "type": "accelerator upgrade", "launch_date": "2028"},
            {"name": "Mu2e", "type": "muon-to-electron conversion", "launch_date": "2026"},
        ],
    },
    # ── DESI (Dark Energy Spectroscopic Instrument) ──
    "desi": {
        "active_missions": [
            {"name": "DESI Survey", "type": "spectroscopic survey", "status": "active", "launched": "2021"},
            {"name": "Mayall 4m Telescope", "type": "optical telescope (host)", "status": "active", "launched": "1973"},
        ],
        "upcoming_missions": [
            {"name": "DESI-II", "type": "next-gen spectroscopic survey", "launch_date": "2028"},
        ],
    },
    "noirlab": {
        "active_missions": [
            {"name": "Gemini North (8.1m)", "type": "optical/IR telescope", "status": "active", "launched": "1999"},
            {"name": "Gemini South (8.1m)", "type": "optical/IR telescope", "status": "active", "launched": "2000"},
            {"name": "SOAR (4.1m)", "type": "optical telescope", "status": "active", "launched": "2004"},
            {"name": "Blanco 4m (CTIO)", "type": "optical telescope", "status": "active", "launched": "1974"},
            {"name": "WIYN (3.5m)", "type": "optical telescope", "status": "active", "launched": "1994"},
        ],
        "upcoming_missions": [
            {"name": "Vera C. Rubin Observatory (LSST)", "type": "10-year sky survey", "launch_date": "2025"},
        ],
    },
    "keck": {
        "active_missions": [
            {"name": "Keck I (10m)", "type": "optical/IR telescope", "status": "active", "launched": "1993"},
            {"name": "Keck II (10m)", "type": "optical/IR telescope", "status": "active", "launched": "1996"},
            {"name": "Keck Interferometer", "type": "optical interferometer", "status": "active", "launched": "2001"},
            {"name": "MOSFIRE spectrograph", "type": "multi-object IR spectrograph", "status": "active", "launched": "2012"},
        ],
        "upcoming_missions": [
            {"name": "Keck All-sky Precision Adaptive Optics", "type": "AO upgrade", "launch_date": "2027"},
        ],
    },
    "chandra": {
        "active_missions": [
            {"name": "Chandra X-ray Observatory", "type": "X-ray space telescope", "status": "active", "launched": "1999-07-23"},
            {"name": "ACIS (CCD Imaging Spectrometer)", "type": "X-ray detector", "status": "active", "launched": "1999"},
            {"name": "HRC (High Res Camera)", "type": "X-ray camera", "status": "active", "launched": "1999"},
        ],
        "upcoming_missions": [
            {"name": "Lynx X-ray Observatory", "type": "next-gen X-ray telescope", "launch_date": "2030s"},
        ],
    },
    "eht": {
        "active_missions": [
            {"name": "EHT Global Array", "type": "VLBI network (11 stations)", "status": "active", "launched": "2017"},
            {"name": "M87* Black Hole Image", "type": "first black hole image", "status": "completed", "launched": "2019"},
            {"name": "Sgr A* Black Hole Image", "type": "Milky Way black hole image", "status": "completed", "launched": "2022"},
        ],
        "upcoming_missions": [
            {"name": "next-gen EHT (ngEHT)", "type": "expanded array + space antenna", "launch_date": "2028"},
            {"name": "Black Hole Explorer (BHEX)", "type": "space-based VLBI", "launch_date": "2030"},
        ],
    },
    "icecube": {
        "active_missions": [
            {"name": "IceCube Neutrino Observatory", "type": "neutrino detector (1 km³ ice)", "status": "active", "launched": "2010"},
            {"name": "IceCube Upgrade", "type": "7 new detector strings", "status": "under construction", "launched": "2025"},
            {"name": "DeepCore", "type": "low-energy neutrino array", "status": "active", "launched": "2010"},
        ],
        "upcoming_missions": [
            {"name": "IceCube-Gen2", "type": "10× larger detector", "launch_date": "2030s"},
        ],
    },
    "ctao": {
        "active_missions": [
            {"name": "CTA-North (La Palma)", "type": "gamma-ray telescope array", "status": "under construction", "launched": "2024"},
            {"name": "CTA-South (Paranal)", "type": "gamma-ray telescope array", "status": "under construction", "launched": "2024"},
        ],
        "upcoming_missions": [
            {"name": "CTA Full Operations", "type": "118 telescopes, 3 sizes", "launch_date": "2028"},
        ],
    },
    "naoj": {
        "active_missions": [
            {"name": "Subaru Telescope (8.2m)", "type": "optical/IR telescope", "status": "active", "launched": "1999"},
            {"name": "Hyper Suprime-Cam", "type": "wide-field camera", "status": "active", "launched": "2014"},
            {"name": "Nobeyama 45m Radio Telescope", "type": "radio telescope", "status": "active", "launched": "1982"},
            {"name": "VERA", "type": "VLBI astrometry array", "status": "active", "launched": "2002"},
        ],
        "upcoming_missions": [
            {"name": "Prime Focus Spectrograph (PFS)", "type": "2400-fiber spectrograph", "launch_date": "2025"},
            {"name": "Thirty Meter Telescope (TMT)", "type": "30m optical/IR telescope", "launch_date": "2030s"},
        ],
    },
    "csiro": {
        "active_missions": [
            {"name": "ASKAP (Australian SKA Pathfinder)", "type": "radio interferometer (36 dishes)", "status": "active", "launched": "2012"},
            {"name": "Parkes/Murriyang (64m)", "type": "radio telescope", "status": "active", "launched": "1961"},
            {"name": "ATCA (Compact Array)", "type": "radio interferometer", "status": "active", "launched": "1988"},
            {"name": "Mopra 22m", "type": "radio telescope", "status": "active", "launched": "1968"},
        ],
        "upcoming_missions": [
            {"name": "SKA-Low (host)", "type": "SKA low-frequency array", "launch_date": "2028"},
        ],
    },
    "swpc": {
        "active_missions": [
            {"name": "Space Weather Prediction", "type": "forecast center", "status": "active", "launched": "1965"},
            {"name": "GOES Solar Monitoring", "type": "real-time solar data", "status": "active", "launched": "continuous"},
            {"name": "DSCOVR (L1 monitor)", "type": "solar wind monitor", "status": "active", "launched": "2015"},
        ],
        "upcoming_missions": [
            {"name": "SWFO-L1", "type": "space weather follow-on", "launch_date": "2025"},
            {"name": "GOES-U", "type": "next-gen weather satellite", "launch_date": "2025"},
        ],
    },
    "spacex": {
        "active_missions": [
            {"name": "Starlink Constellation", "type": "internet satellite mega-constellation", "status": "active", "launched": "2019"},
            {"name": "Falcon 9", "type": "reusable medium-lift rocket", "status": "operational", "launched": "2010"},
            {"name": "Falcon Heavy", "type": "reusable heavy-lift rocket", "status": "operational", "launched": "2018"},
            {"name": "Dragon 2", "type": "crew/cargo spacecraft", "status": "operational", "launched": "2020"},
            {"name": "Starship", "type": "super-heavy reusable launch vehicle", "status": "in testing", "launched": "2023"},
        ],
        "upcoming_missions": [
            {"name": "Starship Lunar Landing (Artemis III)", "type": "crewed lunar lander", "launch_date": "2026"},
            {"name": "Mars missions", "type": "uncrewed Mars cargo", "launch_date": "2026+"},
            {"name": "Dear Moon (cancelled)", "type": "was lunar tourism", "launch_date": "cancelled"},
        ],
    },
    "rubin": {
        "active_missions": [
            {"name": "Simonyi Survey Telescope (8.4m)", "type": "wide-field optical telescope", "status": "commissioning", "launched": "2024"},
            {"name": "LSST Camera (3.2 GP)", "type": "world's largest digital camera", "status": "installed", "launched": "2024"},
        ],
        "upcoming_missions": [
            {"name": "Legacy Survey of Space and Time", "type": "10-year sky survey (20B galaxies)", "launch_date": "2025"},
        ],
    },
}

# ── Instruments & Detectors (facilities only) ────────────────────────

FACILITY_INSTRUMENTS: dict[str, list[dict]] = {
    "cern": [
        {"name": "ATLAS Detector", "type": "general-purpose particle detector", "status": "active", "specs": "46m long, 25m diameter, 7000 tonnes"},
        {"name": "CMS Detector", "type": "general-purpose particle detector", "status": "active", "specs": "21m long, 15m diameter, 14000 tonnes"},
        {"name": "ALICE TPC", "type": "time projection chamber", "status": "active", "specs": "heavy-ion collision tracker"},
        {"name": "LHCb VELO", "type": "vertex locator", "status": "active", "specs": "silicon pixel detector"},
        {"name": "LHC Dipole Magnets", "type": "superconducting magnets", "status": "active", "specs": "1232 magnets, 8.3 Tesla"},
        {"name": "RF Cavities", "type": "particle accelerator cavities", "status": "active", "specs": "400 MHz superconducting"},
    ],
    "ligo": [
        {"name": "H1 Interferometer", "type": "laser interferometer", "status": "active", "specs": "4 km arms, Hanford WA"},
        {"name": "L1 Interferometer", "type": "laser interferometer", "status": "active", "specs": "4 km arms, Livingston LA"},
        {"name": "Pre-Stabilized Laser", "type": "Nd:YAG laser", "status": "active", "specs": "200W, 1064nm wavelength"},
        {"name": "Seismic Isolation", "type": "active vibration isolation", "status": "active", "specs": "7-stage pendulum suspension"},
        {"name": "Squeezed Light Source", "type": "quantum noise reducer", "status": "active", "specs": "frequency-dependent squeezing"},
        {"name": "Photodetectors", "type": "gravitational-wave readout", "status": "active", "specs": "InGaAs photodiodes"},
    ],
    "eso": [
        {"name": "VLT Unit Telescopes (4x 8.2m)", "type": "optical/IR telescope", "status": "active", "specs": "Antu, Kueyen, Melipal, Yepun"},
        {"name": "MUSE Spectrograph", "type": "integral field spectrograph", "status": "active", "specs": "24 IFU modules, 1'×1' FOV"},
        {"name": "ESPRESSO", "type": "echelle spectrograph", "status": "active", "specs": "10 cm/s radial velocity precision"},
        {"name": "GRAVITY Interferometer", "type": "beam combiner", "status": "active", "specs": "VLTI K-band, 4 mas resolution"},
        {"name": "ALMA Antennas", "type": "radio dish array", "status": "active", "specs": "66 antennas, 12m & 7m dishes"},
        {"name": "HAWK-I Camera", "type": "wide-field IR imager", "status": "active", "specs": "4 Hawaii-2RG detectors"},
    ],
    "stsci": [
        {"name": "JWST NIRCam", "type": "near-infrared camera", "status": "active", "specs": "0.6-5μm, 2.2' × 4.4' FOV"},
        {"name": "JWST MIRI", "type": "mid-infrared instrument", "status": "active", "specs": "5-28μm, camera + spectrograph"},
        {"name": "JWST NIRSpec", "type": "near-infrared spectrograph", "status": "active", "specs": "micro-shutter array, R~2700"},
        {"name": "Hubble WFC3", "type": "wide field camera", "status": "active", "specs": "UV/optical/IR, 162\"×162\" FOV"},
        {"name": "Hubble COS", "type": "cosmic origins spectrograph", "status": "active", "specs": "UV spectroscopy, R~20000"},
        {"name": "JWST FGS/NIRISS", "type": "fine guidance + slitless spectrograph", "status": "active", "specs": "0.8-5μm, aperture masking"},
    ],
    "nrao": [
        {"name": "VLA Antennas", "type": "radio dish array", "status": "active", "specs": "27 × 25m dishes, Y-shaped"},
        {"name": "VLBA Stations", "type": "continent-scale interferometer", "status": "active", "specs": "10 × 25m dishes, 8600km baseline"},
        {"name": "GBT Receiver Suite", "type": "radio receivers", "status": "active", "specs": "0.3-116 GHz frequency coverage"},
        {"name": "WIDAR Correlator", "type": "digital signal processor", "status": "active", "specs": "16 Gpps, VLA backend"},
    ],
    "ska": [
        {"name": "SKA-Low Dipoles", "type": "low-frequency antenna array", "status": "under construction", "specs": "131,072 antennas, 50-350 MHz"},
        {"name": "SKA-Mid Dishes", "type": "radio dish array", "status": "under construction", "specs": "197 × 15m dishes, 350 MHz-15 GHz"},
        {"name": "MeerKAT L-band Receivers", "type": "radio receivers", "status": "active", "specs": "64 dishes, 900-1670 MHz"},
        {"name": "Central Signal Processor", "type": "correlator/beamformer", "status": "under construction", "specs": "petascale data processing"},
    ],
    "fermilab": [
        {"name": "Muon g-2 Storage Ring", "type": "precision magnet ring", "status": "active", "specs": "14m diameter, 1.45T field"},
        {"name": "NOvA Far Detector", "type": "neutrino detector", "status": "active", "specs": "14,000 tonnes liquid scintillator"},
        {"name": "ICARUS T600", "type": "liquid argon TPC", "status": "active", "specs": "760 tonnes LAr, dual TPC"},
        {"name": "PIP-II Linac", "type": "superconducting linear accelerator", "status": "under construction", "specs": "800 MeV, CW capable"},
    ],
    "desi": [
        {"name": "Focal Plane Array", "type": "robotic fiber positioner", "status": "active", "specs": "5000 fibers, 10 petals"},
        {"name": "Spectrographs", "type": "optical spectrograph bank", "status": "active", "specs": "10 units, 360-980nm, R~5000"},
        {"name": "Corrector Optics", "type": "wide-field corrector", "status": "active", "specs": "3.2° FOV, 6 lens elements"},
    ],
    "noirlab": [
        {"name": "Gemini GMOS", "type": "multi-object spectrograph", "status": "active", "specs": "optical imaging + spectroscopy"},
        {"name": "Gemini GNIRS", "type": "near-IR spectrograph", "status": "active", "specs": "1-5μm, R~1800 or R~18000"},
        {"name": "DECam", "type": "wide-field CCD camera", "status": "active", "specs": "520 MP, 2.2° FOV on Blanco 4m"},
        {"name": "NEID Spectrograph", "type": "extreme precision spectrograph", "status": "active", "specs": "<30 cm/s RV on WIYN 3.5m"},
    ],
    "keck": [
        {"name": "DEIMOS Spectrograph", "type": "multi-object spectrograph", "status": "active", "specs": "deep imaging, R~6000"},
        {"name": "NIRSPEC", "type": "near-IR spectrograph", "status": "active", "specs": "1-5.5μm, R up to 25000"},
        {"name": "OSIRIS + AO", "type": "integral field spectrograph", "status": "active", "specs": "with laser guide star AO"},
        {"name": "KCWI", "type": "cosmic web imager", "status": "active", "specs": "IFU, 350-560nm, R~900-20000"},
        {"name": "Keck AO System", "type": "adaptive optics", "status": "active", "specs": "laser guide star, Shack-Hartmann WFS"},
    ],
    "chandra": [
        {"name": "HRMA Mirrors", "type": "grazing-incidence X-ray mirrors", "status": "active", "specs": "4 nested paraboloid/hyperboloid pairs"},
        {"name": "ACIS CCD Array", "type": "X-ray CCD imaging spectrometer", "status": "active", "specs": "10 CCDs, 0.2-10 keV"},
        {"name": "HRC Microchannel Plate", "type": "X-ray camera", "status": "active", "specs": "highest angular resolution X-ray"},
        {"name": "HETG Gratings", "type": "high-energy transmission grating", "status": "active", "specs": "R~1000, 0.4-10 keV"},
    ],
    "eht": [
        {"name": "ALMA Phased Array", "type": "mm-wave antenna array", "status": "active", "specs": "most sensitive EHT station"},
        {"name": "SMA (Hawaii)", "type": "submillimeter array", "status": "active", "specs": "8 × 6m dishes, Mauna Kea"},
        {"name": "IRAM 30m (Spain)", "type": "mm-wave telescope", "status": "active", "specs": "Pico Veleta, 230/345 GHz"},
        {"name": "NOEMA (France)", "type": "mm interferometer", "status": "active", "specs": "12 × 15m antennas"},
        {"name": "Hydrogen Maser Clocks", "type": "atomic frequency standard", "status": "active", "specs": "1 ps timing precision"},
    ],
    "icecube": [
        {"name": "DOM Optical Sensors", "type": "digital optical module", "status": "active", "specs": "5160 DOMs in 1 km³ ice"},
        {"name": "DeepCore Infill Array", "type": "dense detector array", "status": "active", "specs": "8 extra strings, 10 GeV threshold"},
        {"name": "D-Egg Modules", "type": "dual-PMT optical module", "status": "under construction", "specs": "IceCube Upgrade, 700 new sensors"},
        {"name": "Surface Veto Array", "type": "cosmic ray detector", "status": "active", "specs": "IceTop ice-Cherenkov tanks"},
    ],
    "ctao": [
        {"name": "LST (23m)", "type": "large-sized telescope", "status": "active", "specs": "4 units, 20 GeV-3 TeV, La Palma"},
        {"name": "MST (12m)", "type": "medium-sized telescope", "status": "planned", "specs": "40 units, 80 GeV-50 TeV"},
        {"name": "SST (4m)", "type": "small-sized telescope", "status": "planned", "specs": "70 units, 1-300 TeV, Paranal"},
        {"name": "FlashCam / NectarCam", "type": "Cherenkov cameras", "status": "active", "specs": "1764-1855 pixel PMT cameras"},
    ],
    "naoj": [
        {"name": "Hyper Suprime-Cam", "type": "wide-field CCD camera", "status": "active", "specs": "870 MP, 1.5° FOV on Subaru"},
        {"name": "CHARIS IFS", "type": "integral field spectrograph", "status": "active", "specs": "coronagraphic, 1.1-2.4μm on Subaru"},
        {"name": "Nobeyama 45m Receiver", "type": "mm-wave receiver", "status": "active", "specs": "multi-beam, 22/43/86/115 GHz"},
        {"name": "SCExAO", "type": "extreme adaptive optics", "status": "active", "specs": "high-contrast imaging on Subaru"},
    ],
    "csiro": [
        {"name": "ASKAP PAF Receivers", "type": "phased array feed", "status": "active", "specs": "36 dishes × 188 beams, 30 deg² FOV"},
        {"name": "Parkes UWL Receiver", "type": "ultra-wideband receiver", "status": "active", "specs": "0.7-4 GHz continuous on 64m dish"},
        {"name": "ATCA CABB Correlator", "type": "broadband correlator", "status": "active", "specs": "2 GHz bandwidth, 6 × 22m dishes"},
    ],
    "swpc": [
        {"name": "GOES-16/17 SUVI", "type": "solar UV imager", "status": "active", "specs": "6 EUV channels, full-disk solar"},
        {"name": "DSCOVR Faraday Cup", "type": "solar wind plasma sensor", "status": "active", "specs": "L1 point, real-time solar wind"},
        {"name": "WSA-Enlil Model", "type": "solar wind forecast model", "status": "active", "specs": "3D MHD heliosphere simulation"},
    ],
    "rubin": [
        {"name": "LSST Camera", "type": "wide-field CCD camera", "status": "commissioning", "specs": "3.2 GP, 189 CCDs, 9.6 deg² FOV"},
        {"name": "M1M3 Mirror", "type": "primary/tertiary mirror", "status": "installed", "specs": "8.4m combined monolithic mirror"},
        {"name": "M2 Mirror", "type": "secondary mirror", "status": "installed", "specs": "3.4m convex aspheric"},
        {"name": "Calibration System", "type": "photometric calibrator", "status": "commissioning", "specs": "CBP + flat-field projector"},
    ],
}

# ── Cache ─────────────────────────────────────────────────────────────

_cache: dict = {"data": None, "expires": 0.0}
_CACHE_TTL = 3600  # 1 hour


# ── RSS parser ────────────────────────────────────────────────────────

async def _parse_rss(client: httpx.AsyncClient, url: str, limit: int = 5) -> list[dict]:
    """Parse RSS XML feed, return top N items as dicts."""
    try:
        resp = await client.get(url, timeout=15.0)
        resp.raise_for_status()
        root = ET.fromstring(resp.text)

        items = []
        # Standard RSS 2.0: channel/item
        for item in root.findall(".//item"):
            if len(items) >= limit:
                break
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            desc = (item.findtext("description") or "").strip()
            # Clean HTML from description
            desc = re.sub(r"<[^>]+>", "", desc).strip()
            if len(desc) > 200:
                desc = desc[:200] + "..."
            # Parse date to ISO
            date_str = ""
            if pub_date:
                try:
                    for fmt in ("%a, %d %b %Y %H:%M:%S %z", "%a, %d %b %Y %H:%M:%S %Z",
                                "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%d"):
                        try:
                            dt = datetime.strptime(pub_date.strip(), fmt)
                            date_str = dt.strftime("%Y-%m-%d")
                            break
                        except ValueError:
                            continue
                except Exception:
                    date_str = pub_date[:10]
            if title:
                items.append({"title": title, "url": link, "date": date_str, "summary": desc})
        return items
    except Exception as e:
        print(f"[space_agencies] RSS parse failed for {url}: {e}")
        return []


# ── HTML headline scraper ─────────────────────────────────────────────

async def _scrape_headlines(client: httpx.AsyncClient, url: str, limit: int = 5) -> list[dict]:
    """Scrape headlines from an HTML page using regex. Best-effort."""
    try:
        resp = await client.get(url, timeout=15.0, follow_redirects=True)
        resp.raise_for_status()
        html = resp.text

        items = []
        # Try to find links with text content in common news patterns
        # Pattern: <a href="...">headline text</a>
        patterns = [
            # Pattern 1: links inside heading tags
            r'<h[2-4][^>]*>\s*<a[^>]+href=["\']([^"\']+)["\'][^>]*>([^<]+)</a>',
            # Pattern 2: links with class containing title/headline
            r'<a[^>]+href=["\']([^"\']+)["\'][^>]*class=["\'][^"\']*(?:title|headline|news)[^"\']*["\'][^>]*>([^<]+)</a>',
            # Pattern 3: generic links in list items
            r'<li[^>]*>\s*<a[^>]+href=["\']([^"\']+)["\'][^>]*>([^<]{15,})</a>',
            # Pattern 4: any link with substantial text
            r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>([^<]{20,120})</a>',
        ]

        seen_titles = set()
        for pattern in patterns:
            for match in re.finditer(pattern, html, re.IGNORECASE | re.DOTALL):
                if len(items) >= limit:
                    break
                link = match.group(1).strip()
                title = match.group(2).strip()
                title = re.sub(r"\s+", " ", title)
                # Skip nav/footer links
                if any(skip in title.lower() for skip in [
                    "home", "contact", "about", "menu", "login", "search",
                    "cookie", "privacy", "terms", "sitemap", "subscribe",
                    "more", "read more", "click here",
                ]):
                    continue
                if title in seen_titles or len(title) < 10:
                    continue
                seen_titles.add(title)
                # Make absolute URL
                if link.startswith("/"):
                    from urllib.parse import urlparse
                    parsed = urlparse(url)
                    link = f"{parsed.scheme}://{parsed.netloc}{link}"
                items.append({"title": title, "url": link, "date": "", "summary": ""})
            if len(items) >= limit:
                break

        return items[:limit]
    except Exception as e:
        print(f"[space_agencies] HTML scrape failed for {url}: {e}")
        return []


# ── Per-agency news fetcher ───────────────────────────────────────────

async def _fetch_agency_news(client: httpx.AsyncClient, agency_id: str) -> list[dict]:
    """Fetch news for a single agency."""
    source = NEWS_SOURCES.get(agency_id)
    if not source:
        return []
    if source["type"] == "rss":
        return await _parse_rss(client, source["url"])
    else:
        return await _scrape_headlines(client, source["url"])


# ── Main entry point ──────────────────────────────────────────────────

async def fetch_all_agencies() -> dict:
    """Fetch all agency data. Returns cached result if within TTL."""
    now = time.time()
    if _cache["data"] and now < _cache["expires"]:
        return _cache["data"]

    try:
        async with httpx.AsyncClient(
            headers={"User-Agent": "QuarkOrbit/1.0 (space dashboard)"},
        ) as client:
            # Parallel fetch all agency news
            tasks = {aid: _fetch_agency_news(client, aid) for aid in AGENCIES}
            results = await asyncio.gather(*tasks.values(), return_exceptions=True)
            news_map = {}
            for aid, result in zip(tasks.keys(), results):
                if isinstance(result, Exception):
                    print(f"[space_agencies] Failed to fetch {aid}: {result}")
                    news_map[aid] = []
                else:
                    news_map[aid] = result

        # Build response
        agencies = {}
        for aid, meta in AGENCIES.items():
            static = STATIC_DATA.get(aid, {})
            agencies[aid] = {
                **meta,
                "news": news_map.get(aid, []),
                "active_missions": static.get("active_missions", []),
                "upcoming_missions": static.get("upcoming_missions", []),
                "rockets": static.get("rockets", []),
                "satellites": static.get("satellites", []),
                "instruments": FACILITY_INSTRUMENTS.get(aid, []),
            }

        data = {
            "agencies": agencies,
            "cached_at": datetime.utcnow().isoformat() + "Z",
        }

        _cache["data"] = data
        _cache["expires"] = now + _CACHE_TTL
        return data

    except Exception as e:
        print(f"[space_agencies] Critical error: {e}")
        if _cache["data"]:
            return _cache["data"]
        # Return static data only
        agencies = {}
        for aid, meta in AGENCIES.items():
            static = STATIC_DATA.get(aid, {})
            agencies[aid] = {
                **meta,
                "news": [],
                "active_missions": static.get("active_missions", []),
                "upcoming_missions": static.get("upcoming_missions", []),
                "rockets": static.get("rockets", []),
                "satellites": static.get("satellites", []),
                "instruments": FACILITY_INSTRUMENTS.get(aid, []),
            }
        return {"agencies": agencies, "cached_at": datetime.utcnow().isoformat() + "Z", "error": str(e)}
