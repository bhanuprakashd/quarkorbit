# QuarkOrbit Research Search Engine

## Current Status

✅ **Frontend deployed:** https://quarkorbit.in
✅ **Research search working:** https://quarkorbit.in/research

---

## Architecture

### Frontend (Next.js + Vercel)
- **Location:** `/quarkorbit`
- **Deployed:** https://quarkorbit.in
- **API:** `/api/research` - Server-side proxy to arXiv (bypasses CORS)

### Backend (Python FastAPI)
- **Location:** `/quarkorbit-backend`
- **Status:** Ready for deployment to Railway/Render

---

## Features

### Current (Working)
- [x] Search research papers from arXiv
- [x] Filter by domain (Quantum, Astronomy, Aerospace, etc.)
- [x] Category-based filtering
- [x] Sort by relevance
- [x] PDF links to papers
- [x] Domain facets/categories
- [x] Fast server-side API

### State-of-the-Art Features (Backend Ready)
- [ ] Multiple data sources (arXiv, Semantic Scholar, NASA ADS)
- [ ] Citation counts
- [ ] Related papers
- [ ] Trending topics
- [ ] Year range filters
- [ ] Advanced facets
- [ ] AI-powered relevance

---

## Deployment

### Frontend (Vercel) - Already Done
```bash
cd quarkorbit
vercel --prod
```

### Backend (Railway) - Run Locally First
```bash
cd quarkorbit-backend
pip install fastapi uvicorn httpx
uvicorn main:app --port 8000
```

Then deploy to Railway:
1. Push code to GitHub
2. Connect to Railway.app
3. Deploy automatically

---

## API Endpoints

### Current (Next.js API)
```
GET /api/research?q=<query>&domain=<domain>
```

### Available (Python Backend)
```
GET /api/search?q=<query>&domain=<domain>&max_results=20
GET /api/domains
GET /api/stats
GET /api/health
```

---

## Testing

```bash
cd quarkorbit-backend
python test_api.py
```

---

## Tech Stack

- **Frontend:** Next.js 14, TypeScript, Framer Motion
- **Backend:** Python FastAPI
- **Data Sources:** arXiv API
- **Hosting:** Vercel

---

## Next Steps

1. ✅ Deploy frontend - DONE
2. ⏳ Deploy Python backend to Railway (needs your Railway login)
3. ⏳ Add Semantic Scholar integration
4. ⏳ Add citation counts
5. ⏳ Add trending topics
