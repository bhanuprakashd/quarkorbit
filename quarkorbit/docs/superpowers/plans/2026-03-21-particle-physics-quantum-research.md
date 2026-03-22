# Particle Physics & Quantum Mechanics — API & Data Source Research

**Date:** 2026-03-21
**Status:** Research Complete

---

## 1. VERIFIED WORKING APIs

### A. PDG API (Particle Data Group) — pdgapi.lbl.gov
- **Status: WORKING** (JSON REST API)
- **Endpoint:** `https://pdgapi.lbl.gov/summaries/{PDGID}` — returns particle properties as JSON
- **Example:** `GET /summaries/S008` returns pion (pi+-) mass = 139.5704 MeV, mean life = 2.6033e-8 s
- **Data includes:** mass, width, mean life, error bars, scale factors, value_text
- **Docs:** `https://pdgapi.lbl.gov/doc` (Sphinx docs with REST API, Python API, PDG identifiers)
- **Note:** `/summaries` and `/pdgid` list endpoints return HTML error (may need auth or specific format header). Individual particle lookups by PDGID work perfectly.
- **No API key required**

### B. PDG Machine-Readable Data File
- **Status: WORKING** (plain text, parseable)
- **URL:** `https://pdg.lbl.gov/2024/mcdata/mass_width_2024.mcd`
- **Contains:** 226 particles with mass, width, errors, MC ID numbers, particle names
- **Format:** Fixed-width FORTRAN format — easily parseable in JS
- **Includes:** gamma, W, Z, Higgs, all quarks, leptons, mesons, baryons
- **No API key required**

### C. CERN Open Data Portal API
- **Status: WORKING** (Invenio-based REST API)
- **Base:** `https://opendata.cern.ch/api/records/`
- **65,870 total datasets** (45,712 online, 20,156 partial)
- **Query params:** `?type=Dataset&subtype=Derived&experiment=CMS&page=1&size=10`
- **Facets available:** experiment (CMS/ATLAS/ALICE/LHCb), category (Heavy-Ion, B-Physics, etc.), file format, year
- **51,955 derived CMS datasets** — lightweight, web-accessible
- **1,006 glossary entries** — particle physics terms
- **55 software tools** — analysis frameworks
- **No API key required**

### D. INSPIRE-HEP API
- **Status: WORKING** (REST API, JSON)
- **Base:** `https://inspirehep.net/api/`
- **Endpoints:** `/literature`, `/conferences`, `/authors`, `/institutions`, `/journals`
- **153,139+ particle physics papers** searchable
- **Rich metadata:** titles, authors, keywords, arxiv IDs, DOIs, abstracts
- **Supports:** sort, pagination, field filtering, full-text search
- **No API key required**

### E. HEPData (High Energy Physics Data)
- **Status: PARTIALLY WORKING**
- **Search:** `https://www.hepdata.net/search/?q=higgs&format=json` — returns JSON with 473 Higgs results
- **Record:** `https://www.hepdata.net/record/ins{INSPIRE_ID}?format=json` — returns record metadata
- **Table download:** `https://www.hepdata.net/download/table/ins{ID}/Table%201/yaml` — returns YAML data tables
- **Note:** `/api` base returns 404; use `/search/` and `/record/` endpoints instead
- **No API key required**

### F. NIST Atomic Spectra Database
- **Status: WORKING** (CGI-based, returns TSV)
- **URL:** `https://physics.nist.gov/cgi-bin/ASD/lines1.pl?spectra=H&format=3&...`
- **Returns:** wavelengths, transition probabilities, energy levels, quantum numbers, configurations
- **Hydrogen spectral lines** fully available with Lyman/Balmer/Paschen series data
- **Supports any element** by changing `spectra=` parameter
- **No API key required**

---

## 2. NOT WORKING / UNAVAILABLE

### A. LHC Beam Status / Machine Status
- **Vistar pages:** `op-webtools.web.cern.ch/vistar/` — returns 200 but redirects to a dashboard (likely image-based, not API)
- **No public JSON/REST API found** for live LHC beam status
- **`lpc.web.cern.ch/cgi-bin/scheddump.py`** — not tested (likely internal)
- **Verdict:** No usable live LHC data feed for web tools

### B. PDG REST API (full list endpoints)
- `pdgapi.lbl.gov/summaries` (without ID) — returns non-JSON (may require Python client)
- `pdgapi.lbl.gov/particles` — returns HTML error page
- `pdgapi.lbl.gov/pdgid` — returns non-JSON
- **Individual particle lookups DO work** — just need known PDGIDs

---

## 3. BUILDABLE WEB TOOLS

