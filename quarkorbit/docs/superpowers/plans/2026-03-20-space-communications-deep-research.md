# Space Communications Deep Research — QuarkOrbit
**Date:** 2026-03-20
**Status:** Complete

---

## 1. FREE APIs & DATA SOURCES

### 1.1 NASA Deep Space Network (DSN) Live Feed
- **URL:** `https://eyes.nasa.gov/dsn/data/dsn.xml` (live XML feed, updates every 5 seconds)
- **Viz:** https://eyes.nasa.gov/apps/dsn-now/
- **Free:** Yes, no API key needed
- **Data:** Real-time dish activity (azimuth, elevation, wind speed), spacecraft being tracked (SPP, SOHO, KPLO, Mars Odyssey etc.), signal bands (S/X/Ka), data rates, up/downleg ranges, round-trip light time
- **Stations:** Goldstone (gdscc), Madrid (mdscc), Canberra (cdscc)
- **BUILD:** Real-time DSN dashboard with live dish visualization, spacecraft communication timeline, signal strength monitor

### 1.2 SatNOGS (Open Source Ground Station Network)
- **API:** `https://db.satnogs.org/api/` (REST API)
- **Endpoints:** `/satellites/`, `/transmitters/`, `/telemetry/`, `/tle/`, `/modes/`, `/artifacts/`, `/optical-observations/`
- **Network:** `https://network.satnogs.org/` (observation scheduling)
- **GitLab:** https://gitlab.com/librespacefoundation/satnogs
- **Free:** Yes (CC-BY-SA license)
- **BUILD:** Satellite transmitter explorer, live observation feed, telemetry dashboard

### 1.3 N2YO Satellite Tracking API
- **URL:** https://www.n2yo.com/api/
- **Free:** Yes (1000 requests/hour, API key required)
- **Endpoints:** TLE data, satellite positions, visual passes, radio passes
- **BUILD:** Pass prediction tool, communication window planner, radio pass scheduler

### 1.4 NASA DONKI (Space Weather Events)
- **URL:** `https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/`
- **Also via:** `https://api.nasa.gov/DONKI/` (with NASA API key)
- **Free:** Yes
- **Events:** CME, Solar Flare, SEP, Interplanetary Shock, Geomagnetic Storm, Radiation Belt Enhancement, High Speed Stream, Magnetopause Crossing
- **Format:** JSON
- **BUILD:** Space weather impact on communications dashboard, CME alert system for satellite operators

### 1.5 NOAA DSCOVR Real-Time Solar Wind
- **URL:** https://www.swpc.noaa.gov/products/real-time-solar-wind
- **Data service:** JSON format, up to 7 days, 1-second magnetometer / 20-second plasma resolution
- **Free:** Yes
- **BUILD:** Solar wind impact predictor for satellite communications, radio blackout warning system

### 1.6 Ionospheric TEC Maps
| Source | URL | Notes |
|--------|-----|-------|
| NASA CDDIS IONEX | https://cddis.nasa.gov/archive/gnss/products/ionex/ | Global TEC maps, free |
| IGS Ionosphere WG | https://igs.org/wg/ionosphere/ | Final, rapid, real-time, predicted TEC maps |
| ESA TEC Maps | https://swe.ssa.esa.int/tio_tcf | 6-hour forecast + near-real-time |
| NOAA NA-TEC | https://www.swpc.noaa.gov/products/north-american-total-electron-content | North America TEC, free |
| NASA JPL Ionosphere | https://iono.jpl.nasa.gov/ | GUARDIAN system, GNSS-based |
| Australia SWS | https://www.sws.bom.gov.au/Satellite/2/2 | Global TEC map |
- **BUILD:** Ionospheric impact on satellite comms visualizer, GPS error predictor, HF radio propagation tool

### 1.7 CelesTrak / Space-Track
- **CelesTrak:** https://celestrak.org/ — Free TLE data, no account needed for basic access
- **Space-Track:** https://www.space-track.org/ — Official NORAD TLE data, free account required
- **BUILD:** Orbit propagation, conjunction analysis, communication window prediction

