
from functools import wraps

from flask import request, jsonify, g, current_app

from ..extensions import get_supabase_public


def authentication_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):
        authorization = request.headers.get("Authorization", "")

        if not authorization.startswith("Bearer "):
            return jsonify({
                "success": False,
                "error": "Authentication token is required"
            }), 401

        token = authorization.split(" ", 1)[1].strip()

        if not token:
            return jsonify({
                "success": False,
                "error": "Invalid authentication token"
            }), 401

        try:
            client = get_supabase_public()
            response = client.auth.get_user(token)

            if not response or not response.user:
                return jsonify({
                    "success": False,
                    "error": "Invalid or expired authentication token"
                }), 401

            g.current_user = response.user
            g.current_user_id = response.user.id
            g.access_token = token

        except Exception:
            current_app.logger.exception(
                "Authentication verification failed"
            )

            return jsonify({
                "success": False,
                "error": "Authentication failed"
            }), 401

        return function(*args, **kwargs)

    return decorated
