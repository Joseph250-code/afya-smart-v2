
import os
import sys
import requests

from dotenv import load_dotenv


# Load environment variables from the current working directory.
load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

ADMIN_EMAIL = os.getenv(
    "BOOTSTRAP_ADMIN_EMAIL",
    "josembugua794@gmail.com"
).strip().lower()

ADMIN_PASSWORD = os.getenv("BOOTSTRAP_ADMIN_PASSWORD", "")

ADMIN_FULL_NAME = os.getenv(
    "BOOTSTRAP_ADMIN_FULL_NAME",
    "Joseph Mbugua"
).strip()


TIMEOUT = 30


def validate_configuration():
    """Validate required bootstrap configuration."""

    missing = []

    if not SUPABASE_URL:
        missing.append("SUPABASE_URL")

    if not SUPABASE_SERVICE_ROLE_KEY:
        missing.append("SUPABASE_SERVICE_ROLE_KEY")

    if not ADMIN_PASSWORD:
        missing.append("BOOTSTRAP_ADMIN_PASSWORD")

    if not ADMIN_EMAIL:
        missing.append("BOOTSTRAP_ADMIN_EMAIL")

    if not ADMIN_FULL_NAME:
        missing.append("BOOTSTRAP_ADMIN_FULL_NAME")

    if missing:
        raise RuntimeError(
            "Missing environment variables: "
            + ", ".join(missing)
        )

    if len(ADMIN_PASSWORD) < 12:
        raise RuntimeError(
            "The initial administrator password must contain "
            "at least 12 characters."
        )


def get_headers():
    """Create headers for privileged Supabase requests."""

    return {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json"
    }


def find_auth_user():
    """
    Search Supabase Auth users by email.

    Existing accounts are never updated or assigned a new password.
    """

    page = 1
    per_page = 100

    while True:
        response = requests.get(
            f"{SUPABASE_URL}/auth/v1/admin/users",
            headers=get_headers(),
            params={
                "page": page,
                "per_page": per_page
            },
            timeout=TIMEOUT
        )

        response.raise_for_status()

        result = response.json()

        users = result.get("users", [])

        for user in users:
            email = (user.get("email") or "").strip().lower()

            if email == ADMIN_EMAIL:
                return user

        if len(users) < per_page:
            return None

        page += 1


def create_auth_user():
    """
    Create the initial Auth account.

    The existing database trigger should automatically
    create the corresponding public.profiles record.
    """

    print("Creating initial Platform Administrator Auth account...")

    payload = {
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD,
        "email_confirm": True,
        "user_metadata": {
            "full_name": ADMIN_FULL_NAME,
            "account_type": "platform_admin"
        }
    }

    response = requests.post(
        f"{SUPABASE_URL}/auth/v1/admin/users",
        headers=get_headers(),
        json=payload,
        timeout=TIMEOUT
    )

    if response.status_code not in (200, 201):
        raise RuntimeError(
            "Supabase Auth account creation failed: "
            f"{response.status_code} {response.text}"
        )

    user = response.json()

    if not user.get("id"):
        raise RuntimeError(
            "Supabase created a response without a user ID."
        )

    print("Auth account created successfully.")

    return user


def ensure_auth_user():
    """
    Reuse an existing account without changing its password.
    Otherwise create a new account.
    """

    user = find_auth_user()

    if user:
        print("The Auth account already exists.")
        print("Its password and existing Auth settings will not be changed.")
        return user

    return create_auth_user()


def ensure_profile(user_id):
    """
    Verify that the Auth trigger created the profile.

    Do not upsert or overwrite an existing profile.
    """

    response = requests.get(
        f"{SUPABASE_URL}/rest/v1/profiles",
        headers={
            **get_headers(),
            "Accept": "application/json"
        },
        params={
            "id": f"eq.{user_id}",
            "select": "id,full_name,account_status"
        },
        timeout=TIMEOUT
    )

    response.raise_for_status()

    profiles = response.json()

    if not profiles:
        raise RuntimeError(
            "The Auth account exists, but its profile was not created. "
            "Check the handle_new_auth_user trigger before continuing."
        )

    profile = profiles[0]

    if profile.get("account_status") not in ("active", "verified"):
        raise RuntimeError(
            "The existing profile is not active or verified. "
            "No administrator privileges were assigned."
        )

    print("Matching active profile verified.")

    return profile


def assign_first_platform_admin(user_id):
    """
    Call the restricted, one-time database bootstrap function.
    """

    print("Assigning initial Platform Administrator privileges...")

    response = requests.post(
        f"{SUPABASE_URL}/rest/v1/rpc/bootstrap_first_platform_admin",
        headers=get_headers(),
        json={
            "p_profile_id": user_id
        },
        timeout=TIMEOUT
    )

    if response.status_code not in (200, 201):
        raise RuntimeError(
            "Platform Administrator assignment failed: "
            f"{response.status_code} {response.text}"
        )

    result = response.json()

    if not isinstance(result, dict) or not result.get("success"):
        raise RuntimeError(
            "The database did not confirm successful administrator assignment."
        )

    return result


def verify_assignment(user_id):
    """Confirm the assignment exists in the database."""

    response = requests.get(
        f"{SUPABASE_URL}/rest/v1/platform_admin_assignments",
        headers={
            **get_headers(),
            "Accept": "application/json"
        },
        params={
            "profile_id": f"eq.{user_id}",
            "select": "profile_id,assigned_by,created_at"
        },
        timeout=TIMEOUT
    )

    response.raise_for_status()

    assignments = response.json()

    if len(assignments) != 1:
        raise RuntimeError(
            "Administrator assignment verification failed."
        )

    return assignments[0]


def main():
    print("\nAFYA SMART PLATFORM ADMIN BOOTSTRAP")
    print("-----------------------------------")

    validate_configuration()

    user = ensure_auth_user()

    user_id = user.get("id")

    if not user_id:
        raise RuntimeError("Unable to obtain the Auth user ID.")

    ensure_profile(user_id)

    # The database function rejects the operation if an administrator
    # already exists. This script does not bypass that restriction.
    result = assign_first_platform_admin(user_id)

    assignment = verify_assignment(user_id)

    print("\nBOOTSTRAP COMPLETED")
    print("-------------------")
    print(f"Administrator email: {ADMIN_EMAIL}")
    print(f"Profile ID: {user_id}")
    print(f"Assignment created: {bool(assignment)}")
    print(result.get("message", "Initial administrator assigned."))

    print(
        "\nNext step: sign in through the Afya Smart application "
        "and verify Platform Administrator access."
    )


if __name__ == "__main__":
    try:
        main()

    except requests.RequestException as error:
        print("\nSupabase communication error.")
        print(str(error))
        sys.exit(1)

    except Exception as error:
        print("\nBOOTSTRAP FAILED")
        print(str(error))
        sys.exit(1)
