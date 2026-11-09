from flask import Blueprint, g, jsonify, request, current_app

from backend.middleware.authentication import authentication_required
from backend.middleware.hospital_middleware import hospital_access_required
from backend.middleware.permissions import permission_required
from backend.extensions import get_supabase_admin
from backend.services.hospital_service import HospitalService
from backend.services.audit_service import AuditService

admin_bp = Blueprint("admin", __name__)


def _response_error(message, status_code):
    return jsonify({
        "success": False,
        "message": message,
    }), status_code


def _get_admin_client():
    client = get_supabase_admin()
    if client is None:
        raise RuntimeError("Supabase admin client is unavailable.")
    return client


def _is_hospital_admin():
    """Resolve the current selected-hospital role without trusting frontend role data."""
    memberships = getattr(g, "current_memberships", []) or []
    role_ids = list({
        row.get("role_id")
        for row in memberships
        if isinstance(row, dict) and row.get("role_id")
    })
    if not role_ids:
        return False
    rows = (
        _get_admin_client().table("roles")
        .select("code")
        .in_("id", role_ids)
        .execute().data or []
    )
    return any(str(row.get("code", "")).lower() == "hospital_admin" for row in rows)


def _get_json_body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    return data


def _error_status(error):
    message = str(error).lower()

    if "permission" in message or "not authorized" in message:
        return 403

    if "not found" in message or "no rows" in message:
        return 404

    if "duplicate" in message or "already exists" in message:
        return 409

    return 500


@admin_bp.get("/health")
def admin_routes_health():
    """Public route-registration check. Does not expose database details."""
    return jsonify({
        "success": True,
        "module": "admin_routes",
    }), 200


@admin_bp.get("/dashboard")
@authentication_required
@hospital_access_required
@permission_required("hospitals.view")
def get_admin_dashboard():
    """
    Return basic statistics for the current hospital.

    The hospital context is established by hospital_access_required.
    All counts are scoped to that hospital.
    """
    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        appointments = (
            client.table("appointments")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .execute()
        )

        patients = (
            client.table("patients")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .execute()
        )

        memberships = (
            client.table("hospital_memberships")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "active")
            .execute()
        )

        laboratory_requests = (
            client.table("laboratory_requests")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .execute()
        )

        prescriptions = (
            client.table("prescriptions")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .execute()
        )

        medicine_catalogue = (
            client.table("pharmacy_medicines")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .eq("is_active", True)
            .execute()
        )

        outstanding_invoices = (
            client.table("invoices")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .in_("invoice_status", ["issued", "partially_paid", "overdue"])
            .execute()
        )

        return jsonify({
            "success": True,
            "data": {
                "hospital_id": hospital_id,
                "appointments_count": appointments.count or 0,
                "patients_count": patients.count or 0,
                "active_staff_count": memberships.count or 0,
                "laboratory_requests_count": laboratory_requests.count or 0,
                "prescriptions_count": prescriptions.count or 0,
                "medicine_catalogue_count": medicine_catalogue.count or 0,
                "outstanding_invoices_count": outstanding_invoices.count or 0,
            },
        }), 200

    except Exception:
        current_app.logger.exception(
            "Failed to load hospital admin dashboard"
        )
        return _response_error(
            "Unable to load the hospital dashboard.",
            500,
        )


@admin_bp.get("/staff")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def list_hospital_staff():
    """List staff memberships belonging only to the current hospital."""
    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        result = (
            client.table("hospital_memberships")
            .select(
                "id, hospital_id, user_id, role_id, "
                "membership_status, is_primary, created_at"
            )
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .execute()
        )
        memberships = result.data or []
        user_ids = list({row["user_id"] for row in memberships if row.get("user_id")})
        role_ids = list({row["role_id"] for row in memberships if row.get("role_id")})
        profiles = (
            client.table("profiles")
            .select("id,full_name,phone")
            .in_("id", user_ids)
            .execute().data or []
        ) if user_ids else []
        roles = (
            client.table("roles")
            .select("id,code,name")
            .in_("id", role_ids)
            .execute().data or []
        ) if role_ids else []
        profile_map = {row["id"]: row for row in profiles}
        role_map = {row["id"]: row for row in roles}
        rows = []
        for membership in memberships:
            rows.append({
                **membership,
                "profile": profile_map.get(membership.get("user_id")),
                "role": role_map.get(membership.get("role_id")),
            })

        return jsonify({
            "success": True,
            "data": rows,
        }), 200

    except Exception:
        current_app.logger.exception("Failed to list hospital staff")
        return _response_error("Unable to load hospital staff.", 500)


