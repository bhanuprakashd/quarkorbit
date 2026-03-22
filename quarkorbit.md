# QuarkOrbit — Complete Project Knowledge Base

## Project Overview

QuarkOrbit is an open-source, AI-powered space science platform with 50+ interactive tools. It pulls real-time data from 20+ scientific APIs (NASA, NOAA, SDSS, LIGO/GWOSC, SIMBAD, ATNF, HEASARC, AAVSO, CelesTrak, SpaceDevs, arXiv, OpenAlex) and presents it through interactive visualizations. AI analysis via OpenRouter adds intelligent narratives, classifications, and predictions to the data.

The platform is live at https://quarkorbit.in. The codebase is a monorepo at https://github.com/bhanuprakashd/quarkorbit containing a Next.js 16 frontend (deployed on Vercel) and a Python FastAPI backend (deployed on Railway).

No API keys are required for basic operation. All tools work immediately with free public science APIs. Optional keys (OpenRouter, NASA, ACLED) unlock AI analysis and higher rate limits.

---

## Architecture

### Monorepo Structure

```
quarkorbit/
  quarkorbit/                 — Next.js 16 frontend
    app/api/                  — 60+ API proxy routes (Next.js server)
    app/tools/                — 50 interactive tool pages (React)
    app/products/             — Tool directory with search and category filters
    app/research/             — Multi-source research paper search engine
    components/               — Header, Footer, shared UI components
  quarkorbit-backend/         — Python FastAPI backend
    tools/                    — 54 async Python tool modules
    main.py                   — FastAPI app, 76 registered API endpoints, lazy loading
  quarkorbit-dataset/         — 532K training examples from 100K research papers
  start.sh                    — One-command local dev startup script
  screenshots/                — App screenshots for documentation
```

### Data Flow

1. User opens a tool page in the browser (Next.js frontend on Vercel)
2. The page fetches data from a Next.js API route (`/api/tool-name`)
3. The API route proxies the request to the Python backend (FastAPI on Railway)
4. The backend tool module fetches real-time data from external scientific APIs
5. Data is cached in-memory with TTL (5 minutes to 2 hours depending on data freshness)
6. Optional AI analysis is generated via OpenRouter API
7. Response is returned as JSON through the proxy chain to the frontend
8. Frontend renders interactive visualizations (Three.js, SVG, Canvas, custom charts)

### Key Design Decisions

- **Lazy loading**: Backend uses `importlib` to lazy-load tool modules on first request, reducing startup memory from ~800MB to ~200MB
- **Cache with LRU eviction**: Each tool has a module-level `_cache` dict with TTL and max 100 entries to prevent memory growth
- **Curated fallbacks**: Every tool includes hardcoded real data as a fallback when external APIs are down (e.g., 51 real Type Ia supernovae, 24 famous variable stars, 15 O/B/A hot stars, 20 well-known pulsars)
- **No hardcoded fake data**: All curated fallback data is real astronomical data from published catalogs
- **SQL injection prevention**: SDSS/SIMBAD queries use server-side Python filtering instead of user input in SQL strings
- **SSRF protection**: Image URLs in Galaxy Classifier are validated against an allowlist of trusted astronomy hosts

---

## Frontend Stack

