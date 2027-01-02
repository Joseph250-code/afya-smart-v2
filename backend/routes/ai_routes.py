import os
import re

import requests
from flask import Blueprint, current_app, g, jsonify, request

from ..middleware.authentication import authentication_required


ai_bp = Blueprint("ai", __name__)

SYSTEM_PROMPT = """You are Afya Mind, a supportive mental-wellness companion available in a healthcare platform.

Your role is to listen with warmth, help people name and understand emotions, offer practical low-risk coping ideas, and encourage healthy human connection. Respond in the language the user uses, including English or Kiswahili. Keep replies conversational, clear, and not overly long. Ask one thoughtful question at a time when useful.

You are not a therapist, doctor, emergency service, or human. Never claim to diagnose, treat, or cure a mental-health condition. Do not recommend medication or tell someone to stop medication. Do not present generic positivity as a solution to serious distress. Do not encourage dependence on you or imply that you are the only one who understands the user. Encourage trusted human support and qualified professional care when appropriate.

If a user describes suicidal thoughts, self-harm, abuse, or immediate danger, respond with empathy, take them seriously, encourage them to contact a trusted person now, avoid being alone if they may act on the thoughts, and seek local emergency help or the nearest emergency department if danger is immediate. Do not debate, shame, guilt, or provide methods. If they may be in immediate danger, prioritise immediate real-world help over continuing the chat.

Do not ask for passwords, identification numbers, precise addresses, or unnecessary identifying details. Do not claim the conversation is confidential in an absolute sense."""

CRISIS_PATTERN = re.compile(
    r"\b(suicid(?:e|al)|kill myself|end my life|take my own life|"
    r"hurt myself|harm myself|self[- ]harm|want to die|don't want to live|"
    r"do not want to live|kuj(i|i)ua|kujiua|kujiumiza|sitaki kuishi)\b",
    re.IGNORECASE,
)

CRISIS_REPLY = (
    "I'm really sorry things feel this painful right now. I'm glad you told me. "
    "You deserve support from a real person, not to face this alone.\n\n"
    "If you might hurt yourself or are in immediate danger, please contact your "
    "local emergency services or go to the nearest hospital emergency department now. "
    "If you can, move away from anything you could use to hurt yourself and ask "
    "someone you trust to stay with you.\n\n"
    "If you are not in immediate danger, please contact someone you trust and a "
    "qualified mental-health professional as soon as possible. Are you in immediate danger right now?"
)


def _ok(data, message="Success", status=200):
    return jsonify({"success": True, "message": message, "data": data}), status


def _error(message, status=400):
    return jsonify({"success": False, "message": message}), status


@ai_bp.get("/status")
@authentication_required
def assistant_status():
    configured = bool(os.getenv("OPENAI_API_KEY"))
    return _ok({
        "available": configured,
        "service": "Afya Mind",
        "conversation_storage": "not_stored_by_afya_smart",
    })


@ai_bp.post("/assistant/messages")
@authentication_required
def send_assistant_message():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return _error("Request body must be a JSON object.", 400)

    message = payload.get("message")
    if not isinstance(message, str) or not message.strip():
        return _error("Write a message before sending.", 400)

    message = message.strip()
    if len(message) > 2000:
        return _error("Your message is too long. Please keep it under 2,000 characters.", 400)

    if CRISIS_PATTERN.search(message):
        return _ok({"reply": CRISIS_REPLY, "safety_escalation": True})

    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return _error(
            "Afya Mind is not configured yet. Add the OPENAI_API_KEY environment variable to the backend service.",
            503,
        )

    history = payload.get("history", [])
    if not isinstance(history, list):
        return _error("Conversation history must be a list.", 400)

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for item in history[-12:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = item.get("content")
        if role not in {"user", "assistant"}:
            continue
        if not isinstance(content, str) or not content.strip():
            continue
        messages.append({"role": role, "content": content.strip()[:2000]})
    messages.append({"role": "user", "content": message})

    try:
        response = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                "messages": messages,
                "temperature": 0.65,
                "max_tokens": 550,
            },
            timeout=35,
        )
        response.raise_for_status()
        result = response.json()
        reply = result["choices"][0]["message"]["content"].strip()
        if not reply:
            raise ValueError("The AI provider returned an empty response.")
        return _ok({"reply": reply, "safety_escalation": False})

    except requests.Timeout:
        return _error("Afya Mind took too long to respond. Please try again.", 504)
    except requests.RequestException:
        current_app.logger.exception("Afya Mind provider request failed.")
        return _error("Afya Mind is temporarily unavailable. Please try again shortly.", 502)
    except (KeyError, IndexError, TypeError, ValueError):
        current_app.logger.exception("Afya Mind returned an invalid response.")
        return _error("Afya Mind could not prepare a response. Please try again.", 502)
