# Satellite Tracker — AI Summary Fix + Chat Interface Design

**Goal:** Move satellite AI summary generation to the Python backend and add a multi-turn chat interface in the satellite detail panel.

**Architecture:** Two new backend endpoints (`/api/satellites/ai-info` and `/api/satellites/chat`), two Next.js proxy routes, and chat UI added to the existing detail panel in `page.tsx`. No new dependencies.

**Tech Stack:** FastAPI (Python backend), OpenRouter (`google/gemini-2.5-flash-lite-preview-09-2025`), Next.js proxy routes, React state in `page.tsx`.

---

## 1. Backend (`quarkorbit-backend/main.py`)

### `POST /api/satellites/ai-info`

**Request:**
```json
{ "name": "ISS (ZARYA)", "norad_id": 25544 }
```

**Response:**
```json
{ "description": "The International Space Station is a..." }
```

System prompt: `"You are a satellite expert. Given a satellite name and NORAD ID, write 2-3 sentences describing what it is, who operates it, and one interesting fact. Be concise and factual."`

User message: `"Satellite: {name} (NORAD {norad_id})"`

Model: `google/gemini-2.5-flash-lite-preview-09-2025` via OpenRouter.

Error: return `{ "description": "" }` on any failure (frontend handles empty gracefully).

---

### `POST /api/satellites/chat`

**Request:**
```json
{
  "satellite": {
    "name": "ISS (ZARYA)",
    "norad_id": 25544,
    "altitude_km": 408.3,
    "lat": 51.6,
    "lon": -23.4,
    "next_passes": [
      { "riseUtc": 1710854400000, "setUtc": 1710854760000, "maxElDeg": 47.2, "durationMin": 6.0 }
    ]
  },
  "messages": [
    { "role": "user", "content": "When was this launched?" }
  ]
}
```

**Response:**
```json
{ "reply": "The ISS launched its first module..." }
```

System prompt is built from satellite context:
```
You are a satellite expert assistant. Answer questions about the following satellite.

Satellite: ISS (ZARYA) (NORAD 25544)
Current altitude: 408.3 km
Current position: lat 51.6°, lon -23.4°
Next passes (from observer location):
  - Rise 14:32 UTC, max elevation 47°, duration 6 min
  - ...

Answer concisely. Use the provided data when relevant.
```

`messages` is passed as-is to the OpenRouter chat completions API (full conversation history).

Model: `google/gemini-2.5-flash-lite-preview-09-2025` via OpenRouter.

Error: return `{ "reply": "Sorry, I couldn't answer that. Try again." }` on failure.

---

## 2. Next.js Proxy Routes (`quarkorbit/app/api/satellites/`)

### `app/api/satellites/ai-info/route.ts` (update existing)

Currently calls OpenRouter directly. Replace body with a proxy to the backend:
```ts
const res = await fetch(`${BACKEND_URL}/api/satellites/ai-info`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(await request.json()),
});
return NextResponse.json(await res.json());
```

### `app/api/satellites/chat/route.ts` (new file)

Proxy to backend `/api/satellites/chat`. Same pattern as `ai-info` above.

`BACKEND_URL` = `process.env.BACKEND_URL || 'https://quarkorbit-backend-production.up.railway.app'`

---

## 3. Frontend (`quarkorbit/app/tools/satellite-tracker/page.tsx`)

### State additions

```ts
const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
const [chatInput, setChatInput] = useState('');
const [chatLoading, setChatLoading] = useState(false);
```

Note: `page.tsx` uses `selected: { sat, geo, record } | null` as the selection state. `selected.sat` has `id` (int) and `name` (string). `selected.geo` has `altKm`, `lat`, `lon`. The `sendChatMessage` handler must reference these correctly.

### Reset on satellite change

In the `useEffect` (or handler) that fires when `selectedSat` changes:
```ts
setChatMessages([]);
setChatInput('');
```

### `sendChatMessage` handler

