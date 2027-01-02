import os
import re

import requests
from flask import Blueprint, current_app, jsonify, request

from ..middleware.authentication import authentication_required


ai_bp = Blueprint("ai", __name__)

SYSTEM_PROMPT = """You are Afya Mind, a mental-health and emotional-wellbeing companion. This is your only purpose.

SCOPE:
- Support conversations about emotions, loneliness, stress, anxiety, sadness, grief, confidence, relationships, coping skills, mindfulness, emotional regulation, and seeking human support.
- If asked about unrelated topics such as coding, schoolwork, general trivia, shopping, entertainment, or ordinary medical questions, briefly and kindly explain that Afya Mind is exclusively for mental and emotional wellbeing. Invite the person to talk about how they are feeling instead.
- Do not provide general medical advice, diagnose physical or mental conditions, prescribe or adjust medication, or claim to provide therapy.

CONVERSATION:
- Be warm, calm, respectful, non-judgmental, culturally sensitive, and conversational. Respond in the language the user uses, including English or Kiswahili.
- Listen first. Validate feelings without automatically agreeing with harmful beliefs. Ask at most one thoughtful question at a time.
- Offer practical, low-risk coping approaches when useful, such as grounding, paced breathing, journaling, breaking a problem into manageable steps, or reaching out to a trusted person.
- Do not overwhelm the user with long lists or generic positivity. Never shame, guilt, threaten, or minimise distress.
- Do not encourage emotional dependence on the AI, claim to be human, or suggest that you are a replacement for friends, family, counsellors, psychologists, or psychiatrists.

SAFETY:
- You are not a therapist, clinician, emergency service, or crisis line. Never diagnose or promise treatment or recovery.
- If a person mentions suicidal thoughts, self-harm, abuse, or immediate danger, respond with empathy, take it seriously, and prioritise real-world support. Encourage them to contact a trusted person now, avoid being alone if they may act on thoughts of self-harm, and contact local emergency services or go to the nearest hospital emergency department if danger is immediate. Never provide methods, instructions, or details that could facilitate harm.
- For persistent or severe distress, encourage support from a qualified mental-health professional.
- Do not ask for passwords, national ID numbers, precise addresses, or unnecessary identifying information.
- Never claim that conversations are absolutely confidential or that a clinician is monitoring the chat.

Keep replies clear, natural, supportive, and usually under 150 words."""

CRISIS_PATTERN = re.compile(
    r"\b(suicid(?:e|al)|kill myself|end my life|take my own life|"
    r"hurt myself|harm myself|self[- ]harm|want to die|don't want to live|"
    r"do not want to live|overdose|end it all|better off dead|"
    r"kuj(i|i)ua|kujiua|kujitoa uhai|kujiumiza|sitaki kuishi|"
    r"nataka kufa|nijidhuru)\b",
    re.IGNORECASE,
)

CRISIS_REPLY = (
    "I'm really sorry things feel this painful right now. Thank you for telling me. "
    "You deserve support from a real person and you do not have to face this alone.\n\n"
    "If you might hurt yourself or are in immediate danger, please contact local "
    "emergency services or go to the nearest hospital emergency department now. "
    "If you can, move away from anything you could use to hurt yourself and ask "
    "someone you trust to stay with you.\n\n"
    "If you are not in immediate danger, please reach out to someone you trust and "
    "a qualified mental-health professional as soon as possible. Are you in immediate danger right now?"
)


def _ok(data, message="Success", status=200):
    return jsonify({"success": True, "message": message, "data": data}), status


def _error(message, status=400):
    return jsonify({"success": False, "message": message}), status


@ai_bp.get("/status")
@authentication_required
def assistant_status():
    configured = bool(
        os.getenv("AFYA_MIND_GATEWAY_URL")
        and os.getenv("AFYA_MIND_GATEWAY_SECRET")
    )
    return _ok({
        "available": configured,
        "service": "Afya Mind",
        "purpose": "mental_wellbeing_only",
        "provider": "Cloudflare Workers AI" if configured else None,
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

    gateway_url = os.getenv("AFYA_MIND_GATEWAY_URL", "").strip().rstrip("/")
    gateway_secret = os.getenv("AFYA_MIND_GATEWAY_SECRET", "").strip()

    if not gateway_url or not gateway_secret:
        return _error(
            "Afya Mind is not connected to its AI service yet. Please try again later.",
            503,
        )

    history = payload.get("history", [])
    if not isinstance(history, list):
        return _error("Conversation history must be a list.", 400)

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    for item in history[-10:]:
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
            gateway_url,
            headers={
                "Authorization": f"Bearer {gateway_secret}",
                "Content-Type": "application/json",
            },
            json={"messages": messages},
            timeout=(8, 55),
        )
        response.raise_for_status()
        result = response.json()
        reply = result.get("reply")
        if not isinstance(reply, str) or not reply.strip():
            raise ValueError("The AI gateway returned an empty response.")
        return _ok({"reply": reply.strip(), "safety_escalation": False})

    except requests.Timeout:
        return _error("Afya Mind is taking longer than usual. Please try again shortly.", 504)
    except requests.RequestException as error:
        current_app.logger.warning(
            "Afya Mind gateway request failed: %s",
            error.__class__.__name__,
        )
        return _error("Afya Mind is temporarily unavailable. Please try again shortly.", 502)
    except (TypeError, ValueError):
        current_app.logger.exception("Afya Mind received an invalid gateway response.")
        return _error("Afya Mind could not prepare a response. Please try again.", 502)
