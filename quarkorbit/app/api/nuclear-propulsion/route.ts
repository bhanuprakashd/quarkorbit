import { NextResponse, NextRequest } from 'next/server';

const BACKEND_URL =
  process.env.BACKEND_URL ??
  'https://quarkorbit-backend-production.up.railway.app';

const MATURITY_TO_STATUS: Record<string, string> = {
  operational: 'Operational',
  tested: 'In Development',
  experimental: 'In Development',
  theoretical: 'Theoretical',
};

const ADVANTAGES: Record<string, string[]> = {
  chemical: ['Mature technology', 'High thrust for launch/landing', 'Well-understood engineering'],
  nuclear_thermal: ['2-3x better Isp than chemical', 'Moderate thrust', 'Tested in NERVA program'],
  nuclear_electric: ['Very high Isp (fuel efficient)', 'Long operational life', 'Proven on deep space missions'],
  vasimr: ['Adjustable Isp/thrust ratio', 'High efficiency', 'No electrode erosion'],
  fusion: ['Enormous Isp with usable thrust', 'Abundant fuel (deuterium)', 'Could enable fast interplanetary travel'],
  antimatter: ['Highest theoretical Isp', 'Maximum energy density', 'Could reach nearby stars in decades'],
};

const DISADVANTAGES: Record<string, string[]> = {
  chemical: ['Low Isp limits deep space missions', 'Massive fuel requirements', 'Not viable for interstellar travel'],
  nuclear_thermal: ['Radioactive exhaust concerns', 'Political/regulatory barriers', 'Not yet flight-qualified for crewed missions'],
  nuclear_electric: ['Extremely low thrust', 'Very long trip times', 'Requires large power source'],
  vasimr: ['Not yet flown in space', 'Requires megawatt-class power', 'Low thrust limits acceleration'],
  fusion: ['Technology decades away', 'Engineering challenges immense', 'Plasma containment unsolved at scale'],
  antimatter: ['Antimatter production nearly impossible at scale', 'Storage is extremely challenging', 'Cost: ~$62.5 trillion per gram'],
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  try {
    const res = await fetch(
      `${BACKEND_URL}/api/nuclear-propulsion?${searchParams}`,
      { next: { revalidate: 0 } },
    );
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    const raw = await res.json();
    if (raw.error) return NextResponse.json(raw);

    // Reshape backend response to match frontend interface
    const dest = raw.destination ?? {};
    const distanceKm = (dest.distance_au ?? 0) * 1.496e8; // AU to km

    const systems = (raw.propulsion_comparison ?? []).map((c: any) => {
      const fuelMass = typeof c.fuel_mass_kg === 'number' ? c.fuel_mass_kg : parseFloat(c.fuel_mass_kg) || 0;
      const totalMass = typeof c.total_mass_kg === 'number' ? c.total_mass_kg : parseFloat(c.total_mass_kg) || 0;
      const massRatio = typeof c.mass_ratio === 'number' ? c.mass_ratio : parseFloat(c.mass_ratio) || 0;
      const tripYears = c.trip_time_years;
      const tripDays = tripYears != null ? tripYears * 365.25 : 0;
      return {
        name: c.name,
        type: c.thrust_class ?? c.propulsion_type ?? '',
        isp_s: c.specific_impulse_s ?? 0,
        exhaust_velocity_kms: c.exhaust_velocity_km_s ?? 0,
        thrust_n: c.thrust_n ?? 0,
        mass_ratio: massRatio,
        fuel_mass_kg: fuelMass,
        total_mass_kg: totalMass,
        trip_time_days: tripDays,
        trip_time_display: c.estimated_trip_time ?? 'N/A',
        status: MATURITY_TO_STATUS[c.maturity ?? ''] ?? c.maturity ?? 'Unknown',
        description: c.description ?? '',
        advantages: ADVANTAGES[c.propulsion_type] ?? [],
        disadvantages: DISADVANTAGES[c.propulsion_type] ?? [],
      };
    });

    const shaped = {
      destination: {
        name: dest.name ?? '',
        delta_v_kms: dest.delta_v_km_s ?? raw.delta_v_required_km_s ?? 0,
        distance_km: distanceKm,
      },
      payload_kg: raw.payload_kg,
      propulsion_systems: systems,
      comparison_chart: {
        labels: systems.map((s: any) => s.name),
        trip_times: systems.map((s: any) => s.trip_time_days),
        fuel_masses: systems.map((s: any) => s.fuel_mass_kg),
      },
    };
    return NextResponse.json(shaped);
  } catch (err) {
    return NextResponse.json({ error: `Failed: ${err}` }, { status: 502 });
  }
}
