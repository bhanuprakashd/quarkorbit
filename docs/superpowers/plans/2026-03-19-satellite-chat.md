# Satellite Chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move satellite AI summary generation to the Python backend, fix the broken ai-info endpoint, and add a multi-turn chat interface in the satellite detail panel.

**Architecture:** Four self-contained tasks — fix CORS + add backend endpoints, update the Next.js ai-info proxy, add a new chat proxy route, then wire the chat UI into `page.tsx`. Each task is independently testable.

**Tech Stack:** FastAPI (Python), OpenRouter (`google/gemini-2.5-flash-lite-preview-09-2025`), Next.js App Router proxy routes, React state (`useState`/`useCallback`).

---

## File Map

| File | Action |
|------|--------|
| `quarkorbit-backend/main.py` | Fix CORS `allow_methods`, add `POST /api/satellites/ai-info`, add `POST /api/satellites/chat` |
| `quarkorbit-backend/tests/test_satellite_endpoints.py` | New — tests for the two new endpoints |
| `quarkorbit/app/api/satellites/ai-info/route.ts` | Replace OpenRouter call with backend proxy |
| `quarkorbit/app/api/satellites/chat/route.ts` | New — proxy to backend `/api/satellites/chat` |
| `quarkorbit/app/tools/satellite-tracker/page.tsx` | Add chat state + UI in detail panel |

---

## Task 1: Backend endpoints + CORS fix

**Files:**
- Modify: `quarkorbit-backend/main.py`
- Create: `quarkorbit-backend/tests/test_satellite_endpoints.py`

Context: `main.py` uses FastAPI. CORS is configured at lines ~40-50 with `allow_methods=["GET"]` — this blocks all POST requests from the proxy. The OpenRouter pattern (plain `requests.post`) is already used in `tools/mission_planner.py` — follow the same pattern.

- [ ] **Step 1: Fix CORS to allow POST**

In `quarkorbit-backend/main.py`, find:
```python
allow_methods=["GET"],
```
Change to:
```python
allow_methods=["GET", "POST"],
```

- [ ] **Step 2: Add Pydantic request models**

In `main.py`, after the existing Pydantic models (search for `class MissionChatRequest` to find the area), add:

```python
class SatelliteAIInfoRequest(BaseModel):
    name: str
    norad_id: int

class PassEventData(BaseModel):
    riseUtc: int
    setUtc: int
    maxElDeg: float
    durationMin: float

class SatelliteContext(BaseModel):
    name: str
    norad_id: int
    altitude_km: Optional[float] = None
    lat: Optional[float] = None
    lon: Optional[float] = None
    next_passes: List[PassEventData] = []

class SatelliteChatRequest(BaseModel):
    satellite: SatelliteContext
    messages: List[dict]
```

Check the existing `from typing import ...` line in `main.py` (around line 12) and add `List` if not already present: `from typing import Optional, List`. Alternatively use lowercase `list[dict]` / `list[PassEventData]` if the file already uses Python 3.10+ style — match what's there.

- [ ] **Step 3: Add `POST /api/satellites/ai-info` endpoint**

After the CORS fix and models, add this endpoint (place it near other satellite endpoints — search for `/api/satellites/tle`):

```python
@app.post("/api/satellites/ai-info")
async def satellite_ai_info(request: SatelliteAIInfoRequest):
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return {"description": ""}
    try:
        resp = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://quarkorbit.in",
            },
            json={
                "model": "google/gemini-2.5-flash-lite-preview-09-2025",
                "messages": [
                    {
                        "role": "user",
                        "content": (
                            f'In 2-3 sentences, describe what the satellite "{request.name}" '
                            f"(NORAD ID {request.norad_id}) does, who operates it, and one "
                            f"interesting fact. Be specific and concise. Do not start with "
                            f'"The satellite".'
                        ),
                    }
                ],
                "max_tokens": 150,
                "temperature": 0.3,
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        description = data["choices"][0]["message"]["content"]
        return {"description": description}
    except Exception as exc:
        logger.error("satellite ai-info error: %s", exc)
        return {"description": ""}
```

