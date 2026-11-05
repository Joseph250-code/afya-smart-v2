from supabase import create_client, Client


supabase_admin: Client | None = None
supabase_public: Client | None = None


def init_extensions(app):
    global supabase_admin, supabase_public

    url = app.config.get("SUPABASE_URL")
    anon_key = app.config.get("SUPABASE_ANON_KEY")
    service_role_key = app.config.get(
        "SUPABASE_SERVICE_ROLE_KEY"
    )

    if not url or not anon_key or not service_role_key:
        raise RuntimeError(
            "Supabase configuration is incomplete"
        )

    supabase_public = create_client(
        url,
        anon_key
    )

    supabase_admin = create_client(
        url,
        service_role_key
    )


def get_supabase_public():
    if supabase_public is None:
        raise RuntimeError(
            "Supabase public client has not been initialized"
        )

    return supabase_public


def get_supabase_admin():
    if supabase_admin is None:
        raise RuntimeError(
            "Supabase admin client has not been initialized"
        )

    return supabase_admin
