from functools import wraps

from flask import request, jsonify, g, current_app

from ..extensions import get_supabase_public


MAX_TOKEN_LENGTH = 8192


def authentication_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):
        authorization = request.headers.get("Authorization", "")

        if not authorization:
            return jsonify({
                "success": False,
                "message": "Authentication token is required."
            }), 401

        scheme, separator, token = authorization.partition(" ")

        if (
            not separator
            or scheme.lower() != "bearer"
            or not token.strip()
        ):
            return jsonify({
                "success": False,
                "message": "Invalid authorization header."
            }), 401

        token = token.strip()

        if (
            len(token) > MAX_TOKEN_LENGTH
            or any(character.isspace() for character in token)
        ):
            return jsonify({
                "success": False,
                "message": "Invalid authentication token."
            }), 401

        try:
            client = get_supabase_public()

            if client is None:
                current_app.logger.error(
                    "Supabase authentication client is unavailable."
                )

                return jsonify({
                    "success": False,
                    "message": "Authentication service is unavailable."
                }), 503

            response = client.auth.get_user(token)

            authenticated_user = getattr(
                response,
                "user",
                None
            )

            user_id = getattr(
                authenticated_user,
                "id",
                None
            )

            if not authenticated_user or not user_id:
                return jsonify({
                    "success": False,
                    "message": "Invalid or expired authentication token."
                }), 401

            g.current_user = authenticated_user
            g.current_user_id = str(user_id)
            g.access_token = token

        except Exception:
            current_app.logger.exception(
                "Supabase authentication verification failed."
            )

            return jsonify({
                "success": False,
                "message": "Authentication verification failed."
            }), 401

        return function(*args, **kwargs)

    return decorated