### 1.8 AMSAT Amateur Satellite Database
- **URL:** https://amsat.org/amateur-satellite-index/
- **Frequencies:** https://amsat-uk.org/satellites/frequencies-of-active-satellites/
- **JE9PEL List:** Comprehensive uplink/downlink frequency spreadsheet
- **BUILD:** Ham radio satellite frequency explorer, pass prediction for amateur operators

### 1.9 ITU SpaceExplorer (Frequency Allocations)
- **URL:** https://www.itu.int/hub/2022/09/itu-space-explorer-satellite-data-dashboards/
- **Data:** Master International Frequency Register (MIFR), spectrum occupancy, satellite network regulatory data
- **Free:** Partially (basic access free, full access for ITU members via TIES)
- **BUILD:** RF spectrum allocation visualizer, frequency band explorer for satellite missions

### 1.10 ITU-Rpy (ITU-R Propagation Models)
- **GitHub:** https://github.com/inigodelportillo/ITU-Rpy/
- **Docs:** https://itu-rpy.readthedocs.io/
- **Free:** Yes, open source Python library
- **Models:** ITU-R P.452, P.530, P.618, P.676, P.835, P.836, P.837, P.838, P.839, P.840, P.1511, P.1853, P.2041
- **BUILD:** Rain fade calculator, atmospheric attenuation predictor, propagation loss estimator

### 1.11 TinyGS (Tiny Ground Station Network)
- **URL:** https://github.com/G4lile0/tinyGS
- **Free:** Yes, open source
- **What:** LoRa-based satellite ground station network using ESP32 boards
- **BUILD:** IoT satellite ground station dashboard, TinyGS vs SatNOGS comparison tool

### 1.12 GPS/GNSS Status
- **GPS.gov:** https://www.gps.gov/ — Official US GPS status
- **NAVCEN:** https://www.navcen.uscg.gov/ — Coast Guard GPS status
- **IGS:** https://igs.org/ — International GNSS Service
- **BUILD:** Multi-GNSS constellation health monitor, GPS/Galileo/GLONASS/BeiDou status dashboard

---

## 2. OPEN SOURCE TOOLS & GITHUB REPOS

### 2.1 Satellite Telemetry Decoders
| Project | Stars | Language | URL |
|---------|-------|----------|-----|
| gr-satellites | 917 | C++/Python | https://github.com/daniestevez/gr-satellites |
| jradio | 66 | Java | https://github.com/dernasherbrezon/jradio |
| SatsDecoder | 61 | Python | https://github.com/baskiton/SatsDecoder |
| gr-iridium | - | C++ | https://github.com/muccc/gr-iridium |
| PacketLib | 9 | C++ | https://github.com/ASTRO-BO/PacketLib |

### 2.2 CCSDS Protocol Implementations
| Project | Language | URL | Notes |
|---------|----------|-----|-------|
| dariol83/ccsds | Java | https://github.com/dariol83/ccsds | SLE, TM/TC, AOS, Space Packets, COP-1, CFDP |
| spacepackets-py | Python | https://github.com/us-irs/spacepackets-py | CCSDS + ECSS packets |
| ccsds-spacepacket | Rust | https://github.com/KubOS-Preservation-Group/ccsds-spacepacket | Space Packet Primary Header |
| NASA CryptoLib | C | https://github.com/nasa/CryptoLib | CCSDS SDLS-EP security |
| NASA CF (CFDP) | C | https://github.com/nasa/CF | cFS CFDP application |
| AcubeSAT CCSDS | C++ | https://github.com/AcubeSAT/ccsds-space-data-link-protocols | TM/TC for nanosatellite |
| CCSDSLibrary | C++ | https://github.com/yuasatakayuki/CCSDSLibrary | Packet format classes |

