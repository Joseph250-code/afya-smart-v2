import os
from unittest.mock import MagicMock

os.environ.setdefault("FLASK_SECRET_KEY", "test-secret")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_ANON_KEY", "test-anon")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-role")
os.environ.setdefault("FRONTEND_URL", "http://localhost:5173")

import backend
from backend.middleware import authentication as authentication_module


def test_app_factory_registers_core_blueprints(monkeypatch):
    monkeypatch.setattr(backend, "init_extensions", lambda app: None)
    app = backend.create_app()
    rules = {rule.rule for rule in app.url_map.iter_rules()}

    assert "/health" in rules
    assert "/health/ready" in rules
    assert "/api/auth/me" in rules
    assert "/api/platform/administrators" in rules
    assert "/api/admin/dashboard" in rules
    assert "/api/laboratory/tests" in rules or any(
        rule.startswith("/api/laboratory/") for rule in rules
    )


def test_authentication_sets_access_token(monkeypatch):
    user = MagicMock()
    user.id = "profile-123"
    auth_response = MagicMock()
    auth_response.user = user

    public_client = MagicMock()
    public_client.auth.get_user.return_value = auth_response
    monkeypatch.setattr(
        authentication_module,
        "get_supabase_public",
        lambda: public_client,
    )

    @authentication_module.authentication_required
    def endpoint():
        from flask import g, jsonify
        return jsonify({
            "user_id": g.current_user_id,
            "access_token": g.access_token,
        })

    app = backend.Flask(__name__)
    with app.test_request_context(
        "/private",
        headers={"Authorization": "Bearer test-access-token"},
    ):
        response = endpoint()
        assert response.get_json()["user_id"] == "profile-123"
        assert response.get_json()["access_token"] == "test-access-token"
