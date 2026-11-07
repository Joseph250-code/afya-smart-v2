from supabase import create_client


supabase_admin = None
supabase_public = None


def init_extensions(app):
    global supabase_admin, supabase_public

    url = app.config.get("SUPABASE_URL")
    anon_key = app.config.get("SUPABASE_ANON_KEY")
    service_role_key = app.config.get("SUPABASE_SERVICE_ROLE_KEY")

    if not all((url, anon_key, service_role_key)):
        raise RuntimeError("Supabase configuration is incomplete.")

    supabase_public = create_client(url, anon_key)
    supabase_admin = create_client(url, service_role_key)

    # Store references on the Flask app for health checks and extensions.
    app.extensions["supabase_public"] = supabase_public
    app.extensions["supabase_admin"] = supabase_admin


def get_supabase_public():
    if supabase_public is None:
        raise RuntimeError("Supabase public client has not been initialized.")
    return supabase_public


def get_supabase_admin():
    if supabase_admin is None:
        raise RuntimeError("Supabase admin client has not been initialized.")
    return supabase_admin
