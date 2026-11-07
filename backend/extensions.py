
from supabase import create_client


def init_extensions(app):
    url = app.config.get("SUPABASE_URL")
    anon_key = app.config.get("SUPABASE_ANON_KEY")
    service_role_key = app.config.get("SUPABASE_SERVICE_ROLE_KEY")

    if not all((url, anon_key, service_role_key)):
        raise RuntimeError("Supabase configuration is incomplete.")

    try:
        public_client = create_client(url, anon_key)
        admin_client = create_client(url, service_role_key)
    except Exception as exc:
        raise RuntimeError(
            "Failed to initialize Supabase clients."
        ) from exc

    app.extensions["supabase_public"] = public_client
    app.extensions["supabase_admin"] = admin_client


def get_supabase_public():
    from flask import current_app

    client = current_app.extensions.get("supabase_public")

    if client is None:
        raise RuntimeError("Supabase public client has not been initialized.")

    return client


def get_supabase_admin():
    from flask import current_app

    client = current_app.extensions.get("supabase_admin")

    if client is None:
        raise RuntimeError("Supabase admin client has not been initialized.")

    return client