- **Framework**: Next.js 16 with App Router, TypeScript, React 19
- **3D Graphics**: Three.js, @react-three/fiber, @react-three/drei (satellite tracker, space navigator, spacecraft studio, space agencies globe)
- **Animations**: Framer Motion for page transitions and card animations
- **Charts**: Custom SVG (HR diagrams, P-Pdot plots, Hubble diagrams, T90 histograms, lensing diagrams), custom Canvas (light curves, scatter plots)
- **Math Rendering**: react-markdown + rehype-katex + remark-math
- **Styling**: Inline styles with CSS custom properties (dark theme). CSS variables: --bg-primary (#0a0a0f), --bg-card (#15151f), --accent-primary (#00d4ff), --accent-secondary (#7c3aed), --accent-tertiary (#10b981)
- **Responsive**: Custom `useIsMobile` hook at 768px breakpoint
- **Deployment**: Vercel with ISR caching (300-600s revalidation)

### Frontend Patterns

Every tool page follows a consistent pattern:
- `'use client'` directive
- useState/useEffect/useMemo/useCallback hooks
- isMobile responsive check via resize listener
- Loading state: Loader2 spinner from lucide-react
- Error state: AlertTriangle icon with retry button
- Stat cards at the top showing key metrics
- Filter pills for category/type selection
- Expandable cards for detailed information
- 100px paddingTop to clear the fixed navbar

---

## Backend Stack

- **Framework**: Python 3.11, FastAPI with CORS middleware
- **HTTP Client**: httpx (async) with asyncio.gather for parallel API calls
- **Dependencies**: skyfield (astronomy calculations), arxiv (paper search), semanticscholar (citations), defusedxml (safe XML parsing), python-dotenv
- **Deployment**: Railway with auto-deploy from GitHub

### Backend Patterns

Every tool module follows a consistent pattern:
- Async function as the main entry point
- `httpx.AsyncClient(timeout=30)` for external API calls
- `asyncio.gather(*tasks, return_exceptions=True)` for parallel fetches
- Module-level `_cache: dict = {}` with `_CACHE_TTL` and `_MAX_CACHE = 100`
- `_safe_float(v, default)` and `_safe_str(v, default)` helpers for null-safe parsing
- Structured JSON response with `last_updated` ISO timestamp
- Try/except with graceful degradation to curated fallback data
- Generic error messages in responses (no `str(e)` leak)

---

## Complete Tool Inventory (50+ tools)

### Astrophysics (10 AI-Powered Tools)

1. **AI Spectroscopy Lab** (`/tools/spectroscopy-lab`)
   - Data source: SDSS SkyServer SQL API (DR18)
   - Fetches real stellar and galaxy spectra, calculates radial velocity (relativistic for z>=0.1), Hubble law distances, color indices (u-g, g-r, r-i, i-z), temperature from g-r color
   - AI: OpenRouter generates compositional analysis for top 5 spectra by SNR
   - Visualization: Spectrum cards with magnitude dot visualization, color indices, expandable details

2. **Supernova Tracker** (`/tools/supernova-tracker`)
   - Data source: Open Supernova Catalog (astrocats API), curated fallback of 30 real supernovae
   - Classifies into Thermonuclear (Ia) and Core-collapse (II, Ib, Ic) groups
   - Calculates absolute magnitude, lookback time, energy estimates
   - AI: Progenitor analysis for top 5 events
   - Visualization: Type-colored badges, lookback time callout, energy comparison

3. **Pulsar Timing Lab** (`/tools/pulsar-lab`)
   - Data source: ATNF Pulsar Catalogue (HTML scraping with regex to strip embedded reference tags)
   - Calculates: characteristic age (P/2Pdot), surface magnetic field (3.2e19 * sqrt(P*Pdot)), spin-down luminosity, death line status
   - Curated fallback: 20 well-known pulsars
   - Visualization: SVG P-Pdot diagram with death line overlay, type-colored dots (millisecond=cyan, normal=white, magnetar=red)

4. **Gamma Ray Burst Command** (`/tools/grb-command`)
   - Data source: HEASARC Fermi GBM catalog (JSON primary, text fallback)
   - Classifies GRBs by T90: Short (<2s, neutron star merger), Long (>2s, collapsar), Ultra-long (>10000s)
   - Calculates isotropic energy estimates, galactic context from latitude
   - AI: Burst classification and afterglow prediction for top 5 most energetic
   - Visualization: T90 histogram with merger/collapsar boundary at 2 seconds

5. **Black Hole Atlas** (`/tools/black-hole-atlas`)
   - Data sources: SIMBAD TAP (X-ray binaries with otype='XB*', AGN/QSOs with otype='QSO'/'AGN'/'Sy1'/'Sy2'), GWOSC (merger remnants)
   - Calculates: Schwarzschild radius (2GM/c^2), event horizon area, Hawking temperature, evaporation time
   - Three BH categories: Stellar mass (5-100 solar masses), Merger remnants (from GW detections), Supermassive (10^6-10^10 solar masses)
   - Visualization: Logarithmic mass scale, type-colored badges, expandable physics details

6. **Variable Star Observatory** (`/tools/variable-stars`)
   - Data source: AAVSO VSX API (primary), SIMBAD TAP fallback, curated 24 famous variable stars fallback
   - Categories: Pulsating (Cepheid, RR Lyrae, Mira, Delta Scuti), Eclipsing (Algol, Beta Lyrae, W UMa), Eruptive (T Tauri, R CrB), Cataclysmic (Nova, Dwarf Nova), Rotating (BY Dra, RS CVn)
   - Calculates period-luminosity distance for Cepheids
   - Visualization: Period-amplitude scatter plot, inline SVG light curve hints

7. **Gravitational Lensing Lab** (`/tools/lensing-lab`)
   - Data source: SIMBAD TAP for known lens systems (otype='GrL'/'LeG'/'LeI'/'LeQ'), 15 curated famous lenses
   - Two modes: Catalog (known lenses) and Calculator (custom parameters)
   - Calculator computes: Einstein radius, magnification profile at multiple offsets, image positions, time delay between images, critical surface density
   - Cosmological distances via numerical integration of flat LCDM model (500 steps)
   - Input clamping: mass [1, 1e16] solar masses, redshift [0.001, 20.0]
   - Visualization: SVG lensing diagram with Einstein ring, image positions, magnification bar chart

8. **Stellar Evolution Engine** (`/tools/stellar-evolution`)
   - Data source: SIMBAD TAP for 150 nearest stars with spectral types and parallax, plus 15 curated O/B/A hot stars for diversity
   - Calculates: distance from parallax, absolute magnitude, luminosity, temperature from spectral type lookup, mass from luminosity (M/M_sun = (L/L_sun)^(1/3.5)), radius, main sequence lifetime, stellar fate prediction
   - Stellar fates: Red dwarf -> helium white dwarf, Solar-type -> red giant -> planetary nebula -> white dwarf, Massive -> supergiant -> Type II supernova -> neutron star, Very massive -> supergiant -> hypernova -> black hole
   - AI: Analysis for top 5 most interesting stars
   - Visualization: Interactive HR diagram (temperature vs luminosity, log-log), color-coded by spectral class (O=blue through M=red), sized by mass, zone labels (Supergiants, Giants, Main Sequence, White Dwarfs)

9. **Multi-Messenger Astronomy Hub** (`/tools/multi-messenger`)
   - Data sources: GWOSC (gravitational waves), NOAA GOES (X-ray flares, proton flux), GCN NASA (circulars for neutrino/radio/GRB alerts)
   - Cross-correlates events across messengers within 1-day temporal window
   - Flags multi-messenger candidates when events coincide across different channels
   - Correlation loop capped at 100 events to prevent O(n^2) performance issues
   - Visualization: 5-channel status dashboard (GW, EM, Cosmic Rays, Neutrinos, Radio), unified event timeline with color-coded borders

10. **Dark Energy Survey** (`/tools/dark-energy`)
    - Data sources: Open Supernova Catalog (Type Ia), SDSS galaxy redshifts, curated 51 real Type Ia SNe fallback (from Riess et al. 1998, Perlmutter et al. 1999)
    - Constructs Hubble diagram: redshift (z) vs distance modulus (mu)
    - Generates 3 cosmological model curves: Empty universe, Matter-only (Omega_m=1), Standard LCDM (Omega_m=0.3, Omega_Lambda=0.7)
    - Measures H0 from low-z SNe (z < 0.05) with uncertainty
    - Compares with Planck (67.4 km/s/Mpc) and SH0ES (73.0 km/s/Mpc) values
    - Calculates dark energy significance from high-z residuals
    - AI: Explains what the Hubble diagram proves about dark energy
    - Visualization: SVG Hubble diagram with amber data points, 3 overlaid model curves, "Dark Energy Dominates" label at z > 0.3, H0 comparison bar

### Astronomy & Cosmology (7 Tools)

11. **StarWhisper** (`/tools/starwhisper`) — Tonight's best deep-sky objects for your location, with real weather from Open-Meteo and visibility scoring. 110 Messier objects with RA/Dec/magnitude. Spherical trigonometry for altitude/azimuth calculation.

12. **Cosmic Event Detector** (`/tools/cosmic-events`) — Live alerts from NOAA solar flares, NASA NEO close approaches, USGS earthquakes, and NASA DONKI space weather notifications. 7 parallel API fetches. NASA API key (DEMO_KEY by default).

13. **Galaxy Classifier** (`/tools/galaxy-classifier`) — Search galaxies from SDSS/NED, AI morphological classification using OpenRouter vision models. SSRF protection on image URLs (allowlist: skyserver.sdss.org, sky.esa.int, stsci.edu, nasa.gov).

14. **Universe Digital Twin** (`/tools/universe-twin`) — 3D visualization of 1500+ real galaxies from astronomical surveys using Three.js.

15. **Exoplanet Transit Lab** (`/tools/exoplanet-transit`) — Confirmed exoplanets from NASA Exoplanet Archive (TAP SQL queries), Kepler/TESS light curves from MAST Portal API. Transit dip detection, period/depth estimation, planet radius calculation.

16. **Gravitational Wave Explorer** (`/tools/gravitational-waves`) — 200+ events from GWOSC. GPS time to UTC conversion, event classification (BBH/BNS/NSBH), narrative generation, deduplication (keeps highest version per event).

17. **Tonight's Sky** (`/tools/tonights-sky`) — Personalized nightly sky briefing with planet visibility, Moon phase, meteor showers, ISS passes.

### Orbital Mechanics & Space Tech (9 Tools)

18. **3D Satellite Tracker** (`/tools/satellite-tracker`) — 15,000+ objects tracked in real-time using TLE data from CelesTrak. SGP4 orbital propagation. Three.js 3D globe visualization with orbit paths. AI satellite information lookup.

19. **Space Navigator** (`/tools/space-navigator`) — AI-powered interplanetary route planner. Lambert solver for transfer orbits, gravity assist routing, porkchop plot integration. 3D animated space travel visualization. Imports shared orbital mechanics from mission_planner module.

20. **Mission Planner** (`/tools/mission-planner`) — AI chat-driven mission design. LLM-powered planning with tool calls (planetary positions via Skyfield/de421.bsp, Lambert solvers, delta-v budgets). Deep copy of shared defaults to prevent mutation.

21. **Mission Architect** (`/tools/mission-architect`) — Describe a space mission in plain English, AI designs orbital mechanics, propulsion system, power budget, and communications architecture.

22. **Spacecraft Design Studio** (`/tools/spacecraft-studio`) — 53 rockets worldwide with interactive 3D models. Full specifications, stage details, engine data. Filter by agency, sort by height/payload/thrust.

23. **N-Body Simulator** (`/tools/nbody-simulator`) — Real-time gravitational simulation with preset systems (inner solar system, Jupiter moons, binary stars). Custom body placement. Velocity Verlet integration.

24. **Porkchop Plot Generator** (`/tools/porkchop-plot`) — Interplanetary transfer window optimization. Lambert solver grid across departure/arrival dates. Heatmap of delta-v values. API route reshapes backend grid (transposes departure/arrival axes).

25. **Launch Tracker** (`/tools/launch-tracker`) — Live upcoming and recent launches from SpaceDevs Launch Library 2 API. Countdown timer, status filtering, agency and pad statistics.

26. **SatNet Optimizer** (`/tools/satnet-optimizer`) — Constellation coverage analysis for 7 major constellations (Starlink, OneWeb, Iridium, GPS, Galileo, GLONASS, BeiDou). TLE propagation, coverage grid computation, location-specific analysis.

### Communications Engineering (12 Tools)

27. **DSN Live** (`/tools/dsn-live`) — Real-time NASA Deep Space Network antenna status from NASA's DSN Now XML feed.
28. **Link Budget Calculator** (`/tools/link-budget`) — RF link analysis with preset scenarios and AI natural language input via OpenRouter.
29. **Optical Link Budget** (`/tools/optical-link`) — Free-space optical laser communications modeling with atmospheric turbulence.
30. **RF Spectrum Analyzer** (`/tools/rf-spectrum`) — Interactive frequency allocation chart for space services.
31. **Signal Classifier** (`/tools/signal-classifier`) — AI-powered space signal type identification from signal characteristics.
32. **Antenna Designer** (`/tools/antenna-designer`) — Performance calculator for dipole, Yagi, parabolic, helical, and patch antennas. SVG polar radiation pattern visualization.
33. **QKD Simulator** (`/tools/qkd-simulator`) — BB84 quantum key distribution over satellite links with QBER calculation.
34. **DTN Visualizer** (`/tools/dtn-visualizer`) — Delay-tolerant networking message propagation visualization across the solar system.
35. **Doppler Calculator** (`/tools/doppler-calculator`) — Relativistic Doppler shift calculations for spacecraft tracking.
36. **Comm Window Planner** (`/tools/comm-window`) — Satellite communication pass predictions for any ground station.
37. **Telemetry Decoder** (`/tools/telemetry-decoder`) — Database of 30+ satellite beacon frequencies, modulation types, and protocols.
38. **Constellation Coverage** (`/tools/constellation-optimizer`) — Coverage analysis, footprint radius, revisit time, gap analysis.

### Space Weather & Solar (4 Tools)

39. **Space Weather Center** (`/tools/space-weather`) — 7 parallel NOAA/SWPC endpoints: solar wind plasma, Kp index, X-ray flux, active regions, aurora forecast, alerts. 10-minute cache. Active region parsing handles both lowercase and capitalized NOAA field names.

40. **Solar Observatory** (`/tools/solar-observatory`) — 9 live SDO/SOHO solar images, NOAA solar wind/flux/sunspot data. Active regions with flare probabilities.

41. **Solar Flare Predictor** (`/tools/solar-flare-predictor`) — X-ray flux monitoring and flare probability based on active region classification.

42. **Space Weather Comms Impact** (`/tools/comms-impact`) — Maps current solar activity to effects on each frequency band (HF blackouts, Ka-band scintillation, GPS degradation).

### Defense & Aerospace Intelligence (3 Tools)

43. **Military Aircraft Tracker** (`/tools/military-aircraft`) — Live military aircraft via OpenSky Network filtered by ICAO hex ranges and callsign patterns. Rate-limited on OpenSky free tier.

44. **Conflict & Strike Monitor** (`/tools/conflict-monitor`) — GDELT conflict articles (ACLED with API key), NASA FIRMS thermal anomaly detection (updated URL: firms.modaps.eosdis.nasa.gov/data/active_fire/modis-c6.1/csv/). RSS feeds from BBC World, UN Peace & Security, Al Jazeera, Defense News.

45. **Defense News Intelligence** (`/tools/defense-news`) — Aggregated live feeds from Breaking Defense, The War Zone, Defense News, and more.

### Physics & Propulsion (3 Tools)

46. **Nuclear Propulsion Lab** (`/tools/nuclear-propulsion`) — Compare 6 propulsion types (chemical, nuclear thermal, nuclear electric, VASIMR, fusion, antimatter) using Tsiolkovsky rocket equation. Destinations: Mars, Jupiter, Saturn, Alpha Centauri. Math.exp overflow guard for interstellar delta-v calculations.

47. **Radiation Calculator** (`/tools/radiation-calculator`) — Space radiation environment: GCR, solar particle events, Van Allen belts. Shielding effectiveness calculations.

48. **Asteroid Threat Dashboard** (`/tools/asteroid-threats`) — JPL Sentry risk objects, CNEOS close approaches, fireball events.

### Additional Tools

49. **NASA Dashboard** (`/tools/nasa-dashboard`) — Aggregated NASA data: NEOs, ISS/satellite positions, space weather, exoplanets, Mars weather (-62C). AI chat with debris context.

50. **World Space Intelligence** (`/tools/space-agencies`) — 27 space organizations with live news scraping. 3D globe showing global space infrastructure. ErrorBoundary + Suspense for texture loading.

51. **AI Space Research** (`/tools/ai-space-research`) — Latest papers from arXiv + Semantic Scholar + CrossRef + GitHub + PyPI across 5 domains. 33 curated space science Python libraries.

---

## Research Engine

The research page (`/research`) searches papers across multiple sources simultaneously:
- arXiv API (primary)
- Semantic Scholar API (citation enrichment)
- OpenAlex API (trending papers, concept injection)
- INSPIRE-HEP (high-energy physics)

Features: Domain filtering (7 domains), AI-powered relevance ranking (40/30/30 formula), citation counts, related papers, trending topics.

---

## Dataset

The `quarkorbit-dataset/` directory contains a training dataset built from 100K+ research papers:
- 532K training examples in ChatML format
- Covers 7 domains: quantum physics, astronomy, cosmology, aerospace, communications, space technology, general physics
- Built using a "Turbo Fleet" architecture: 16 parallel PDF extraction workers
- Processed through multiple enrichment stages: abstract extraction, full-text extraction, Q&A generation

---

## Security Measures

- No hardcoded API keys in any source file. All secrets via environment variables.
- SQL injection prevention: User search input filtered in Python, not interpolated into SQL strings sent to SDSS/SIMBAD
- SSRF protection: Galaxy Classifier validates image URLs against allowlist of trusted astronomy hosts
- Cache size limits: Max 100 entries per tool with LRU eviction to prevent memory DoS
- Input clamping: Lensing Lab clamps mass to [1, 1e16], redshift to [0.001, 20.0]
- Math overflow guards: Nuclear Propulsion Lab caps exp() exponent at 700 to prevent infinity
- Generic error messages: Responses return "Service temporarily unavailable" instead of raw exception strings
- .gitignore covers .env*, .key, .pem files

---

## API Endpoints (76 total)

The backend exposes 76 API endpoints. Key patterns:
- `GET /api/{tool-name}` — Returns tool data (most tools)
- `GET /api/{tool-name}?search=X&type=Y` — Filtered results
- `POST /api/{tool-name}/chat` — AI chat endpoints (Mission Planner, NASA Dashboard, Satellite Tracker)
- `GET /api/search?q=X&domain=Y` — Research paper search
- `GET /api/trending` — Trending papers
- `GET /api/related?doi=X` — Related papers

---

## Deployment Configuration

- **Frontend (Vercel)**: Root directory `quarkorbit`, framework Next.js, auto-detected
- **Backend (Railway)**: Root directory `quarkorbit-backend`, Python FastAPI, `uvicorn main:app --host 0.0.0.0 --port $PORT`
- **Local dev**: `./start.sh` runs both with hot reload. Backend at port 8000, frontend at port 3000
- **Environment**: `NEXT_PUBLIC_BACKEND_URL` or `BACKEND_URL` points frontend to backend (defaults to Railway production URL)

---

## Key Technical Challenges Solved

1. **ATNF Pulsar Catalogue parsing**: The catalogue returns HTML with embedded `<a>` reference tags mixed into data columns. Parser uses regex to strip HTML, then positional extraction of pulsar names (J/B prefix), numeric values, and type keywords.

2. **SIMBAD TAP API**: SIMBAD's ADQL doesn't support `LIKE` on `otype` column. Must use exact object type codes (`XB*`, `QSO`, `AGN`, `GrL`, `Ce*`, `Mira`, `RR*`, `EB*`). Column `flux_V` doesn't exist; must use `allfluxes` join table or spectral-type-based estimates.

3. **Astrocats API reliability**: The Open Supernova Catalog API frequently returns empty `{}` or times out. Solved with curated fallback datasets of real astronomical data.

4. **NOAA field name changes**: NOAA solar_regions.json changed from capitalized keys (`Region`, `Magclass`) to lowercase (`region`, `mag_class`). Parser handles both casings.

5. **Math.exp overflow**: Tsiolkovsky rocket equation for chemical propulsion to Alpha Centauri requires exp(9838), which overflows to infinity. Guarded with exponent cap at 700.

6. **Vercel free tier deployment**: Git commits from CI/automated tools are blocked. Must deploy via `vercel --prod --yes` CLI instead of git push auto-deploy.

7. **Memory management**: FastAPI backend lazy-loads tool modules via `importlib` wrapper, reducing startup from ~800MB to ~200MB. Each tool's cache has LRU eviction at 100 entries.
