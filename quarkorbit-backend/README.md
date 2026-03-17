# QuarkOrbit Backend

Python FastAPI backend for research paper search and AI-powered features.

## Setup

```bash
cd quarkorbit-backend
pip install -r requirements.txt
python main.py
```

The API will run at `http://localhost:8000`

## Endpoints

- `GET /` - API info
- `GET /health` - Health check
- `GET /api/search?q=<query>&domain=<domain>` - Search papers
- `GET /api/domains` - Get available domains

## Example

```bash
curl "http://localhost:8000/api/search?q=quantum&domain=quantum"
```

## Deploy to Render/Railway

1. Push code to GitHub
2. Connect to Render/Railway
3. Set build command: `pip install -r requirements.txt`
4. Set start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