@admin_bp.patch("/staff/<membership_id>/status")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def update_hospital_staff_status(membership_id):
    """
    Activate or reject a staff membership.

    This endpoint does not change a user's platform administrator status.
    """
    data = _get_json_body()
    if data is None:
        return _response_error("A JSON request body is required.", 400)

    status = data.get("membership_status")
    allowed_statuses = {"active", "rejected"}

    if status not in allowed_statuses:
        return _response_error(
            "membership_status must be 'active' or 'rejected'.",
            400,
        )

    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        result = (
            client.table("hospital_memberships")
            .update({"membership_status": status})
            .eq("id", membership_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        if not result.data:
            return _response_error(
                "Membership not found in this hospital.",
                404,
            )

        return jsonify({
            "success": True,
            "message": "Staff membership updated.",
            "data": result.data[0],
        }), 200

    except Exception as error:
        current_app.logger.exception(
            "Failed to update hospital staff membership"
        )
        return _response_error(
            "Unable to update staff membership.",
            _error_status(error),
        )


@admin_bp.get("/staff-applications")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def list_staff_applications():
    """List pending membership requests for the selected hospital."""
    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id
        result = (
            client.table("hospital_memberships")
            .select("id,hospital_id,user_id,role_id,membership_status,created_at")
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "pending")
            .order("created_at", desc=True)
            .execute()
        )
        memberships = result.data or []
        user_ids = list({row["user_id"] for row in memberships if row.get("user_id")})
        role_ids = list({row["role_id"] for row in memberships if row.get("role_id")})

        profiles = []
        roles = []
        if user_ids:
            profiles = (
                client.table("profiles")
                .select("id,full_name,phone")
                .in_("id", user_ids)
                .execute()
                .data or []
            )
        if role_ids:
            roles = (
                client.table("roles")
                .select("id,code,name")
                .in_("id", role_ids)
                .execute()
                .data or []
            )

        profile_map = {row["id"]: row for row in profiles}
        role_map = {row["id"]: row for row in roles}
        rows = []
        for membership in memberships:
            profile = profile_map.get(membership.get("user_id"), {})
            role = role_map.get(membership.get("role_id"), {})
            email = None
            try:
                auth_response = client.auth.admin.get_user_by_id(
                    membership.get("user_id")
                )
                auth_user = getattr(auth_response, "user", None)
                email = getattr(auth_user, "email", None)
            except Exception:
                current_app.logger.debug(
                    "Could not retrieve staff applicant email for membership %s",
                    membership.get("id"),
                )

            rows.append({
                **membership,
                "status": membership.get("membership_status"),
                "full_name": profile.get("full_name"),
                "phone": profile.get("phone"),
                "email": email,
                "requested_role": role.get("name") or role.get("code"),
                "role_code": role.get("code"),
                "profile": {**profile, "email": email},
            })

        return jsonify({"success": True, "data": rows}), 200
    except Exception:
        current_app.logger.exception("Failed to list staff applications")
        return _response_error("Unable to load staff applications.", 500)


@admin_bp.patch("/staff-applications/<membership_id>/review")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def review_staff_application(membership_id):
    data = _get_json_body()
    if data is None:
        return _response_error("A JSON request body is required.", 400)

    decision = data.get("decision")
    if decision not in {"approved", "active", "rejected"}:
        return _response_error("Decision must be approved or rejected.", 400)

    try:
        result = HospitalService.review_membership(
            hospital_id=g.current_hospital_id,
            membership_id=membership_id,
            decision="active" if decision in {"approved", "active"} else "rejected",
            actor_id=g.current_user_id,
        )
        return jsonify({
            "success": True,
            "message": "Staff application reviewed.",
            "data": result,
        }), 200
    except ValueError as error:
        return _response_error(str(error), 400)
    except Exception:
        current_app.logger.exception("Failed to review staff application")
        return _response_error("Unable to review staff application.", 500)


@admin_bp.route("/departments", methods=["GET", "POST"])
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def manage_departments():
    try:
        hospital_id = g.current_hospital_id
        if request.method == "GET":
            return jsonify({
                "success": True,
                "data": HospitalService.list_departments(hospital_id),
            }), 200

        data = _get_json_body()
        if not data or not data.get("name"):
            return _response_error("Department name is required.", 400)

        result = HospitalService.create_department(
            hospital_id=hospital_id,
            data=data,
            actor_id=g.current_user_id,
        )
        return jsonify({
            "success": True,
            "message": "Department created.",
            "data": result,
        }), 201
    except ValueError as error:
        return _response_error(str(error), 400)
    except Exception:
        current_app.logger.exception("Failed to manage departments")
        return _response_error("Unable to manage departments.", 500)


@admin_bp.patch("/departments/<department_id>")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def edit_department(department_id):
    try:
        result = HospitalService.update_department(
            department_id=department_id,
            data=_get_json_body() or {},
            hospital_id=g.current_hospital_id,
            actor_id=g.current_user_id,
        )
        return jsonify({"success": True, "data": result}), 200
    except ValueError as error:
        return _response_error(str(error), 400)
    except Exception:
        current_app.logger.exception("Failed to update department")
        return _response_error("Unable to update department.", 500)


@admin_bp.delete("/departments/<department_id>")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def remove_department(department_id):
    try:
        result = HospitalService.delete_department(
            department_id=department_id,
            hospital_id=g.current_hospital_id,
            actor_id=g.current_user_id,
        )
        return jsonify({"success": True, "data": result}), 200
    except ValueError as error:
        return _response_error(str(error), 400)
    except Exception:
        current_app.logger.exception("Failed to delete department")
        return _response_error("Unable to delete department.", 500)


@admin_bp.get("/roles")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def list_hospital_roles():
    """Return effective hospital role permissions and the available permission catalogue."""
    try:
        if not _is_hospital_admin():
            return _response_error("Only hospital administrators can manage role permissions.", 403)
        client = _get_admin_client()
        hospital_id = g.current_hospital_id
        role_rows = (
            client.table("roles")
            .select("id,code,name,description,role_scope")
            .eq("role_scope", "hospital")
            .order("name")
            .execute()
            .data or []
        )
        role_ids = [row["id"] for row in role_rows]
        all_permissions = (
            client.table("permissions")
            .select("id,code,name,description")
            .order("code")
            .execute()
            .data or []
        )
        global_assignments = (
            client.table("role_permissions")
            .select("role_id,permission_id")
            .in_("role_id", role_ids)
            .execute()
            .data or []
        ) if role_ids else []
        overrides = (
            client.table("hospital_role_permission_overrides")
            .select("role_id")
            .eq("hospital_id", hospital_id)
            .in_("role_id", role_ids)
            .execute()
            .data or []
        ) if role_ids else []
        override_role_ids = {row["role_id"] for row in overrides}
        local_assignments = (
            client.table("hospital_role_permissions")
            .select("role_id,permission_id")
            .eq("hospital_id", hospital_id)
            .in_("role_id", list(override_role_ids))
            .execute()
            .data or []
        ) if override_role_ids else []

        permission_map = {row["id"]: row["code"] for row in all_permissions}
        global_codes = {}
        local_codes = {}
        for assignment in global_assignments:
            code = permission_map.get(assignment.get("permission_id"))
            if code:
                global_codes.setdefault(assignment["role_id"], set()).add(code)
        for assignment in local_assignments:
            code = permission_map.get(assignment.get("permission_id"))
            if code:
                local_codes.setdefault(assignment["role_id"], set()).add(code)

        for role in role_rows:
            if role["id"] in override_role_ids:
                role["permissions"] = sorted(local_codes.get(role["id"], set()))
                role["has_hospital_override"] = True
            else:
                role["permissions"] = sorted(global_codes.get(role["id"], set()))
                role["has_hospital_override"] = False

        return jsonify({
            "success": True,
            "data": role_rows,
            "available_permissions": [
                {
                    "code": row["code"],
                    "name": row.get("name") or row["code"],
                    "description": row.get("description"),
                }
                for row in all_permissions
            ],
        }), 200
    except Exception:
        current_app.logger.exception("Failed to load role templates")
        return _response_error("Unable to load roles and permissions.", 500)


@admin_bp.put("/roles/<role_code>/permissions")
@authentication_required
@hospital_access_required
@permission_required("staff.manage")
def update_hospital_role_permissions(role_code):
    try:
        if not _is_hospital_admin():
            return _response_error("Only hospital administrators can manage role permissions.", 403)
    except Exception:
        current_app.logger.exception("Unable to verify hospital administrator role")
        return _response_error("Unable to verify hospital administrator access.", 503)
    data = _get_json_body()
    permission_codes = data.get("permissions") if data else None
    if not isinstance(permission_codes, list) or any(
        not isinstance(code, str) or not code.strip()
        for code in permission_codes
    ):
        return _response_error("permissions must be an array of permission codes.", 400)

    permission_codes = sorted(set(code.strip() for code in permission_codes))
    try:
        client = _get_admin_client()
        role_response = (
            client.table("roles")
            .select("id,code,role_scope")
            .eq("code", role_code)
            .eq("role_scope", "hospital")
            .limit(1)
            .execute()
        )
        if not role_response.data:
            return _response_error("Hospital role not found.", 404)

        role = role_response.data[0]
        result = client.rpc(
            "set_hospital_role_permissions",
            {
                "p_hospital_id": g.current_hospital_id,
                "p_role_id": role["id"],
                "p_permission_codes": permission_codes,
                "p_actor_id": g.current_user_id,
            }
        ).execute()

        try:
            AuditService.log(
                action="hospital.role_permissions.updated",
                entity_type="hospital_role",
                entity_id=role["id"],
                hospital_id=g.current_hospital_id,
                actor_id=g.current_user_id,
                metadata={
                    "role_code": role_code,
                    "permissions": permission_codes,
                },
            )
        except Exception:
            current_app.logger.exception("Role permission audit log failed")

        return jsonify({
            "success": True,
            "message": "Hospital role permissions updated.",
            "data": result.data,
        }), 200
    except Exception as error:
        current_app.logger.exception("Failed to update hospital role permissions")
        return _response_error(str(error) or "Unable to update role permissions.", 400)


@admin_bp.get("/audit-logs")
@authentication_required
@hospital_access_required
@permission_required("audit_logs.view")
def list_hospital_audit_logs():
    """Read audit entries for the current hospital only."""
    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        limit = request.args.get("limit", default=50, type=int)
        limit = max(1, min(limit or 50, 100))

        result = (
            client.table("audit_logs")
            .select(
                "id, hospital_id, actor_id, action, entity_type, "
                "entity_id, metadata, created_at"
            )
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )

        rows = result.data or []
        actor_ids = list({row.get("actor_id") for row in rows if row.get("actor_id")})
        profiles = (
            client.table("profiles").select("id,full_name")
            .in_("id", actor_ids).execute().data or []
        ) if actor_ids else []
        names = {row["id"]: row.get("full_name") for row in profiles}
        enriched = [
            {
                **row,
                "actor_name": names.get(row.get("actor_id")),
                "resource_type": row.get("entity_type"),
                "resource_id": row.get("entity_id"),
            }
            for row in rows
        ]
        return jsonify({
            "success": True,
            "data": enriched,
        }), 200

    except Exception:
        current_app.logger.exception(
            "Failed to load hospital audit logs"
        )
        return _response_error(
            "Unable to load audit logs.",
            500,
        )
