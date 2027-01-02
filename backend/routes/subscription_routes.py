"""Hospital subscription records, with human reconciliation of external payments."""
import re
from flask import Blueprint, g, jsonify, request, current_app
from ..extensions import get_supabase_admin
from ..middleware.authentication import authentication_required
from ..middleware.hospital_middleware import hospital_access_required
from ..middleware.platform_admin_middleware import platform_admin_required

subscription_bp = Blueprint('subscriptions', __name__)
PLANS = {'clinic': 5000, 'professional': 10000, 'hospital': 20000}
TABLE = 'hospital_subscription_payments'


def error(message, status=400):
    return jsonify(success=False, message=message), status


def is_hospital_admin(db):
    ids = list({m['role_id'] for m in g.current_memberships if m.get('role_id')})
    if not ids:
        return False
    roles = db.table('roles').select('code').in_('id', ids).execute().data or []
    return any(r.get('code') in ('hospital_admin', 'hospital_administrator') for r in roles)


@subscription_bp.route('/hospital/<uuid:hospital_id>', methods=['GET', 'POST'])
@authentication_required
@hospital_access_required
def hospital_payments(hospital_id):
    db = get_supabase_admin()
    if not is_hospital_admin(db):
        return error('Hospital administrator access required.', 403)
    if request.method == 'GET':
        rows = db.table(TABLE).select('*').eq('hospital_id', str(hospital_id)).order('created_at', desc=True).limit(100).execute().data or []
        return jsonify(success=True, data=rows)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error('Invalid request.')
    plan = data.get('plan')
    ref = data.get('payment_reference')
    if not isinstance(plan, str) or plan not in PLANS or not isinstance(ref, str):
        return error('Select a valid plan and enter a payment reference.')
    ref = ref.strip().upper()
    if not re.fullmatch(r'[A-Z0-9][A-Z0-9 ._/-]{4,99}', ref):
        return error('Enter a valid payment reference (5–100 characters).')
    try:
        row = db.table(TABLE).insert({'hospital_id': str(hospital_id), 'plan': plan, 'amount_kes': PLANS[plan], 'payment_reference': ref, 'submitted_by': g.current_user_id}).execute().data
        return jsonify(success=True, data=row), 201
    except Exception as exc:
        if str(getattr(exc, 'code', '')) == '23505':
            return error('This reference has already been submitted or a payment is awaiting review.', 409)
        current_app.logger.exception('Subscription submission failed')
        return error('Unable to submit payment reference.', 500)


@subscription_bp.get('/review')
@authentication_required
@platform_admin_required
def review_queue():
    rows = get_supabase_admin().table(TABLE).select('*').eq('status', 'pending').order('created_at').limit(100).execute().data or []
    return jsonify(success=True, data=rows)


@subscription_bp.post('/review/<uuid:payment_id>')
@authentication_required
@platform_admin_required
def review_payment(payment_id):
    data = request.get_json(silent=True)
    decision = data.get('decision') if isinstance(data, dict) else None
    if decision not in ('approved', 'rejected'):
        return error('Invalid review decision.')
    try:
        row = get_supabase_admin().rpc('review_hospital_subscription', {'p_id': str(payment_id), 'p_actor': g.current_user_id, 'p_decision': decision}).execute().data
        return jsonify(success=True, data=row)
    except Exception:
        current_app.logger.exception('Subscription review failed')
        return error('Review could not be recorded. Refresh and check payment status.', 409)
