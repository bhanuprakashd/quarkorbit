"""
Quantum Key Distribution Simulator — Simulate BB84 protocol over
satellite-to-ground links. Pure simulation, no external APIs needed.

Models: photon loss, basis matching, eavesdropper detection, final secure key rate.
"""

import math
import random

# ── Constants ─────────────────────────────────────────────────────────

C = 299792458  # speed of light (m/s)
H_PLANCK = 6.626e-34  # Planck constant (J·s)

# ── Presets ───────────────────────────────────────────────────────────

PRESETS = [
    {
        "id": "leo_qkd",
        "name": "LEO QKD (Micius-like)",
        "description": "Satellite QKD from ~500 km LEO, similar to China's Micius experiment",
        "distance_km": 500,
        "photon_rate": 1e9,
        "detector_efficiency": 0.1,
        "atmospheric_loss_db": 3.0,
        "eavesdrop_fraction": 0.0,
        "dark_count_rate": 100,
        "pointing_loss_db": 3.0,
    },
    {
        "id": "leo_qkd_eve",
        "name": "LEO QKD with Eavesdropper",
        "description": "Same as LEO QKD but with 5% eavesdropping intercept",
        "distance_km": 500,
        "photon_rate": 1e9,
        "detector_efficiency": 0.1,
        "atmospheric_loss_db": 3.0,
        "eavesdrop_fraction": 0.05,
        "dark_count_rate": 100,
        "pointing_loss_db": 3.0,
    },
    {
        "id": "geo_qkd",
        "name": "GEO QKD",
        "description": "QKD from geostationary orbit — extreme distance challenge",
        "distance_km": 36000,
        "photon_rate": 1e10,
        "detector_efficiency": 0.2,
        "atmospheric_loss_db": 3.0,
        "eavesdrop_fraction": 0.0,
        "dark_count_rate": 50,
        "pointing_loss_db": 2.0,
    },
    {
        "id": "ground_relay",
        "name": "Ground-to-Ground via Satellite",
        "description": "Two ground stations connected via trusted satellite relay",
        "distance_km": 1200,
        "photon_rate": 1e9,
        "detector_efficiency": 0.15,
        "atmospheric_loss_db": 6.0,
        "eavesdrop_fraction": 0.0,
        "dark_count_rate": 200,
        "pointing_loss_db": 4.0,
    },
    {
        "id": "intercity_fiber",
        "name": "Intercity Fiber QKD (Reference)",
        "description": "100 km fiber QKD for comparison with satellite links",
        "distance_km": 100,
        "photon_rate": 1e8,
        "detector_efficiency": 0.1,
        "atmospheric_loss_db": 0.0,
        "eavesdrop_fraction": 0.0,
        "dark_count_rate": 100,
        "pointing_loss_db": 0.0,
        "fiber_mode": True,
    },
]


# ── Core simulation ───────────────────────────────────────────────────