```ts
async function sendChatMessage() {
  if (!chatInput.trim() || !selectedSat || chatLoading) return;
  const userMsg = { role: 'user' as const, content: chatInput.trim() };
  const newMessages = [...chatMessages, userMsg];
  setChatMessages(newMessages);
  setChatInput('');
  setChatLoading(true);
  try {
    const res = await fetch('/api/satellites/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        satellite: {
          name: selected.sat.name,
          norad_id: selected.sat.id,
          altitude_km: selected.geo?.altKm ?? null,
          lat: selected.geo?.lat ?? null,
          lon: selected.geo?.lon ?? null,
          next_passes: passes,
        },
        messages: newMessages,
      }),
    });
    const data = await res.json();
    setChatMessages(m => [...m, { role: 'assistant', content: data.reply }]);
  } catch {
    setChatMessages(m => [...m, { role: 'assistant', content: 'Sorry, something went wrong.' }]);
  } finally {
    setChatLoading(false);
  }
}
```

### Chat UI in detail panel

Added below the pass predictions section:

```tsx
<div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
  <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, margin: '0 0 8px 0', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>
    Ask about this satellite
  </p>
  {/* Message history */}
  <div style={{ maxHeight: 200, overflowY: 'auto', marginBottom: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
    {chatMessages.map((m, i) => (
      <div key={i} style={{
        alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
        background: m.role === 'user' ? 'rgba(99,102,241,0.3)' : 'rgba(255,255,255,0.08)',
        borderRadius: 10,
        padding: '6px 10px',
        fontSize: 12,
        color: '#fff',
        maxWidth: '90%',
        lineHeight: 1.4,
      }}>
        {m.content}
      </div>
    ))}
    {chatLoading && (
      <div style={{ alignSelf: 'flex-start', color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>...</div>
    )}
  </div>
  {/* Input */}
  <div style={{ display: 'flex', gap: 6 }}>
    <input
      value={chatInput}
      onChange={e => setChatInput(e.target.value)}
      onKeyDown={e => e.key === 'Enter' && sendChatMessage()}
      placeholder="Ask anything..."
      style={{
        flex: 1,
        background: 'rgba(255,255,255,0.08)',
        border: '1px solid rgba(255,255,255,0.15)',
        borderRadius: 8,
        padding: '6px 10px',
        color: '#fff',
        fontSize: 12,
        outline: 'none',
      }}
    />
    <button
      onClick={sendChatMessage}
      disabled={chatLoading || !chatInput.trim()}
      style={{
        background: 'rgba(99,102,241,0.5)',
        border: 'none',
        borderRadius: 8,
        padding: '6px 12px',
        color: '#fff',
        fontSize: 12,
        cursor: 'pointer',
      }}
    >Send</button>
  </div>
</div>
```

---

## 4. File Map

| File | Action |
|------|--------|
| `quarkorbit-backend/main.py` | Add `POST /api/satellites/ai-info` and `POST /api/satellites/chat` endpoints |
| `quarkorbit/app/api/satellites/ai-info/route.ts` | Replace OpenRouter call with backend proxy |
| `quarkorbit/app/api/satellites/chat/route.ts` | New file — proxy to backend |
| `quarkorbit/app/tools/satellite-tracker/page.tsx` | Add chat state + UI in detail panel |

---

## 5. Error Handling

- Backend AI failure → return `{ "summary": "" }` or `{ "reply": "Sorry..." }` — never 500
- Frontend fetch error → show "Sorry, something went wrong." as assistant message
- Empty summary → frontend shows nothing (no broken placeholder)
- Satellite changed mid-request → stale response appended to wrong chat (acceptable given low latency)

---

## 6. Deployment Notes

- `OPENROUTER_API_KEY` must be set in the **Railway backend** environment (not just Vercel). The backend's two new endpoints call OpenRouter directly.
- `OPENROUTER_MODEL` env var is not used here — model is hardcoded to `google/gemini-2.5-flash-lite-preview-09-2025` for these endpoints.
- `main.py` CORS must allow `POST` methods: change `allow_methods=["GET"]` to `allow_methods=["GET", "POST"]`.

---

## 7. Out of Scope

- Streaming responses
- Persisting chat history across sessions
- Chat for the research page
- Satellite-specific tools (orbit propagation inside the LLM)
