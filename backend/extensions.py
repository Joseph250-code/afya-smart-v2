
from supabase import create_client, Client

supabase_admin: Client | None = None
supabase_public: Client | None = None

def init_extensions(app):
    global supabase_admin, supabase_public

    url = app.config["SUPABASE_URL"]
    anon_key = app.config["SUPABASE_ANON_KEY"]
    service_role_key = app.config["SUPABASE_SERVICE_ROLE_KEY"]

    if not url or not anon_key or not service_role_key:
        raise RuntimeError("Supabase configuration is incomplete")

    supabase_public = create_client(url, anon_key)
    supabase_admin = create_client(url, service_role_key)

