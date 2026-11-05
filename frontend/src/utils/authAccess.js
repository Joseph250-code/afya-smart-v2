
const roleAliases = {
  administrator: "hospital_admin",
  admin: "hospital_admin",
  hospital_administrator: "hospital_admin",
  platform_administrator: "platform_admin",
  laboratory_technician: "lab_technician",
  labtech: "lab_technician"
};

export function normalizeRole(role) {
  if (!role) {
    return "";
  }

  const value =
    typeof role === "object"
      ? role.name || role.role || role.slug || ""
      : role;

  const normalized = String(value)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  return roleAliases[normalized] || normalized;
}

export function getPrimaryRole(user) {
  if (!user) {
    return "";
  }

  const activeRole =
    user.active_role ||
    user.activeRole ||
    user.primary_role ||
    user.primaryRole ||
    user.role ||
    user.active_membership?.role ||
    user.activeMembership?.role;

  if (activeRole) {
    return normalizeRole(activeRole);
  }

  const roles = Array.isArray(user.roles) ? user.roles : [];

  if (roles.length === 1) {
    return normalizeRole(roles[0]);
  }

  return "";
}

export function isStaffRole(role) {
  return [
    "doctor",
    "nurse",
    "pharmacist",
    "lab_technician",
    "receptionist",
    "hospital_admin"
  ].includes(normalizeRole(role));
}

export function getAccountStatus(user) {
  if (!user) {
    return "";
  }

  return String(
    user.account_status ||
      user.accountStatus ||
      user.status ||
      ""
  )
    .trim()
    .toLowerCase();
}

export function getApprovalStatus(user) {
  if (!user) {
    return "";
  }

  return String(
    user.approval_status ||
      user.approvalStatus ||
      user.staff_approval_status ||
      user.staffApprovalStatus ||
      ""
  )
    .trim()
    .toLowerCase();
}

export function getStaffAccessState(user) {
  const role = getPrimaryRole(user);

  if (!isStaffRole(role)) {
    return "not_applicable";
  }

  const accountStatus = getAccountStatus(user);
  const approvalStatus = getApprovalStatus(user);

  if (
    ["suspended", "disabled", "deactivated", "terminated", "inactive"]
      .includes(accountStatus)
  ) {
    return "blocked";
  }

  if (
    ["rejected", "declined", "denied"]
      .includes(approvalStatus)
  ) {
    return "rejected";
  }

  if (
    ["pending", "under_review", "submitted"]
      .includes(approvalStatus)
  ) {
    return "pending";
  }

  if (
    approvalStatus === "approved" ||
    approvalStatus === "verified"
  ) {
    return accountStatus === "active" || !accountStatus
      ? "approved"
      : "blocked";
  }

  if (accountStatus === "active" && !approvalStatus) {
    return "approved";
  }

  return "pending";
}

export function isAccountBlocked(user) {
  const status = getAccountStatus(user);

  return [
    "suspended",
    "disabled",
    "deactivated",
    "terminated",
    "inactive"
  ].includes(status);
}
