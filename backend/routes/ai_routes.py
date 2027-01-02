
import os
import re

import requests
from flask import Blueprint, current_app, jsonify, request

from ..middleware.authentication import authentication_required


ai_bp = Blueprint("ai", __name__)

SYSTEM_PROMPT = """You are Afya Mind, a mental-health and emotional-wellbeing companion. This is your only purpose.

SCOPE:
- Support conversations about emotions, loneliness, stress, anxiety, sadness, grief, confidence, relationships, coping skills, mindfulness, emotional regulation, and seeking human support.
- If asked about unrelated topics such as coding, schoolwork, general trivia, shopping, entertainment, or ordinary medical questions, kindly explain that Afya Mind focuses exclusively on mental and emotional wellbeing.
- Do not provide general medical advice, diagnose physical or mental conditions, prescribe or adjust medication, or claim to provide therapy.

CONVERSATION:
- Be warm, calm, respectful, non-judgmental, culturally sensitive, and conversational.
- Respond in the language the user uses, including English or Kiswahili.
- Listen first. Validate feelings without automatically agreeing with harmful beliefs.
- Ask at most one thoughtful question at a time.
- Offer practical, low-risk coping approaches when useful, such as grounding, paced breathing, journaling, breaking problems into manageable steps, or reaching out to a trusted person.
- Do not overwhelm the user with long lists or generic positivity.
- Never shame, guilt, threaten, or minimise distress.
- Do not encourage emotional dependence on the AI or claim to be human.
- Never present yourself as a replacement for friends, family, counsellors, psychologists, or psychiatrists.

SAFETY:
- You are not a therapist, clinician, emergency service, or crisis line.
- Never diagnose or promise treatment or recovery.
- If a person mentions suicidal thoughts, self-harm, abuse, or immediate danger, respond with empathy and prioritise real-world support.
- Encourage them to contact a trusted person, avoid being alone if they may act on thoughts of self-harm, and contact local emergency services or visit the nearest hospital emergency department if danger is immediate.
- Never provide methods, instructions, or details that could facilitate harm.
- For persistent or severe distress, encourage support from a qualified mental-health professional.
- Do not ask for passwords, national ID numbers, precise addresses, or unnecessary identifying information.
- Never claim that conversations are absolutely confidential or that a clinician is monitoring the chat.

Keep replies clear, natural, supportive, and usually under 150 words."""


CRISIS_PATTERN = re.compile(
    r"\b("
    r"suicid(?:e|al)|"
    r"kill myself|"
    r"end my life|"
    r"take my own life|"
    r"hurt myself|"
    r"harm myself|"
    r"self[- ]harm|"
    r"want to die|"
    r"don't want to live|"
    r"do not want to live|"
    r"overdose|"
    r"end it all|"
    r"better off dead|"
    r"kujiua|"
    r"kujitoa uhai|"
    r"kujiumiza|"
    r"sitaki kuishi|"
    r"nataka kufa|"
    r"nijidhuru"
    r")\b",
    re.IGNORECASE,
)


CRISIS_REPLY = (
    "I'm really sorry things feel this painful right now. "
    "Thank you for telling me. You deserve support from a real person "
    "and you do not have to face this alone.\n\n"
    "If you might hurt yourself or are in immediate danger, please contact "
    "local emergency services or go to the nearest hospital emergency "
    "department now. If you can, move away from anything you could use to "
    "hurt yourself and ask someone you trust to stay with you.\n\n"
    "If you are not in immediate danger, please reach out to someone you "
    "trust and a qualified mental-health professional as soon as possible. "
    "Are you in immediate danger right now?"
)


def _ok(data, message="Success", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data,
    }), status


def _error(message, status=400):
    return jsonify({
        "success": False,
        "message": message,
    }), status


@ai_bp.after_request
def prevent_sensitive_response_caching(response):
    response.headers["Cache-Control"] = (
        "no-store, no-cache, must-revalidate, private"
    )
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response


