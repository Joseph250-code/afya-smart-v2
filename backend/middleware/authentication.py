
from functools import wraps

from flask import current_app, g, jsonify, request

from ..extensions import get_supabase_public


MAX_TOKEN_LENGTH = 8192


def _authentication_error():
    return jsonify({
        "success": False,
        "message": "Invalid or expired authentication token.",
    }), 401


def _authentication_unavailable():
    return jsonify({
        "success": False,
        "message": "Authentication service is temporarily unavailable. Please try again.",
    }), 503


def _get_exception_status(error):
    """
    Extract an HTTP status from Supabase authentication exceptions.
    """

    status = getattr(error, "status_code", None)

    if status is None:
        status = getattr(error, "status", None)

    try:
        return int(status)
    except (TypeError, ValueError):
        return None


def authentication_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):
        authorization = request.headers.get(
            "Authorization",
            "",
        )

        scheme, separator, token = authorization.partition(" ")

        if (
            not separator
            or scheme.lower() != "bearer"
            or not token.strip()
        ):
            return jsonify({
                "success": False,
                "message": "A valid Bearer authentication token is required.",
            }), 401

        token = token.strip()

        if (
            len(token) > MAX_TOKEN_LENGTH
            or any(character.isspace() for character in token)
        ):
            return jsonify({
                "success": False,
                "message": "Invalid authentication token.",
            }), 401

        try:
            user_response = get_supabase_public().auth.get_user(token)

            authenticated_user = getattr(
                user_response,
                "user",
                None,
            )

            user_id = getattr(
                authenticated_user,
                "id",
                None,
            )

            if not authenticated_user or not user_id:
                return _authentication_error()

            # Make the verified identity available to protected routes.
            g.current_user = authenticated_user
            g.current_user_id = str(user_id)
            g.access_token = token

        except Exception as error:
            status_code = _get_exception_status(error)

            # Invalid, expired or rejected Supabase tokens.
            if status_code in {400, 401, 403}:
                current_app.logger.warning(
                    "Supabase rejected an authentication token."
                )
                return _authentication_error()

            # Network errors, timeouts and Supabase outages should
            # not incorrectly be reported as invalid credentials.
            current_app.logger.error(
                "Supabase authentication service failed: %s",
                type(error).__name__,
            )

            return _authentication_unavailable()

        return function(*args, **kwargs)

    return decorated
