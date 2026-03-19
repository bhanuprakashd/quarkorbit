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
    with patch("main.requests.post", return_value=make_openrouter_response("ISS is a space station.")):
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
    with patch("main.requests.post", return_value=make_openrouter_response("Launched in 1998.")):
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
