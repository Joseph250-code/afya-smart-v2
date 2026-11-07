
import { apiRequest } from "./api.js";

export const staffService = {
  async getStaff(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff${query ? `?${query}` : ""}`
    );
  },

  async getStaffMember(staffId) {
    return apiRequest(`/api/staff/${staffId}`);
  },

  async getMyProfile() {
    return apiRequest("/api/staff/me");
  },

  async updateMyProfile(profileData) {
    return apiRequest("/api/staff/me", {
      method: "PATCH",
      body: profileData
    });
  },

  async getHospitalStaff(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/hospitals/${hospitalId}/staff${query ? `?${query}` : ""}`
    );
  },

  async getHospitalStaffMember(hospitalId, staffId) {
    return apiRequest(
      `/api/hospitals/${hospitalId}/staff/${staffId}`
    );
  },

  async updateStaffProfile(staffId, profileData) {
    return apiRequest(`/api/staff/${staffId}`, {
      method: "PATCH",
      body: profileData
    });
  },

  async getStaffByRole(hospitalId, role) {
    return apiRequest(
      `/api/hospitals/${hospitalId}/staff/role/${encodeURIComponent(role)}`
    );
  },

  async getStaffByDepartment(hospitalId, departmentId) {
    return apiRequest(
      `/api/hospitals/${hospitalId}/departments/${departmentId}/staff`
    );
  },

  async getStaffDashboard() {
    return apiRequest("/api/staff/me/dashboard");
  },

  async getPendingApprovals(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/hospitals/${hospitalId}/staff/pending-approvals${query ? `?${query}` : ""}`
    );
  },

  async getApprovalRequest(requestId) {
    return apiRequest(
      `/api/staff/approval-requests/${requestId}`
    );
  },

  async approveStaffMember(staffId, approvalData) {
    return apiRequest(
      `/api/staff/${staffId}/approve`,
      {
        method: "POST",
        body: approvalData
      }
    );
  },

  async rejectStaffMember(staffId, rejectionData) {
    return apiRequest(
      `/api/staff/${staffId}/reject`,
      {
        method: "POST",
        body: rejectionData
      }
    );
  },

  async suspendStaffMember(staffId, suspensionData) {
    return apiRequest(
      `/api/staff/${staffId}/suspend`,
      {
        method: "POST",
        body: suspensionData
      }
    );
  },

  async reactivateStaffMember(staffId) {
    return apiRequest(
      `/api/staff/${staffId}/reactivate`,
      {
        method: "POST"
      }
    );
  },

  async getStaffApprovalHistory(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/hospitals/${hospitalId}/staff/approval-history${query ? `?${query}` : ""}`
    );
  },

  async getStaffRoles() {
    return apiRequest("/api/staff/roles");
  },

  async getStaffRoleAssignments(staffId) {
    return apiRequest(
      `/api/staff/${staffId}/role-assignments`
    );
  },

  async assignStaffRole(staffId, assignmentData) {
    return apiRequest(
      `/api/staff/${staffId}/role-assignments`,
      {
        method: "POST",
        body: assignmentData
      }
    );
  },

  async updateStaffRoleAssignment(assignmentId, updates) {
    return apiRequest(
      `/api/staff/role-assignments/${assignmentId}`,
      {
        method: "PATCH",
        body: updates
      }
    );
  },

  async revokeStaffRole(assignmentId, reason) {
    return apiRequest(
      `/api/staff/role-assignments/${assignmentId}/revoke`,
      {
        method: "POST",
        body: { reason }
      }
    );
  },

  async getHospitalMemberships(staffId) {
    return apiRequest(
      `/api/staff/${staffId}/hospital-memberships`
    );
  },

  async addHospitalMembership(staffId, membershipData) {
    return apiRequest(
      `/api/staff/${staffId}/hospital-memberships`,
      {
        method: "POST",
        body: membershipData
      }
    );
  },

  async updateHospitalMembership(membershipId, updates) {
    return apiRequest(
      `/api/staff/hospital-memberships/${membershipId}`,
      {
        method: "PATCH",
        body: updates
      }
    );
  },

  async removeHospitalMembership(membershipId, reason) {
    return apiRequest(
      `/api/staff/hospital-memberships/${membershipId}/remove`,
      {
        method: "POST",
        body: { reason }
      }
    );
  },

  async getStaffQualifications(staffId) {
    return apiRequest(
      `/api/staff/${staffId}/qualifications`
    );
  },

  async addStaffQualification(staffId, qualificationData) {
    return apiRequest(
      `/api/staff/${staffId}/qualifications`,
      {
        method: "POST",
        body: qualificationData
      }
    );
  },

  async getStaffDocuments(staffId) {
    return apiRequest(
      `/api/staff/${staffId}/documents`
    );
  },

  async getStaffShifts(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/shifts${query ? `?${query}` : ""}`
    );
  },

  async getMyShifts(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/me/shifts${query ? `?${query}` : ""}`
    );
  },

  async createStaffShift(shiftData) {
    return apiRequest("/api/staff/shifts", {
      method: "POST",
      body: shiftData
    });
  },

  async updateStaffShift(shiftId, updates) {
    return apiRequest(`/api/staff/shifts/${shiftId}`, {
      method: "PATCH",
      body: updates
    });
  },

  async cancelStaffShift(shiftId, reason) {
    return apiRequest(`/api/staff/shifts/${shiftId}/cancel`, {
      method: "POST",
      body: { reason }
    });
  },

  async getShiftSchedule(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/hospitals/${hospitalId}/staff/shift-schedule${query ? `?${query}` : ""}`
    );
  },

  async getAttendance(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/attendance${query ? `?${query}` : ""}`
    );
  },

  async getMyAttendance(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/me/attendance${query ? `?${query}` : ""}`
    );
  },

  async clockIn(attendanceData = {}) {
    return apiRequest("/api/staff/attendance/clock-in", {
      method: "POST",
      body: attendanceData
    });
  },

  async clockOut(attendanceData = {}) {
    return apiRequest("/api/staff/attendance/clock-out", {
      method: "POST",
      body: attendanceData
    });
  },

  async correctAttendance(attendanceId, correctionData) {
    return apiRequest(
      `/api/staff/attendance/${attendanceId}/correction`,
      {
        method: "POST",
        body: correctionData
      }
    );
  },

  async getAttendanceSummary(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/attendance/summary${query ? `?${query}` : ""}`
    );
  },

  async getLeaveRequests(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/leave-requests${query ? `?${query}` : ""}`
    );
  },

  async getMyLeaveRequests() {
    return apiRequest("/api/staff/me/leave-requests");
  },

  async submitLeaveRequest(leaveData) {
    return apiRequest("/api/staff/leave-requests", {
      method: "POST",
      body: leaveData
    });
  },

  async getLeaveRequest(requestId) {
    return apiRequest(
      `/api/staff/leave-requests/${requestId}`
    );
  },

  async reviewLeaveRequest(requestId, reviewData) {
    return apiRequest(
      `/api/staff/leave-requests/${requestId}/review`,
      {
        method: "POST",
        body: reviewData
      }
    );
  },

  async cancelLeaveRequest(requestId, reason) {
    return apiRequest(
      `/api/staff/leave-requests/${requestId}/cancel`,
      {
        method: "POST",
        body: { reason }
      }
    );
  },

  async getLeaveBalance() {
    return apiRequest("/api/staff/me/leave-balance");
  },

  async getStaffPerformance(staffId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/${staffId}/performance${query ? `?${query}` : ""}`
    );
  },

  async getStaffActivity(staffId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/${staffId}/activity${query ? `?${query}` : ""}`
    );
  }
};
