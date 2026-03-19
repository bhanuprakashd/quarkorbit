import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY ?? '';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL ?? 'google/gemini-2.5-flash-lite-preview-09-2025';

function classifyType(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('asteroid') || lower.includes('neo') || lower.includes('impact') || lower.includes('hazard')) return 'asteroid';
  if (lower.includes('satellite') || lower.includes('iss') || lower.includes('space station') || lower.includes('orbit')) return 'satellite';
  if (lower.includes('solar') || lower.includes('flare') || lower.includes('cme') || lower.includes('radiation') || lower.includes('storm')) return 'space-weather';
  if (lower.includes('exoplanet') || lower.includes('habitable') || lower.includes('kepler') || lower.includes('trappist')) return 'exoplanet';
  if (lower.includes('mars') || lower.includes('martian') || lower.includes('insight') || lower.includes('rover')) return 'mars-weather';
  return 'general';
}

export async function POST(request: NextRequest) {
  try {
    const { message, history } = await request.json();
    if (!message) return NextResponse.json({ error: 'Message is required' }, { status: 400 });

    // Fetch live debris data for AI context
    let debrisContext = '';
    try {
      const debrisRes = await fetch(`${BACKEND_URL}/api/debris`);
      if (debrisRes.ok) {
        const { debris, summary } = await debrisRes.json();
        const top5 = (debris ?? []).slice(0, 5).map((d: any) =>
          `• ${d.name}: diameter ${Math.round(d.diameter_m)}m, velocity ${d.velocity_km_s.toFixed(1)} km/s, miss distance ${Math.round(d.miss_distance_km).toLocaleString()} km, risk score ${d.risk_score}, close approach ${d.close_approach_date}`
        ).join('\n');
        debrisContext = `\n\nLive Near-Earth Object data (NASA NeoWs, next 7 days):\nTotal tracked: ${summary?.total_objects}, High risk: ${summary?.high_risk}, Medium risk: ${summary?.medium_risk}, Low risk: ${summary?.low_risk}\nNext close approach: ${summary?.next_close_approach}\nTop objects:\n${top5}`;
      }
    } catch {
      // Continue without live data
    }

    const systemPrompt = `You are a NASA AI Assistant embedded in the QuarkOrbit space analytics dashboard. You have access to real-time space data and help users understand space phenomena, near-Earth objects, satellites, space weather, exoplanets, and Mars.

Be concise, accurate, and engaging. Use relevant emojis sparingly. Format key numbers in bold.${debrisContext}

For topics without live data (satellites, space weather, exoplanets, Mars weather), use your training knowledge and note when data is estimated.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...((history ?? []).slice(-6).map((m: any) => ({ role: m.role, content: m.content }))),
      { role: 'user', content: message },
    ];

    const aiRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://quarkorbit.in',
      },
      body: JSON.stringify({ model: OPENROUTER_MODEL, messages, max_tokens: 400 }),
    });

    if (!aiRes.ok) throw new Error(`OpenRouter returned ${aiRes.status}`);
    const aiData = await aiRes.json();
    const response = aiData.choices?.[0]?.message?.content ?? 'Sorry, I could not generate a response.';

    return NextResponse.json({ response, type: classifyType(message) });
  } catch (err) {
    return NextResponse.json({ error: `Failed to process message: ${err}` }, { status: 500 });
  }
}