### 2.3 Link Budget Calculators
| Project | Language | URL | Notes |
|---------|----------|-----|-------|
| pylink | Python | https://github.com/harrison-caudill/pylink | DAG solver, PDF export, regulatory compliance |
| SatLink | Python | https://github.com/cfragoas/SatLink | GUI + Streamlit web app |
| Link-Budget-Toolbox | Python | https://github.com/LMaiorano/Link-Budget-Toolbox | Modular, GUI, config files |
| link-budget (CLI) | Python | https://github.com/igorauad/link-budget | CLI tool, PyPI package |
| FSO Link Budget | MATLAB | https://github.com/89g/Link-Budget-Free-Space-Optics-Communications | Optical uplink/downlink |

### 2.4 Ground Station & Tracking Software
| Project | Stars | URL | Notes |
|---------|-------|-----|-------|
| Gpredict | - | https://github.com/csete/gpredict | Tracking, Doppler, rotator control via Hamlib |
| SGP.NET | 45 | https://github.com/parzivail/SGP.NET | C# SGP4 library |
| ground-station-core | 43 | https://github.com/skypodolsky/ground-station-core | SDR-based all-in-one |
| KeepTrack | - | https://keeptrack.space | WebGL satellite visualizer |
| Orbital Object Toolkit | - | https://github.com/thkruz/ootk | TypeScript SGP4 + tools |
| rotor-control-service | 2 | https://github.com/gavincmartin/rotor-control-service | RESTful rotator control |
| starlink-viz | 8 | https://github.com/juliensimon/starlink-viz | 3D Starlink tracker, ISL routing |

### 2.5 DTN / Delay-Tolerant Networking
| Project | URL | Notes |
|---------|-----|-------|
| ION-DTN (NASA JPL) | https://github.com/nasa-jpl/ION-DTN | Official NASA implementation, flight-tested |
| dtn7 | https://github.com/dtn7 | Go implementation, Bundle Protocol v7 |
| uD3TN | https://gitlab.com/dtn7/ud3tn | Lean, space-tested, STM32 + POSIX |
| awesome-dtn | https://github.com/dtn7/awesome-dtn | Curated list of DTN resources |

### 2.6 Constellation Simulators
| Project | URL | Notes |
|---------|-----|-------|
| StarPerf Simulator | https://github.com/SpaceNetLab/StarPerf_Simulator | Mega-constellation performance |
| OpenSN | https://opensn-library.github.io/ | LEO network emulator |
| starsim | https://github.com/sidharthrajaram/starsim | Starlink simulation |
| leosatellites (Atlas) | https://github.com/Avian688/leosatellites | OMNeT++/INET based |
| SNK | https://github.com/xdr940/snk | Space Networking Kit |
| SpaceNet Testbed | https://github.com/SpaceNetTestbed-public | Resource-efficient LEO sim (2026) |
| Satellite-Open-Source | https://github.com/jwwthu/Satellite-Open-Source | Comprehensive collection |

### 2.7 Channel Models & Propagation
| Project | URL | Notes |
|---------|-----|-------|
| ns-3 NTN Channel | https://gitlab.com/mattiasandri/ns-3-ntn | Non-terrestrial network channel model |
| gr-leo | (Libre Space) | GNU Radio space channel simulator |
| ITU-Rpy | https://github.com/inigodelportillo/ITU-Rpy/ | ITU-R propagation models in Python |

