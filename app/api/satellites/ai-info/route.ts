// quarkorbit/app/api/satellites/ai-info/route.ts
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { name, noradId } = await req.json() as {
      name: string;
      noradId: number;
    };

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) return NextResponse.json({ error: true });

    const model = process.env.OPENROUTER_MODEL ?? 'google/gemini-2.5-flash-lite-preview-09-2025';

    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://quarkorbit.in',
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: `In 2-3 sentences, describe what the satellite "${name}" (NORAD ID ${noradId}) does, who operates it, and one interesting fact. Be specific and concise. Do not start with "The satellite".`,
          },
        ],
        max_tokens: 150,
        temperature: 0.3,
      }),
    });

    if (!res.ok) return NextResponse.json({ error: true });

    const data = await res.json() as {
      choices?: { message?: { content?: string } }[];
    };
    const description = data.choices?.[0]?.message?.content ?? '';
    return NextResponse.json({ description });
  } catch {
    return NextResponse.json({ error: true });
  }
}