- [ ] **Step 4: Add `POST /api/satellites/chat` endpoint**

Immediately after the ai-info endpoint, add:

```python
@app.post("/api/satellites/chat")
async def satellite_chat(request: SatelliteChatRequest):
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        return {"reply": "AI service not configured."}

    # Build satellite context for system prompt
    passes_text = ""
    if request.satellite.next_passes:
        lines = []
        for p in request.satellite.next_passes:
            rise = __import__("datetime").datetime.utcfromtimestamp(p.riseUtc / 1000).strftime("%H:%M UTC")
            lines.append(f"  - Rise {rise}, max elevation {p.maxElDeg:.0f}°, duration {p.durationMin:.0f} min")
        passes_text = "\nNext passes (from observer location):\n" + "\n".join(lines)

    position_text = ""
    if request.satellite.lat is not None and request.satellite.lon is not None:
        position_text = f"\nCurrent position: lat {request.satellite.lat:.1f}°, lon {request.satellite.lon:.1f}°"

    altitude_text = ""
    if request.satellite.altitude_km is not None:
        altitude_text = f"\nCurrent altitude: {request.satellite.altitude_km:.1f} km"

    system_prompt = (
        f"You are a satellite expert assistant. Answer questions about the following satellite.\n\n"
        f"Satellite: {request.satellite.name} (NORAD {request.satellite.norad_id})"
        f"{altitude_text}{position_text}{passes_text}\n\n"
        f"Answer concisely. Use the provided data when relevant to the question."
    )

    messages = [{"role": "system", "content": system_prompt}] + request.messages

    try:
        resp = requests.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://quarkorbit.in",
            },
            json={
                "model": "google/gemini-2.5-flash-lite-preview-09-2025",
                "messages": messages,
                "max_tokens": 400,
                "temperature": 0.5,
            },
            timeout=20,
        )
        resp.raise_for_status()
        data = resp.json()
        reply = data["choices"][0]["message"]["content"]
        return {"reply": reply}
    except Exception as exc:
        logger.error("satellite chat error: %s", exc)
        return {"reply": "Sorry, I couldn't answer that. Please try again."}
```

- [ ] **Step 5: Write tests**

Create `quarkorbit-backend/tests/test_satellite_endpoints.py`:

```python
from unittest.mock import patch, MagicMock
import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def make_openrouter_response(content: str) -> MagicMock:
    mock = MagicMock()
    mock.ok = True
    mock.json.return_value = {
        "choices": [{"message": {"content": content}}]
    }
    mock.raise_for_status = MagicMock()
    return mock


# --- ai-info ---

def test_ai_info_returns_description():
    with patch("main.requests.post", return_value=make_openrouter_response("ISS is a space station.")) as mock_post:
        with patch.dict("os.environ", {"OPENROUTER_API_KEY": "test-key"}):
            res = client.post("/api/satellites/ai-info", json={"name": "ISS", "norad_id": 25544})
    assert res.status_code == 200
    assert res.json()["description"] == "ISS is a space station."


def test_ai_info_returns_empty_on_missing_key():
    with patch.dict("os.environ", {}, clear=True):
        res = client.post("/api/satellites/ai-info", json={"name": "ISS", "norad_id": 25544})
    assert res.status_code == 200
    assert res.json()["description"] == ""


def test_ai_info_returns_empty_on_openrouter_failure():
    mock = MagicMock()
    mock.raise_for_status.side_effect = Exception("timeout")
    with patch("main.requests.post", return_value=mock):
        with patch.dict("os.environ", {"OPENROUTER_API_KEY": "test-key"}):
            res = client.post("/api/satellites/ai-info", json={"name": "ISS", "norad_id": 25544})
    assert res.status_code == 200
    assert res.json()["description"] == ""


# --- chat ---

def test_chat_returns_reply():
    with patch("main.requests.post", return_value=make_openrouter_response("Launched in 1998.")) as mock_post:
        with patch.dict("os.environ", {"OPENROUTER_API_KEY": "test-key"}):
            res = client.post("/api/satellites/chat", json={
                "satellite": {"name": "ISS", "norad_id": 25544},
                "messages": [{"role": "user", "content": "When was it launched?"}],
            })
    assert res.status_code == 200
    assert res.json()["reply"] == "Launched in 1998."


def test_chat_includes_altitude_in_system_prompt():
    captured = {}
    def capture_post(url, **kwargs):
        captured["messages"] = kwargs["json"]["messages"]
        return make_openrouter_response("Test")

    with patch("main.requests.post", side_effect=capture_post):
        with patch.dict("os.environ", {"OPENROUTER_API_KEY": "test-key"}):
            client.post("/api/satellites/chat", json={
                "satellite": {"name": "ISS", "norad_id": 25544, "altitude_km": 408.3},
                "messages": [{"role": "user", "content": "How high?"}],
            })

    system_msg = captured["messages"][0]["content"]
    assert "408.3 km" in system_msg


def test_chat_returns_fallback_on_missing_key():
    with patch.dict("os.environ", {}, clear=True):
        res = client.post("/api/satellites/chat", json={
            "satellite": {"name": "ISS", "norad_id": 25544},
            "messages": [{"role": "user", "content": "Hello"}],
        })
    assert res.status_code == 200
    assert "reply" in res.json()
```