def simulate_qkd(
    distance_km: float,
    photon_rate: float = 1e9,
    detector_efficiency: float = 0.1,
    atmospheric_loss_db: float = 3.0,
    eavesdrop_fraction: float = 0.0,
    dark_count_rate: float = 100,
    pointing_loss_db: float = 3.0,
    fiber_mode: bool = False,
    num_bits: int = 10000,
) -> dict:
    """
    Simulate BB84 quantum key distribution protocol.

    Args:
        distance_km: Distance between sender (satellite) and receiver (ground)
        photon_rate: Photon emission rate (photons/second)
        detector_efficiency: Single-photon detector efficiency (0-1)
        atmospheric_loss_db: Atmospheric channel loss in dB
        eavesdrop_fraction: Fraction of photons intercepted by Eve (0-1)
        dark_count_rate: Detector dark count rate (counts/second)
        pointing_loss_db: Pointing/tracking loss in dB
        fiber_mode: If True, use fiber loss model instead of free-space
        num_bits: Number of bits to simulate for protocol demo
    """
    if distance_km <= 0:
        return {"error": "Distance must be positive"}
    if not 0 <= eavesdrop_fraction <= 1:
        return {"error": "Eavesdrop fraction must be between 0 and 1"}
    if not 0 < detector_efficiency <= 1:
        return {"error": "Detector efficiency must be between 0 and 1"}

    # ── Channel Loss Calculation ──
    if fiber_mode:
        # Fiber: ~0.2 dB/km at 1550nm
        fiber_loss_db = 0.2 * distance_km
        total_channel_loss_db = fiber_loss_db
        channel_type = "fiber"
    else:
        # Free-space: geometric loss + atmospheric
        # Geometric loss for diffraction-limited beam
        wavelength = 850e-9  # 850 nm typical QKD wavelength
        tx_aperture = 0.3  # 30 cm transmitter aperture
        rx_aperture = 1.0  # 1 m receiver aperture
        beam_divergence = 1.22 * wavelength / tx_aperture  # radians
        spot_diameter = 2 * beam_divergence * distance_km * 1000  # meters
        geometric_efficiency = min(1.0, (rx_aperture / spot_diameter) ** 2)
        geometric_loss_db = -10 * math.log10(max(geometric_efficiency, 1e-20))
        total_channel_loss_db = geometric_loss_db + atmospheric_loss_db + pointing_loss_db
        channel_type = "free-space"

    channel_transmission = 10 ** (-total_channel_loss_db / 10)

    # ── Detection probability ──
    p_detect = channel_transmission * detector_efficiency
    # Dark count probability per detection window
    detection_window = 1e-9  # 1 ns detection window
    p_dark = dark_count_rate * detection_window

    # ── BB84 Protocol Simulation ──
    random.seed(42)  # deterministic for reproducibility

    # Step 1: Alice prepares random bits and bases
    alice_bits = [random.randint(0, 1) for _ in range(num_bits)]
    alice_bases = [random.randint(0, 1) for _ in range(num_bits)]  # 0=rectilinear, 1=diagonal

    # Step 2: Eve intercepts (if present)
    eve_bits = []
    eve_bases = []
    eve_introduced_errors = 0
    if eavesdrop_fraction > 0:
        for i in range(num_bits):
            if random.random() < eavesdrop_fraction:
                eve_base = random.randint(0, 1)
                eve_bases.append(eve_base)
                if eve_base == alice_bases[i]:
                    eve_bits.append(alice_bits[i])  # correct measurement
                else:
                    eve_bits.append(random.randint(0, 1))  # random result
                    eve_introduced_errors += 1
            else:
                eve_bases.append(-1)
                eve_bits.append(-1)

    # Step 3: Bob measures with random bases
    bob_bases = [random.randint(0, 1) for _ in range(num_bits)]
    bob_bits = []
    detected = []

    for i in range(num_bits):
        # Photon arrives?
        if random.random() < p_detect or random.random() < p_dark:
            detected.append(True)
            if bob_bases[i] == alice_bases[i]:
                # Correct basis — should get Alice's bit (unless Eve disturbed)
                if eavesdrop_fraction > 0 and eve_bases[i] != -1 and eve_bases[i] != alice_bases[i]:
                    # Eve measured in wrong basis, re-sent random state
                    bob_bits.append(random.randint(0, 1))
                else:
                    bob_bits.append(alice_bits[i])
            else:
                # Wrong basis — random result
                bob_bits.append(random.randint(0, 1))
        else:
            detected.append(False)
            bob_bits.append(-1)

    # Step 4: Sifting — keep only matching bases where Bob detected
    sifted_alice = []
    sifted_bob = []
    for i in range(num_bits):
        if detected[i] and bob_bases[i] == alice_bases[i]:
            sifted_alice.append(alice_bits[i])
            sifted_bob.append(bob_bits[i])

    sifted_key_length = len(sifted_alice)

    # Step 5: Error estimation (sample ~10% of sifted key)
    sample_size = max(1, sifted_key_length // 10)
    errors_in_sample = sum(
        1 for i in range(min(sample_size, sifted_key_length))
        if sifted_alice[i] != sifted_bob[i]
    )
    qber = errors_in_sample / max(sample_size, 1)

    # Step 6: Privacy amplification
    # Secure key rate = sifted_rate * (1 - 2*h(QBER)) where h is binary entropy
    def binary_entropy(p):
        if p <= 0 or p >= 1:
            return 0
        return -p * math.log2(p) - (1 - p) * math.log2(1 - p)

    if qber < 0.11:  # BB84 security threshold is ~11%
        secure_fraction = max(0, 1 - 2 * binary_entropy(qber))
        secure = True
        security_status = "SECURE"
    else:
        secure_fraction = 0
        secure = False
        security_status = "COMPROMISED - QBER exceeds BB84 threshold (11%)"

    remaining_key_length = sifted_key_length - sample_size
    final_key_length = int(remaining_key_length * secure_fraction)

    # ── Rate calculations ──
    raw_detection_rate = photon_rate * p_detect
    sifted_rate = raw_detection_rate * 0.5  # ~50% basis matching
    secure_key_rate = sifted_rate * secure_fraction

    # Signal travel time
    travel_time_ms = (distance_km * 1000 / C) * 1000

    # ── Protocol steps for visualization ──
    protocol_steps = [
        {
            "step": 1,
            "name": "Quantum Transmission",
            "description": f"Alice sends {num_bits:,} photons in random bases (rectilinear +/x or diagonal +/x) at {_fmt_rate(photon_rate)} photons/sec",
            "detail": f"Channel loss: {total_channel_loss_db:.1f} dB, Detection probability: {p_detect:.2e}",
        },
        {
            "step": 2,
            "name": "Quantum Measurement",
            "description": f"Bob detects {sum(detected):,} of {num_bits:,} photons ({sum(detected)/num_bits*100:.1f}%)",
            "detail": f"Detector efficiency: {detector_efficiency*100:.0f}%, Dark counts: {dark_count_rate} Hz",
        },
        {
            "step": 3,
            "name": "Basis Reconciliation (Sifting)",
            "description": f"Alice and Bob compare bases publicly. Keep {sifted_key_length:,} matching bits ({sifted_key_length/max(sum(detected),1)*100:.0f}%)",
            "detail": "Discard bits where Bob used different measurement basis",
        },
        {
            "step": 4,
            "name": "Error Estimation",
            "description": f"Sample {sample_size} bits: found {errors_in_sample} errors. QBER = {qber*100:.2f}%",
            "detail": f"BB84 security threshold: 11%. {'PASS' if qber < 0.11 else 'FAIL'}" +
                      (f" (Eve detected!)" if qber > 0.05 and eavesdrop_fraction > 0 else ""),
        },
        {
            "step": 5,
            "name": "Privacy Amplification",
            "description": f"Apply hash function to extract {final_key_length:,} secure key bits",
            "detail": f"Secure fraction: {secure_fraction*100:.1f}% of sifted key",
        },
    ]

    if eavesdrop_fraction > 0:
        protocol_steps.insert(1, {
            "step": "E",
            "name": "Eavesdropper (Eve)",
            "description": f"Eve intercepts {eavesdrop_fraction*100:.0f}% of photons, measures in random basis",
            "detail": f"Eve introduces ~{eavesdrop_fraction*25:.1f}% additional errors due to quantum no-cloning theorem",
        })

    return {
        "secure": secure,
        "security_status": security_status,

        # Key rates
        "raw_detection_rate_hz": round(raw_detection_rate, 1),
        "raw_detection_rate_display": _fmt_rate(raw_detection_rate),
        "sifted_key_rate_hz": round(sifted_rate, 1),
        "sifted_key_rate_display": _fmt_rate(sifted_rate),
        "secure_key_rate_hz": round(secure_key_rate, 1),
        "secure_key_rate_display": _fmt_rate(secure_key_rate),
        "secure_key_rate_bps": round(secure_key_rate, 1),

        # Error metrics
        "qber": round(qber, 4),
        "qber_pct": round(qber * 100, 2),
        "qber_threshold_pct": 11.0,

        # Channel
        "channel_type": channel_type,
        "total_channel_loss_db": round(total_channel_loss_db, 2),
        "channel_transmission": float(f"{channel_transmission:.2e}"),
        "signal_travel_time_ms": round(travel_time_ms, 2),

        # Simulation results
        "simulation": {
            "num_bits_sent": num_bits,
            "num_detected": sum(detected),
            "sifted_key_length": sifted_key_length,
            "errors_found": errors_in_sample,
            "sample_size": sample_size,
            "final_key_length": final_key_length,
            "secure_fraction": round(secure_fraction, 4),
        },

        # Protocol visualization
        "protocol_steps": protocol_steps,

        # Inputs echo
        "inputs": {
            "distance_km": distance_km,
            "photon_rate": photon_rate,
            "detector_efficiency": detector_efficiency,
            "atmospheric_loss_db": atmospheric_loss_db,
            "eavesdrop_fraction": eavesdrop_fraction,
            "dark_count_rate": dark_count_rate,
            "pointing_loss_db": pointing_loss_db,
        },

        # Presets for UI
        "presets": PRESETS,
    }


def _fmt_rate(rate: float) -> str:
    """Format a rate value with appropriate SI prefix."""
    if rate >= 1e9:
        return f"{rate/1e9:.2f} GHz"
    if rate >= 1e6:
        return f"{rate/1e6:.2f} MHz"
    if rate >= 1e3:
        return f"{rate/1e3:.2f} kHz"
    return f"{rate:.1f} Hz"