### 2.8 AI/ML for Radio & Satellite
| Project | URL | Notes |
|---------|-----|-------|
| rfml | https://github.com/brysef/rfml | RF Machine Learning with PyTorch |
| ChangShuoRadioRecognition | https://github.com/Singingkettle/ChangShuoRadioRecognition | AMC framework |
| AMR-Benchmark | https://github.com/Richardzhangxx/AMR-Benchmark | Modulation recognition baselines |
| telemanom (NASA) | https://github.com/khundman/telemanom | LSTM anomaly detection (SMAP, MSL data) |
| Satellite-Telemetry-Anomaly | https://github.com/sapols/Satellite-Telemetry-Anomaly-Detection | LASP spacecraft telemetry |
| SOPP | https://pypi.org/project/sopp/ | Satellite Orbit Prediction Processor (RFI mitigation) |
| SatIQ | https://github.com/ssloxford/SatIQ | Satellite transmitter fingerprinting |
| Self-Learning Sat Pass Selection | https://github.com/garrettkinman/Self-Learning-Satellite-Pass-Selection | ML-based scheduling |
| MA-DRL Routing Simulator | https://github.com/SatCom-TELMA/MA-DRL_Routing_Simulator | Multi-agent RL routing |

### 2.9 DSN-Specific Projects
| Project | Stars | URL |
|---------|-------|-----|
| ls-horizons | 37 | https://github.com/litescript/ls-horizons |
| DeepSpaceNetworkClock | 29 | https://github.com/G4lile0/DeepSpaceNetworkClock |
| api.spaceprob.es | - | https://github.com/spacehackers/api.spaceprob.es |
| dsnview | 11 | https://github.com/mepholic/dsnview |
| dsn-chronicle | 5 | https://github.com/GDKeller/dsn-chronicle |
| go-dsn-now | 3 | https://github.com/RustyDaemon/go-dsn-now |

### 2.10 Satellite Security
| Project | URL | Notes |
|---------|-----|-------|
| satellite-spoofing-a-z | https://github.com/ssloxford/satellite-spoofing-a-z | Downlink overshadowing attacks |
| SatIQ-noise | https://github.com/ssloxford/SatIQ-noise | Fingerprinting resilience vs jamming |
| firefly | https://github.com/ssloxford/firefly | Spoofing Earth observation data |
| gsextract | https://github.com/ssloxford/gsextract | Extract internet traffic from satellite radio |
| NASA CryptoLib | https://github.com/nasa/CryptoLib | CCSDS security protocol |

### 2.11 Mission Design & Astrodynamics
| Project | URL | Notes |
|---------|-----|-------|
| Orekit | https://www.orekit.org | Java, highly accurate, widely used |
| GMAT (NASA) | https://sourceforge.net/projects/gmat/ | General Mission Analysis Tool |
| Nyx | https://github.com/nyx-space/nyx | Rust/Python, used on lunar missions |
| Open Space Toolkit | https://github.com/open-space-collective/open-space-toolkit | Modular C++ collection |
| poliastro | (Python) | Orbital mechanics library |

### 2.12 Curated Lists
| List | URL |
|------|-----|
| awesome-space | https://github.com/orbitalindex/awesome-space |
| awesome-dtn | https://github.com/dtn7/awesome-dtn |
| awesome-satellite-network | https://github.com/liuwei-network/awesome-satellite-network |
| awesome-open-source-space-data-apis | https://github.com/awesomelistsio/awesome-open-source-space-data-apis |
| Satellite-Open-Source | https://github.com/jwwthu/Satellite-Open-Source |

---

## 3. REAL PROBLEMS TO SOLVE (TOOL IDEAS)

### 3.1 Communication Link Budget Analyzer (HIGH PRIORITY)
- **Problem:** Engineers need to calculate signal margins for satellite missions accounting for path loss, atmospheric attenuation, rain fade, antenna gains, noise temperature
- **Data sources:** ITU-Rpy propagation models, pylink formulas
- **What we build:** Interactive web-based link budget calculator with visual breakdown, supporting LEO/MEO/GEO orbits, multiple frequency bands (S/X/Ka/Ku/V), rain attenuation (ITU-R P.618), atmospheric absorption
- **Differentiator:** No good web-based tool exists; most are MATLAB or desktop-only

