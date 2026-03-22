#!/bin/bash

# QuarkOrbit — Start both frontend and backend locally
# Usage: ./start.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/quarkorbit-backend"
FRONTEND_DIR="$SCRIPT_DIR/quarkorbit"

# Colors
GREEN='\033[0;32m'
CYAN='\033[0;36m'
RED='\033[0;31m'
NC='\033[0m'

cleanup() {
    echo ""
    echo -e "${CYAN}Shutting down...${NC}"
    kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
    wait $BACKEND_PID $FRONTEND_PID 2>/dev/null
    echo -e "${GREEN}Done.${NC}"
    exit 0
}

trap cleanup SIGINT SIGTERM

echo -e "${CYAN}"
echo "  ╔═══════════════════════════════════════╗"
echo "  ║          QuarkOrbit Local Dev         ║"
echo "  ╚═══════════════════════════════════════╝"
echo -e "${NC}"

# ── Backend ──────────────────────────────────────────────
echo -e "${GREEN}[1/2] Starting backend (FastAPI)...${NC}"

if [ ! -d "$BACKEND_DIR" ]; then
    echo -e "${RED}Error: $BACKEND_DIR not found${NC}"
    exit 1
fi

cd "$BACKEND_DIR"

if [ ! -d "venv" ]; then
    echo "  Creating Python virtual environment..."
    python3 -m venv venv
fi

source venv/bin/activate
pip install -q -r requirements.txt 2>/dev/null

uvicorn main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!
echo -e "  Backend PID: $BACKEND_PID → ${CYAN}http://localhost:8000${NC}"

# ── Frontend ─────────────────────────────────────────────
echo -e "${GREEN}[2/2] Starting frontend (Next.js)...${NC}"

if [ ! -d "$FRONTEND_DIR" ]; then
    echo -e "${RED}Error: $FRONTEND_DIR not found${NC}"
    exit 1
fi

cd "$FRONTEND_DIR"

if [ ! -d "node_modules" ]; then
    echo "  Installing dependencies..."
    npm install
fi

NEXT_PUBLIC_BACKEND_URL=http://localhost:8000 npm run dev &
FRONTEND_PID=$!
echo -e "  Frontend PID: $FRONTEND_PID → ${CYAN}http://localhost:3000${NC}"

# ── Ready ────────────────────────────────────────────────
echo ""
echo -e "${GREEN}Both services running:${NC}"
echo -e "  Frontend: ${CYAN}http://localhost:3000${NC}"
echo -e "  Backend:  ${CYAN}http://localhost:8000${NC}"
echo -e "  API docs: ${CYAN}http://localhost:8000/docs${NC}"
echo ""
echo -e "${CYAN}Press Ctrl+C to stop both.${NC}"

wait