### Tool 1: Particle Explorer / Standard Model Catalog
**Data sources:** PDG API (`/summaries/{PDGID}`) + PDG mcdata file (226 particles)
**Features:**
- Interactive Standard Model grid (quarks, leptons, bosons)
- Click any particle → mass, width, lifetime, decay modes
- Search/filter by mass range, charge, spin, type
- Compare particles side-by-side
- 3D visualization of particle families
**Feasibility:** HIGH — all data freely available, no API key needed

### Tool 2: Decay Chain Visualizer
**Data sources:** PDG API (decay modes from summaries) + AI-enhanced descriptions
**Features:**
- Select a particle → see interactive decay tree
- Animated decay chains (e.g., Higgs → WW → leptons+neutrinos)
- Conservation law verification (charge, lepton number, baryon number)
- Branching ratio visualization (sunburst chart)
**Feasibility:** HIGH — PDG API provides decay modes and branching ratios

### Tool 3: Quantum Mechanics Playground
**Data sources:** Pure computation (no external API needed) + NIST for spectral validation
**Features:**
- **Particle in a Box:** slider for box width, quantum number → wavefunction + probability density
- **Quantum Harmonic Oscillator:** energy levels, wavefunctions (Hermite polynomials)
- **Hydrogen Atom:** energy levels, orbital shapes (spherical harmonics), spectral lines
- **Quantum Tunneling:** barrier height/width sliders → transmission probability animation
- **Schrodinger Equation Solver:** 1D potential well editor → eigenstate finder
**Feasibility:** HIGH — all computational, validated against NIST hydrogen spectra

### Tool 4: CERN Data Explorer
**Data sources:** CERN Open Data API (65,870 datasets)
**Features:**
- Browse/search CERN experimental datasets by experiment, year, type
- Histogram viewer for derived datasets
- Invariant mass plot builder (Higgs discovery recreation)
- Event display for CMS/ATLAS open data
**Feasibility:** MEDIUM — API works but actual data files are in ROOT format (need server-side processing or JSROOT library)

### Tool 5: HEP Research Navigator
**Data sources:** INSPIRE-HEP API + HEPData + AI summaries
**Features:**
- Search particle physics papers with AI-enhanced summaries
- Trending research topics visualization
- Citation network explorer
- Experimental results browser (HEPData tables as interactive charts)
**Feasibility:** HIGH — all APIs working and free

### Tool 6: Feynman Diagram Builder
**Data sources:** Standard Model vertex rules (hardcoded) + AI assistance
**Features:**
- Drag-and-drop Feynman diagram editor
- Auto-validate conservation laws at each vertex
- Calculate diagram contributions (tree-level)
- Export as SVG/PNG
- Common process library (e+e- → mu+mu-, Compton scattering, etc.)
**Feasibility:** HIGH — purely computational, well-defined rules

---

## 4. RECOMMENDED PRIORITY ORDER

| Priority | Tool | Data Source | Effort | User Value |
|----------|------|-------------|--------|------------|
| 1 | Particle Explorer | PDG API + mcdata | Medium | Very High |
| 2 | Quantum Playground | Computation + NIST | Medium | Very High |
| 3 | Decay Chain Visualizer | PDG API | Medium | High |
| 4 | Feynman Diagram Builder | Hardcoded rules | High | High |
| 5 | HEP Research Navigator | INSPIRE + HEPData | Medium | Medium |
| 6 | CERN Data Explorer | CERN Open Data | High | Medium |

---

## 5. KEY API REFERENCE

```
# PDG particle data (single particle by PDGID)
GET https://pdgapi.lbl.gov/summaries/S008    # pi+-
GET https://pdgapi.lbl.gov/summaries/S003    # electron
GET https://pdgapi.lbl.gov/summaries/S043    # Higgs

# PDG mass/width file (all 226 particles)
GET https://pdg.lbl.gov/2024/mcdata/mass_width_2024.mcd

# CERN Open Data
GET https://opendata.cern.ch/api/records/?type=Dataset&experiment=CMS&page=1&size=10
GET https://opendata.cern.ch/api/records/{id}

# INSPIRE-HEP
GET https://inspirehep.net/api/literature?q=higgs&size=10&sort=mostrecent
GET https://inspirehep.net/api/literature/{id}

# HEPData
GET https://www.hepdata.net/search/?q=higgs&format=json
GET https://www.hepdata.net/record/ins{INSPIRE_ID}?format=json

# NIST Atomic Spectra (hydrogen)
GET https://physics.nist.gov/cgi-bin/ASD/lines1.pl?spectra=H&format=3&...
```

## 6. STANDARD MODEL PARTICLE PDGID REFERENCE

Known working PDGIDs for the PDG API:
- S003 = electron, S004 = muon, S035 = tau
- S008 = pi+-, S010 = K+-
- S043 = Higgs boson
- S044 = W boson, S044 = Z boson (verify)
- Full list requires PDG Python client (`pip install particle` or `pdg` package)

**Recommendation:** Parse the mcdata file for the complete particle catalog, use the PDG API for detailed properties of specific particles.