### 3.2 Deep Space Network Live Monitor (HIGH PRIORITY)
- **Problem:** DSN data exists but visualization is limited to NASA's own tool
- **Data source:** `https://eyes.nasa.gov/dsn/data/dsn.xml`
- **What we build:** Real-time DSN dashboard showing which spacecraft each dish is talking to, signal bands, data rates, with historical tracking and mission profiles
- **Differentiator:** Add spacecraft mission context, communication history analytics

### 3.3 Communication Window Planner
- **Problem:** Satellite operators need to know when a ground station can communicate with their spacecraft, accounting for elevation masks, Sun exclusion zones, interference
- **Data sources:** N2YO API, CelesTrak TLE, SGP4 propagation
- **What we build:** Multi-ground-station pass planner with Gantt chart visualization, contact duration, max elevation, Doppler prediction

### 3.4 Ground Station Scheduling Optimizer
- **Problem:** Multiple satellites compete for limited ground station time; optimal scheduling is NP-hard
- **Data sources:** TLE data, ground station locations
- **What we build:** AI-powered scheduler using constraint optimization or reinforcement learning, visualizing conflicts and utilization
- **Reference:** Self-Learning Satellite Pass Selection (https://github.com/garrettkinman/Self-Learning-Satellite-Pass-Selection)

### 3.5 Space Weather Communications Impact Dashboard
- **Problem:** Solar storms disrupt satellite communications, GPS, HF radio; operators need actionable impact assessment
- **Data sources:** NASA DONKI, NOAA DSCOVR, TEC maps, GOES X-ray flux
- **What we build:** Unified dashboard showing current space weather conditions and their impact on different communication bands and satellite orbits
- **Differentiator:** Translate raw space weather data into comms-specific impact (e.g., "Ka-band scintillation risk: HIGH")

### 3.6 RF Spectrum Allocation Visualizer
- **Problem:** Understanding which frequencies are allocated to which services (satellite, terrestrial, amateur) is complex
- **Data sources:** ITU frequency tables, national allocations (FCC, etc.)
- **What we build:** Interactive spectrum chart showing allocations by service, region, and band with filter/search capabilities
- **Differentiator:** No good free interactive tool exists

### 3.7 Satellite Telemetry Decoder & Anomaly Detector
- **Problem:** Satellite operators need to decode telemetry and detect anomalies in real-time
- **Data sources:** SatNOGS observations, gr-satellites decoded data
- **AI component:** LSTM/Transformer-based anomaly detection (telemanom approach)
- **What we build:** Web-based telemetry viewer with AI-powered anomaly alerts

### 3.8 Doppler Shift Calculator
- **Problem:** Spacecraft Doppler shifts affect communication frequencies and must be compensated
- **What we build:** Interactive tool showing Doppler curves for any satellite pass, with compensation frequencies for uplink/downlink
- **Calculation:** Based on relative velocity from SGP4-propagated orbits

### 3.9 Antenna Sizing & Selection Tool
- **Problem:** Mission designers need to select appropriate antenna size based on link budget requirements
- **What we build:** Given mission parameters (orbit altitude, data rate, frequency band, BER requirement), recommend antenna diameter and type
- **Calculations:** Gain = (pi*D/lambda)^2 * efficiency, link budget closure

### 3.10 Inter-Satellite Link Network Visualizer
- **Problem:** Mega-constellations (Starlink, OneWeb) use ISLs but topology is poorly understood
- **Data sources:** TLE data, constellation design parameters
- **What we build:** 3D visualization of ISL topology, routing paths, latency analysis between ground points
- **Reference:** StarPerf Simulator, starlink-viz

### 3.11 CubeSat Communication Design Tool
- **Problem:** CubeSat teams need to design comms subsystems within tight power/mass/volume constraints
- **What we build:** Guided wizard: input orbit, data volume, power budget -> output recommended radio, frequency, antenna, link budget
- **Reference:** OreSat project, AMSAT CubeSat Simulator

### 3.12 Delay-Tolerant Network Simulator
- **Problem:** Deep space missions face minutes-to-hours of communication delay; DTN protocols needed
- **What we build:** Interactive DTN simulator showing bundle routing, store-and-forward behavior, convergence layer options
- **Reference:** NASA ION-DTN

### 3.13 Satellite Signal Classifier (AI)
- **Problem:** Identifying unknown satellite signals from spectral data
- **What we build:** Upload I/Q data or spectrogram -> AI identifies modulation type, protocol, possible source satellite
- **Models:** CLDNN, TanhNet (from ChangShuoRadioRecognition)
- **Training data:** RadioML dataset, SatNOGS observations

### 3.14 Optical/Laser Communication Link Planner
- **Problem:** Laser comms (LCRD, EDRS) need atmospheric channel modeling, pointing budget analysis
- **What we build:** Optical link budget tool accounting for atmospheric turbulence, cloud probability, pointing losses, detector sensitivity
- **Context:** Google achieved 800 Gbps satellite-to-satellite optical links; this is the future

---

## 4. AI APPLICATIONS IN SPACE COMMUNICATIONS

### 4.1 Cognitive Radio for Spectrum Sharing
- **Problem:** Satellite and terrestrial systems increasingly share spectrum; need dynamic access
- **Tools:** ASCENT toolset for spectrum coexistence policy analysis
- **Research:** Multi-domain fusion deep learning for AMC in spatial cognitive radio (Nature Scientific Reports, 2023)

### 4.2 AI-Based Signal Classification
- **Tools:** rfml (PyTorch), ChangShuoRadioRecognition, AMR-Benchmark
- **Datasets:** RadioML 2016/2018, DeepSig datasets
- **Breakthrough:** GIGNet (2025) — Graph-in-Graph Neural Network for modulation recognition

### 4.3 Anomaly Detection in Telemetry
- **NASA tool:** telemanom (LSTM-based, real SMAP/MSL data)
- **Method:** Train on normal telemetry, detect deviations using nonparametric dynamic thresholding
- **Data:** Real NASA spacecraft data available

### 4.4 Predictive Link Quality Estimation
- **Problem:** Predict link margin degradation before it happens using weather, ionospheric, and orbital data
- **Approach:** Time-series forecasting on historical link metrics + weather data fusion

### 4.5 Automated Ground Station Scheduling
- **Research:** Self-Learning Satellite Pass Selection (RL-based)
- **Tools:** Multi-agent DRL routing simulators
- **Approach:** Reinforcement learning for multi-objective optimization (coverage, data volume, energy)

### 4.6 AI for Interference Mitigation
- **Tools:** SOPP (Satellite Orbit Prediction Processor) for radio astronomy RFI
- **Research:** SatIQ for transmitter fingerprinting to detect spoofing
- **Approach:** ML-based interference detection and source identification

### 4.7 On-Board AI for Spacecraft
- **Breakthrough:** SaaSyML on ESA OPS-SAT (ML deployed on actual spacecraft, 2023)
- **Trend:** Edge AI on satellites for autonomous decision-making, data triage before downlink
- **Google:** Project Suncatcher — TPU-equipped satellites by 2027

### 4.8 Natural Language Interfaces for Mission Planning
- **Opportunity:** No one has built an LLM-powered mission planning assistant
- **What we build:** "Plan a communication window for my CubeSat in 500km SSO using ground stations in X, Y, Z" -> automated link budget + schedule

---

## 5. ACADEMIC & RESEARCH ANGLES

### 5.1 Hot Research Topics (2025-2026)
1. **Non-Terrestrial Networks (NTN) in 5G/6G** — 3GPP standardization, satellite-terrestrial integration
2. **LEO Mega-Constellation Networking** — Routing, handover, latency optimization
3. **On-Board AI/Edge Computing** — Processing data in orbit, federated learning
4. **Optical/Laser Inter-Satellite Links** — 800 Gbps demonstrated (Google)
5. **Quantum Key Distribution via Satellite** — Jinan-1 microsatellite (2025), ESA Eagle-1
6. **Semantic Communications** — IRST: Importance-aware Robust Semantic Transmission (2026)
7. **Delay-Tolerant Networking** — Bundle Protocol v7, DTN for lunar/Mars networks
8. **Satellite Security** — Spoofing detection, fingerprinting, CCSDS encryption
9. **Software-Defined Satellite Networks** — Programmable payloads, virtual network functions
10. **Metaverse via Satellite** — RSMA-based satellite-terrestrial integrated networks

### 5.2 Key Research Groups
- **SpaceNetLab** — StarPerf, SpaceRTC, constellation simulators
- **SSL Oxford** — Satellite security (SatIQ, spoofing, fingerprinting)
- **NASA JPL** — ION-DTN, LCRD, DSN
- **Libre Space Foundation** — SatNOGS, gr-leo, open source space tools
- **Stanford ESRG** — LEO HitchHiking (democratizing satellite measurement)

### 5.3 Quantum Communication in Space
- **Micius/QUESS (China, 2016):** First satellite QKD, Beijing-Shanghai network
- **Jinan-1 (China, 2025):** Microsatellite QKD with multiple ground stations, 12,900km secure link
- **Eagle-1 (ESA, late 2025-2026):** European QKD satellite
- **QEYSSat (Canada, 2025-2026):** 100kg microsatellite for QKD
- **Research:** "Quantum Communication in Self-Organizing Satellite Networks" (IEEE, 2025)

### 5.4 Key Conferences
- AI4Space @ CVPR 2026
- IEEE DySPAN (Dynamic Spectrum Access)
- ACM SatCom Workshop (MobiCom)
- ACM LEONet Workshop
- IEEE Aerospace Conference
- SmallSat Conference (Utah State)

---

## 6. PRIORITY BUILDABLE TOOLS FOR QUARKORBIT

### Tier 1 — High Impact, Data Available Now
1. **DSN Live Dashboard** — NASA XML feed is free and real-time
2. **Link Budget Calculator** — All formulas known, no good web tool exists
3. **Space Weather Comms Impact** — DONKI + DSCOVR APIs free
4. **Communication Window Planner** — N2YO API + SGP4

### Tier 2 — Medium Effort, High Value
5. **RF Spectrum Visualizer** — ITU data, educational and practical
6. **Satellite Signal Classifier** — AI-based, using existing ML models
7. **Doppler Shift Calculator** — Pure math + orbital mechanics
8. **CubeSat Comms Designer** — Guided wizard, link budget integration

### Tier 3 — Advanced, Research-Level
9. **Ground Station Scheduler (AI)** — RL-based optimization
10. **Telemetry Anomaly Detector** — LSTM/Transformer models
11. **ISL Network Visualizer** — 3D constellation routing
12. **Optical Link Planner** — Atmospheric channel modeling
13. **DTN Simulator** — Bundle protocol visualization
14. **AI Mission Planning Assistant** — LLM-powered NLP interface

---

## 7. COMPLETE API REFERENCE

| API/Source | URL | Auth | Rate Limit | Format |
|-----------|-----|------|-----------|--------|
| NASA DSN Live | `eyes.nasa.gov/dsn/data/dsn.xml` | None | None | XML |
| SatNOGS DB | `db.satnogs.org/api/` | None | None | JSON |
| N2YO | `n2yo.com/api/` | API Key | 1000/hr | JSON |
| NASA DONKI | `api.nasa.gov/DONKI/` | API Key | 1000/hr | JSON |
| NOAA DSCOVR | `services.swpc.noaa.gov/` | None | None | JSON |
| CelesTrak | `celestrak.org/` | None | None | TLE/JSON |
| Space-Track | `space-track.org/` | Account | Rate limited | JSON |
| NASA CDDIS | `cddis.nasa.gov/` | Account | None | IONEX |
| AMSAT DB | `amsat.org/amateur-satellite-index/` | None | None | HTML/CSV |
| obdh.space | `obdh.space/` | None | None | JSON |
