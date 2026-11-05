from functools import wraps

from flask import request, jsonify, g, current_app
from supabase import create_client

from ..config import Config


def authentication_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):
        authorization = request.headers.get(
            "Authorization",
            ""
        )

        if not authorization.startswith("Bearer "):
            return jsonify({
                "error": "Authentication token is required"
            }), 401

        token = authorization.split(
            " ",
            1
        )[1].strip()

        if not token:
            return jsonify({
                "error": "Invalid authentication token"
            }), 401

        try:
            client = create_client(
                Config.SUPABASE_URL,
                Config.SUPABASE_ANON_KEY
            )

            response = client.auth.get_user(token)

            if not response or not response.user:
                return jsonify({
                    "error": "Invalid or expired authentication token"
                }), 401

            g.current_user = response.user
            g.access_token = token

        except Exception:
            current_app.logger.exception(
                "Authentication verification failed"
            )

            return jsonify({
                "error": "Authentication failed"
            }), 401

        return function(*args, **kwargs)

    return decorated