- [ ] **Step 6: Run tests**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend && python -m pytest tests/test_satellite_endpoints.py -v 2>&1 | tail -20
```

Expected: all 6 tests pass.

- [ ] **Step 7: Commit**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend
git add main.py tests/test_satellite_endpoints.py
git commit -m "feat: add satellite ai-info + chat endpoints, fix CORS for POST"
```

---

## Task 2: Update ai-info Next.js proxy

**Files:**
- Modify: `quarkorbit/app/api/satellites/ai-info/route.ts`

Context: Currently calls OpenRouter directly from the Next.js server with `OPENROUTER_API_KEY`. Replace the body with a simple proxy to `BACKEND_URL/api/satellites/ai-info`. The request shape is the same (`name`, `norad_id`) and the response shape is the same (`description`). Note: the current route uses `noradId` (camelCase) in the frontend request body, but the backend uses `norad_id` (snake_case) — the proxy must translate.

- [ ] **Step 1: Read the current file**

Read `quarkorbit/app/api/satellites/ai-info/route.ts` to understand the current structure before editing.

- [ ] **Step 2: Replace with backend proxy**

Replace the entire file content with:

```typescript
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function POST(req: NextRequest) {
  try {
    const { name, noradId } = await req.json() as { name: string; noradId: number };
    const res = await fetch(`${BACKEND_URL}/api/satellites/ai-info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, norad_id: noradId }),
    });
    if (!res.ok) return NextResponse.json({ description: '' });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ description: '' });
  }
}
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit && npx tsc --noEmit 2>&1 | head -10
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
git add app/api/satellites/ai-info/route.ts
git commit -m "feat: proxy satellite ai-info to backend"
```

---

## Task 3: New chat proxy route

**Files:**
- Create: `quarkorbit/app/api/satellites/chat/route.ts`

Context: Follows the exact same proxy pattern as the updated ai-info route. Passes the full request body through unchanged to the backend.

- [ ] **Step 1: Create the file**

Create `quarkorbit/app/api/satellites/chat/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'https://quarkorbit-backend-production.up.railway.app';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const res = await fetch(`${BACKEND_URL}/api/satellites/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return NextResponse.json({ reply: 'Sorry, something went wrong.' });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ reply: 'Sorry, something went wrong.' });
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit && npx tsc --noEmit 2>&1 | head -10
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
git add app/api/satellites/chat/route.ts
git commit -m "feat: add satellite chat proxy route"
```

---

## Task 4: Chat UI in detail panel

**Files:**
- Modify: `quarkorbit/app/tools/satellite-tracker/page.tsx`

Context: `page.tsx` already has `selected: SelectedSatInfo | null` state where `selected.sat` has `name` (string) and `id` (number), and `selected.geo` has `altKm`, `lat`, `lon`. The `passes: PassEvent[]` variable is already in scope. The detail panel is a right-side overlay; the chat UI goes at the bottom of the panel, after pass predictions (before the closing `</div>`).

- [ ] **Step 1: Add chat state**

In `page.tsx`, near the other `useState` declarations (around lines 56-80), add:

```ts
const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
const [chatInput, setChatInput] = useState('');
const [chatLoading, setChatLoading] = useState(false);
```

- [ ] **Step 2: Reset chat on satellite change**

Find the `useEffect` that fires when `selected` changes (the ai-info fetch, around line 169). At the top of that effect (before the early return), add:

```ts
setChatMessages([]);
setChatInput('');
```

- [ ] **Step 3: Add `sendChatMessage` handler**

After the existing handler functions (e.g. near `handleSelectSat`), add:

```ts
const sendChatMessage = useCallback(async () => {
  if (!chatInput.trim() || !selected || chatLoading) return;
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
    const data = await res.json() as { reply?: string };
    setChatMessages(m => [...m, { role: 'assistant', content: data.reply ?? 'No response.' }]);
  } catch {
    setChatMessages(m => [...m, { role: 'assistant', content: 'Sorry, something went wrong.' }]);
  } finally {
    setChatLoading(false);
  }
}, [chatInput, chatMessages, chatLoading, selected, passes]);
```

- [ ] **Step 4: Add chat UI to detail panel**

Find the share button section near the bottom of the detail panel JSX (around line 650 — the `<Share2>` button). Add the chat section **after** the pass predictions section and **before** the share button:

```tsx
{/* Chat */}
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
        wordBreak: 'break-word',
      }}>
        {m.content}
      </div>
    ))}
    {chatLoading && (
      <div style={{ alignSelf: 'flex-start', color: 'rgba(255,255,255,0.4)', fontSize: 12, padding: '4px 8px' }}>...</div>
    )}
  </div>
  {/* Input row */}
  <div style={{ display: 'flex', gap: 6 }}>
    <input
      value={chatInput}
      onChange={e => setChatInput(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); } }}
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
        background: chatLoading || !chatInput.trim() ? 'rgba(99,102,241,0.2)' : 'rgba(99,102,241,0.5)',
        border: 'none',
        borderRadius: 8,
        padding: '6px 12px',
        color: '#fff',
        fontSize: 12,
        cursor: chatLoading || !chatInput.trim() ? 'not-allowed' : 'pointer',
      }}
    >Send</button>
  </div>
</div>
```

- [ ] **Step 5: Verify TypeScript compiles**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit && npx tsc --noEmit 2>&1 | head -20
```

Expected: no errors.

- [ ] **Step 6: Commit**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit
git add app/tools/satellite-tracker/page.tsx
git commit -m "feat: add satellite chat UI to detail panel"
```

---

## Task 5: Update submodule pointer and push

**Files:**
- Modify: `/Users/bhanu.prakash/Documents/kilo` (parent repo submodule pointer)

- [ ] **Step 1: Push backend changes**

```bash
cd /Users/bhanu.prakash/Documents/kilo/quarkorbit-backend
git push
```

- [ ] **Step 2: Update parent repo submodule pointer**

```bash
cd /Users/bhanu.prakash/Documents/kilo
git add quarkorbit
git commit -m "feat: update frontend submodule — satellite chat interface + ai-info backend fix"
git push
```

Expected: push succeeds, Vercel redeploys `quarkorbit.in`.

- [ ] **Step 3: Verify Railway has OPENROUTER_API_KEY**

In the Railway dashboard, confirm `OPENROUTER_API_KEY` is set on the `quarkorbit-backend` service. If not, add it. This is required for both new endpoints to return real AI responses.