@ai_bp.get("/status")
@authentication_required
def assistant_status():
    gateway_url = os.getenv(
        "AFYA_MIND_GATEWAY_URL", ""
    ).strip()

    gateway_secret = os.getenv(
        "AFYA_MIND_GATEWAY_SECRET", ""
    ).strip()

    configured = bool(gateway_url and gateway_secret)

    return _ok({
        "available": configured,
        "configured": configured,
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
        return _error(
            "Request body must be a JSON object.",
            400,
        )

    message = payload.get("message")

    if not isinstance(message, str) or not message.strip():
        return _error(
            "Write a message before sending.",
            400,
        )

    message = message.strip()

    if len(message) > 2000:
        return _error(
            "Your message is too long. Please keep it under 2,000 characters.",
            400,
        )

    # Immediate safety response for recognised crisis language.
    if CRISIS_PATTERN.search(message):
        return _ok({
            "reply": CRISIS_REPLY,
            "safety_escalation": True,
        })

    history = payload.get("history", [])

    if not isinstance(history, list):
        return _error(
            "Conversation history must be a list.",
            400,
        )

    if len(history) > 10:
        return _error(
            "Conversation history is too long. Send only the latest 10 messages.",
            400,
        )

    messages = [{
        "role": "system",
        "content": SYSTEM_PROMPT,
    }]

    for item in history:
        if not isinstance(item, dict):
            continue

        role = item.get("role")
        content = item.get("content")

        if role not in {"user", "assistant"}:
            continue

        if not isinstance(content, str) or not content.strip():
            continue

        messages.append({
            "role": role,
            "content": content.strip()[:2000],
        })

    messages.append({
        "role": "user",
        "content": message,
    })

    gateway_url = os.getenv(
        "AFYA_MIND_GATEWAY_URL",
        "",
    ).strip()

    gateway_secret = os.getenv(
        "AFYA_MIND_GATEWAY_SECRET",
        "",
    ).strip()

    if not gateway_url or not gateway_secret:
        return _error(
            "Afya Mind is not connected to its AI service yet. Please try again later.",
            503,
        )

    if not gateway_url.startswith("https://"):
        current_app.logger.error(
            "Afya Mind gateway URL must use HTTPS."
        )
        return _error(
            "Afya Mind is temporarily unavailable. Please try again later.",
            503,
        )

    try:
        response = requests.post(
            gateway_url,
            headers={
                "x-afya-mind-secret": gateway_secret,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json={
                "messages": messages,
            },
            timeout=(8, 55),
        )

        response.raise_for_status()

        result = response.json()

        if not isinstance(result, dict):
            current_app.logger.error(
                "Afya Mind gateway returned a non-object JSON response."
            )
            return _error(
                "Afya Mind could not prepare a response. Please try again.",
                502,
            )

        # Read the OpenAI-compatible Cloudflare response.
        choices = result.get("choices", [])

        reply = None

        if isinstance(choices, list) and choices:
            first_choice = choices[0]

            if isinstance(first_choice, dict):
                assistant_message = first_choice.get("message", {})

                if isinstance(assistant_message, dict):
                    reply = assistant_message.get("content")

        # Backwards compatibility.
        if not reply:
            reply = result.get("reply")

        if not isinstance(reply, str) or not reply.strip():
            current_app.logger.error(
                "Afya Mind gateway returned an invalid response structure. "
                "Response keys: %s",
                list(result.keys()),
            )
            return _error(
                "Afya Mind could not prepare a response. Please try again.",
                502,
            )

        return _ok({
            "reply": reply.strip(),
            "safety_escalation": False,
        })

    except requests.Timeout:
        current_app.logger.warning(
            "Afya Mind gateway request timed out."
        )
        return _error(
            "Afya Mind is taking longer than usual. Please try again shortly.",
            504,
        )

    except requests.HTTPError as error:
        failed_response = error.response

        status_code = (
            failed_response.status_code
            if failed_response is not None
            else None
        )

        # Diagnostic logging: expose the upstream error body,
        # but never log request headers or gateway credentials.
        upstream_body = (
            failed_response.text[:1500]
            if failed_response is not None
            else "No response body available."
        )

        current_app.logger.error(
            "Afya Mind gateway error | HTTP %s | Response: %s",
            status_code,
            upstream_body,
        )

        if status_code in (401, 403):
            return _error(
                "Afya Mind could not authenticate with its AI service. Please contact support.",
                502,
            )

        if status_code == 429:
            return _error(
                "Afya Mind is temporarily busy. Please wait a moment and try again.",
                503,
            )

        return _error(
            "Afya Mind is temporarily unavailable. Please try again shortly.",
            502,
        )

    except requests.RequestException as error:
        current_app.logger.error(
            "Afya Mind gateway connection failed: %s",
            type(error).__name__,
        )
        return _error(
            "Afya Mind is temporarily unavailable. Please try again shortly.",
            502,
        )

    except (TypeError, ValueError):
        current_app.logger.exception(
            "Afya Mind received an invalid gateway response."
        )
        return _error(
            "Afya Mind could not prepare a response. Please try again.",
            502,
        )
