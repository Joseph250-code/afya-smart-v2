
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserRound,
  XCircle
} from "lucide-react";

import { apiRequest } from "../services/api";

const initialContacts = [
  { contact_name: "", relationship: "", phone: "", email: "", notes: "" },
  { contact_name: "", relationship: "", phone: "", email: "", notes: "" },
  { contact_name: "", relationship: "", phone: "", email: "", notes: "" }
];

const styles = {
  page: {
    width: "100%",
    maxWidth: "1200px",
    margin: "0 auto",
    paddingBottom: "40px"
  },
  heading: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "16px",
    flexWrap: "wrap",
    marginBottom: "24px"
  },
  subtitle: {
    color: "var(--text-secondary, #64748b)",
    marginTop: "8px",
    lineHeight: 1.6
  },
  panel: {
    background: "var(--surface, #ffffff)",
    border: "1px solid var(--border, #e2e8f0)",
    borderRadius: "14px",
    padding: "22px",
    marginBottom: "22px"
  },
  sectionHeading: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    marginBottom: "8px"
  },
  muted: {
    color: "var(--text-secondary, #64748b)",
    fontSize: "14px",
    lineHeight: 1.6
  },
  search: {
    width: "100%",
    padding: "12px 14px",
    border: "1px solid var(--border, #cbd5e1)",
    borderRadius: "9px",
    fontSize: "14px",
    background: "var(--input-bg, #ffffff)",
    color: "var(--text-primary, #0f172a)",
    boxSizing: "border-box"
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "14px",
    marginTop: "18px"
  },
  hospitalCard: {
    border: "1px solid var(--border, #e2e8f0)",
    borderRadius: "12px",
    padding: "17px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    minWidth: 0
  },
  input: {
    width: "100%",
    padding: "11px 12px",
    border: "1px solid var(--border, #cbd5e1)",
    borderRadius: "8px",
    fontSize: "14px",
    background: "var(--input-bg, #ffffff)",
    color: "var(--text-primary, #0f172a)",
    boxSizing: "border-box"
  },
  label: {
    display: "block",
    fontSize: "13px",
    fontWeight: 600,
    marginBottom: "7px",
    color: "var(--text-primary, #334155)"
  },
  field: {
    minWidth: 0
  },
  contactGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
    gap: "14px",
    marginTop: "16px"
  },
  button: {
    display: "inline-flex",
    justifyContent: "center",
    alignItems: "center",
    gap: "8px",
    padding: "11px 16px",
    border: "none",
    borderRadius: "9px",
    background: "var(--primary, #1769aa)",
    color: "#ffffff",
    fontWeight: 600,
    fontSize: "14px",
    cursor: "pointer"
  },
  secondaryButton: {
    display: "inline-flex",
    justifyContent: "center",
    alignItems: "center",
    gap: "8px",
    padding: "10px 14px",
    border: "1px solid var(--border, #cbd5e1)",
    borderRadius: "9px",
    background: "transparent",
    color: "var(--text-primary, #334155)",
    fontWeight: 600,
    fontSize: "13px",
    cursor: "pointer"
  },
  alert: {
    padding: "13px 15px",
    borderRadius: "9px",
    marginBottom: "16px",
    fontSize: "14px",
    lineHeight: 1.5
  },
  divider: {
    border: 0,
    borderTop: "1px solid var(--border, #e2e8f0)",
    margin: "20px 0"
  }
};

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function getStatusDetails(status) {
  switch (status) {
    case "approved":
      return {
        label: "Approved",
        color: "#15803d",
        background: "#dcfce7",
        icon: CheckCircle2
      };

    case "rejected":
      return {
        label: "Rejected",
        color: "#b91c1c",
        background: "#fee2e2",
        icon: XCircle
      };

    default:
      return {
        label: "Pending review",
        color: "#a16207",
        background: "#fef3c7",
        icon: Clock3
      };
  }
}

function StatusBadge({ status }) {
  const details = getStatusDetails(status);
  const Icon = details.icon;

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "6px 10px",
        borderRadius: "20px",
        background: details.background,
        color: details.color,
        fontSize: "12px",
        fontWeight: 700,
        whiteSpace: "nowrap"
      }}
    >
      <Icon size={14} />
      {details.label}
    </span>
  );
}

function EmergencyContactFields({ contact, index, onChange }) {
  const update = (field, value) => {
    onChange(index, field, value);
  };

  return (
    <div
      style={{
        border: "1px solid var(--border, #e2e8f0)",
        borderRadius: "11px",
        padding: "17px",
        minWidth: 0
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "15px"
        }}
      >
        <strong>Emergency contact {index + 1}</strong>

        <span style={{ color: "#64748b", fontSize: "12px" }}>
          Priority {index + 1}
        </span>
      </div>

      <div style={styles.contactGrid}>
        <div style={styles.field}>
          <label style={styles.label}>
            Full name *
          </label>
          <input
            style={styles.input}
            value={contact.contact_name}
            onChange={(event) =>
              update("contact_name", event.target.value)
            }
            placeholder="Contact's full name"
            required
          />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>
            Relationship *
          </label>
          <input
            style={styles.input}
            value={contact.relationship}
            onChange={(event) =>
              update("relationship", event.target.value)
            }
            placeholder="e.g. Parent, sibling, spouse"
            required
          />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>
            Phone number *
          </label>
          <input
            style={styles.input}
            type="tel"
            value={contact.phone}
            onChange={(event) =>
              update("phone", event.target.value)
            }
            placeholder="e.g. 0712345678"
            required
          />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>
            Email address
          </label>
          <input
            style={styles.input}
            type="email"
            value={contact.email}
            onChange={(event) =>
              update("email", event.target.value)
            }
            placeholder="Optional"
          />
        </div>
      </div>
    </div>
  );
}

export default function HospitalRegistration() {
  const [hospitals, setHospitals] = useState([]);
  const [requests, setRequests] = useState([]);

  const [search, setSearch] = useState("");
  const [selectedHospital, setSelectedHospital] = useState(null);

  const [contacts, setContacts] = useState(initialContacts);
  const [notes, setNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const [hospitalResult, requestResult] = await Promise.all([
        apiRequest("/api/patient-registration/hospitals"),
        apiRequest("/api/patient-registration/requests")
      ]);

      setHospitals(hospitalResult.hospitals || []);
      setRequests(requestResult.requests || []);
    } catch (err) {
      setError(
        err.message || "Unable to load hospital registration information."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredHospitals = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return hospitals;

    return hospitals.filter((hospital) => {
      const searchableText = [
        hospital.name,
        hospital.address,
        hospital.county,
        hospital.country
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchableText.includes(term);
    });
  }, [hospitals, search]);

  const updateContact = (index, field, value) => {
    setContacts((current) =>
      current.map((contact, contactIndex) =>
        contactIndex === index
          ? { ...contact, [field]: value }
          : contact
      )
    );
  };

  const existingRequest = selectedHospital
    ? requests.find(
        (item) =>
          item.hospital_id === selectedHospital.id &&
          (item.status === "pending" || item.status === "approved")
      )
    : null;

  const handleSelectHospital = (hospital) => {
    setSelectedHospital(hospital);
    setSuccess("");
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!selectedHospital) {
      setError("Select a hospital before submitting your request.");
      return;
    }

    if (existingRequest) {
      setError(
        existingRequest.status === "pending"
          ? "You already have a pending request for this hospital."
          : "You are already registered at this hospital."
      );
      return;
    }

    const incompleteContact = contacts.some((contact) => {
      return (
        !contact.contact_name.trim() ||
        !contact.relationship.trim() ||
        !contact.phone.trim()
      );
    });

    if (incompleteContact) {
      setError(
        "Complete the name, relationship and phone number for all three emergency contacts."
      );
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest("/api/patient-registration/requests", {
        method: "POST",
        body: JSON.stringify({
          hospital_id: selectedHospital.id,
          emergency_contacts: contacts.map((contact) => ({
            contact_name: contact.contact_name.trim(),
            relationship: contact.relationship.trim(),
            phone: contact.phone.trim(),
            email: contact.email.trim() || null,
            notes: contact.notes?.trim() || null
          })),
          notes: notes.trim() || null
        })
      });

      setSuccess(
        `Your registration request to ${selectedHospital.name} has been submitted successfully.`
      );

      setContacts(initialContacts);
      setNotes("");

      await loadData(true);
    } catch (err) {
      setError(
        err.message || "Unable to submit your registration request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="module-page" style={styles.page}>
      <div className="dashboard-page-heading" style={styles.heading}>
        <div>
          <h1>Hospital registration</h1>
          <p style={styles.subtitle}>
            Find a hospital, submit your registration details and track
            the approval process from your Afya Smart account.
          </p>
        </div>

        <button
          type="button"
          style={styles.secondaryButton}
          onClick={() => loadData(true)}
          disabled={refreshing || loading}
        >
          {refreshing ? (
            <Loader2 size={16} className="spin" />
          ) : (
            <RefreshCw size={16} />
          )}
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            ...styles.alert,
            background: "#fee2e2",
            color: "#991b1b"
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          style={{
            ...styles.alert,
            background: "#dcfce7",
            color: "#166534"
          }}
        >
          <CheckCircle2
            size={17}
            style={{ verticalAlign: "middle", marginRight: "7px" }}
          />
          {success}
        </div>
      )}

      {/* Hospital search */}
      <div className="module-panel" style={styles.panel}>
        <div style={styles.sectionHeading}>
          <Building2 size={21} />
          <h2 style={{ margin: 0 }}>Find a hospital</h2>
        </div>

        <p style={styles.muted}>
          Search for an active hospital where you want to receive
          healthcare services. Your existing Afya Smart account will
          be linked to the hospital after approval.
        </p>

        <div style={{ position: "relative", marginTop: "18px" }}>
          <Search
            size={18}
            style={{
              position: "absolute",
              left: "13px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "#64748b"
            }}
          />

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by hospital name, location or county..."
            style={{ ...styles.search, paddingLeft: "42px" }}
          />
        </div>

        {loading ? (
          <div style={{ padding: "30px 10px", textAlign: "center" }}>
            <Loader2 size={25} className="spin" />
            <p style={styles.muted}>Loading available hospitals...</p>
          </div>
        ) : filteredHospitals.length === 0 ? (
          <div style={{ padding: "25px 10px", textAlign: "center" }}>
            <Building2
              size={30}
              color="#94a3b8"
              style={{ margin: "0 auto" }}
            />
            <p style={{ fontWeight: 600 }}>
              {hospitals.length === 0
                ? "No active hospitals are currently available."
                : "No hospitals match your search."}
            </p>
            <p style={styles.muted}>
              {hospitals.length === 0
                ? "Hospitals will appear here when they are active on Afya Smart."
                : "Try a different hospital name or location."}
            </p>
          </div>
        ) : (
          <div style={styles.grid}>
            {filteredHospitals.map((hospital) => {
              const isSelected =
                selectedHospital?.id === hospital.id;

              const hospitalRequest = requests.find(
                (item) => item.hospital_id === hospital.id
              );

              return (
                <div
                  key={hospital.id}
                  style={{
                    ...styles.hospitalCard,
                    borderColor: isSelected
                      ? "var(--primary, #1769aa)"
                      : "var(--border, #e2e8f0)",
                    background: isSelected
                      ? "var(--primary-soft, #eff6ff)"
                      : "var(--surface, #ffffff)"
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px"
                    }}
                  >
                    <div
                      style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "10px",
                        background: "#e0f2fe",
                        color: "#0369a1",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0
                      }}
                    >
                      <Building2 size={20} />
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: "block" }}>
                        {hospital.name}
                      </strong>
                      <span style={styles.muted}>
                        Active hospital
                      </span>
                    </div>
                  </div>

                  {(hospital.address ||
                    hospital.county ||
                    hospital.country) && (
                    <p style={styles.muted}>
                      <MapPin
                        size={14}
                        style={{
                          display: "inline",
                          verticalAlign: "middle",
                          marginRight: "5px"
                        }}
                      />
                      {[
                        hospital.address,
                        hospital.county,
                        hospital.country
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  )}

                  {hospital.phone && (
                    <p style={styles.muted}>
                      <Phone
                        size={14}
                        style={{
                          display: "inline",
                          verticalAlign: "middle",
                          marginRight: "5px"
                        }}
                      />
                      {hospital.phone}
                    </p>
                  )}

                  {hospitalRequest && (
                    <StatusBadge status={hospitalRequest.status} />
                  )}

                  <button
                    type="button"
                    style={{
                      ...styles.button,
                      width: "100%",
                      marginTop: "auto",
                      background: isSelected
                        ? "#0f766e"
                        : "var(--primary, #1769aa)"
                    }}
                    onClick={() => handleSelectHospital(hospital)}
                  >
                    {isSelected ? (
                      <>
                        <CheckCircle2 size={16} />
                        Selected
                      </>
                    ) : (
                      "Select hospital"
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Registration form */}
      {selectedHospital && (
        <div className="module-panel" style={styles.panel}>
          <div style={styles.sectionHeading}>
            <ShieldCheck size={21} />
            <h2 style={{ margin: 0 }}>Registration details</h2>
          </div>

          <p style={styles.muted}>
            Selected hospital:{" "}
            <strong>{selectedHospital.name}</strong>
          </p>

          {existingRequest ? (
            <div
              style={{
                ...styles.alert,
                marginTop: "18px",
                background:
                  existingRequest.status === "approved"
                    ? "#dcfce7"
                    : "#fef3c7",
                color:
                  existingRequest.status === "approved"
                    ? "#166534"
                    : "#92400e"
              }}
            >
              {existingRequest.status === "approved"
                ? "You are already registered at this hospital."
                : "You already have a registration request awaiting this hospital's review."}
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <hr style={styles.divider} />

              <div style={styles.sectionHeading}>
                <UserRound size={19} />
                <h3 style={{ margin: 0 }}>
                  Emergency contacts
                </h3>
              </div>

              <p style={styles.muted}>
                Provide exactly three emergency contacts. The hospital
                will use these details if it needs to reach someone on
                your behalf during an emergency.
              </p>

              <div
                style={{
                  display: "grid",
                  gap: "15px",
                  marginTop: "18px"
                }}
              >
                {contacts.map((contact, index) => (
                  <EmergencyContactFields
                    key={index}
                    contact={contact}
                    index={index}
                    onChange={updateContact}
                  />
                ))}
              </div>

              <hr style={styles.divider} />

              <div style={styles.field}>
                <label style={styles.label}>
                  Additional information (optional)
                </label>

                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Include any additional information you would like the hospital to know."
                  style={{
                    ...styles.input,
                    resize: "vertical",
                    fontFamily: "inherit",
                    lineHeight: 1.5
                  }}
                />

                <p style={{ ...styles.muted, textAlign: "right" }}>
                  {notes.length}/2000
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  padding: "14px",
                  borderRadius: "9px",
                  background: "#eff6ff",
                  color: "#1e40af",
                  marginTop: "18px",
                  fontSize: "13px",
                  lineHeight: 1.6
                }}
              >
                <ShieldCheck size={19} style={{ flexShrink: 0 }} />
                <span>
                  Submitting this request does not immediately register
                  you as a patient. The hospital must review and approve
                  your request before your hospital-specific patient
                  record is created.
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginTop: "20px"
                }}
              >
                <button
                  type="submit"
                  style={styles.button}
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={17} className="spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      Submit registration request
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Registration history */}
      <div className="module-panel" style={styles.panel}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap"
          }}
        >
          <div>
            <div style={styles.sectionHeading}>
              <FileText size={21} />
              <h2 style={{ margin: 0 }}>My registration requests</h2>
            </div>

            <p style={styles.muted}>
              Track the hospitals you have requested to join.
            </p>
          </div>

          <span
            style={{
              padding: "6px 10px",
              borderRadius: "20px",
              background: "#f1f5f9",
              color: "#475569",
              fontSize: "12px",
              fontWeight: 700
            }}
          >
            {requests.length} request{requests.length === 1 ? "" : "s"}
          </span>
        </div>

        {loading ? (
          <p style={styles.muted}>Loading your requests...</p>
        ) : requests.length === 0 ? (
          <div
            style={{
              padding: "25px 10px",
              textAlign: "center"
            }}
          >
            <FileText
              size={30}
              color="#94a3b8"
              style={{ margin: "0 auto" }}
            />
            <p style={{ fontWeight: 600 }}>
              No registration requests yet
            </p>
            <p style={styles.muted}>
              When you submit a hospital registration request, its
              progress will appear here.
            </p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "13px", marginTop: "18px" }}>
            {requests.map((item) => (
              <div
                key={item.id}
                style={{
                  border: "1px solid var(--border, #e2e8f0)",
                  borderRadius: "11px",
                  padding: "16px"
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "12px",
                    flexWrap: "wrap"
                  }}
                >
                  <div>
                    <strong style={{ fontSize: "15px" }}>
                      {item.hospital?.name || "Hospital"}
                    </strong>

                    {item.hospital?.address && (
                      <p style={styles.muted}>
                        <MapPin
                          size={13}
                          style={{
                            display: "inline",
                            verticalAlign: "middle",
                            marginRight: "4px"
                          }}
                        />
                        {item.hospital.address}
                        {item.hospital.county
                          ? `, ${item.hospital.county}`
                          : ""}
                      </p>
                    )}
                  </div>

                  <StatusBadge status={item.status} />
                </div>

                <p style={{ ...styles.muted, marginTop: "12px" }}>
                  Submitted: {formatDate(item.created_at)}
                </p>

                {item.reviewed_at && (
                  <p style={styles.muted}>
                    Reviewed: {formatDate(item.reviewed_at)}
                  </p>
                )}

                {item.status === "approved" && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "12px",
                      background: "#dcfce7",
                      color: "#166534",
                      borderRadius: "8px",
                      fontSize: "13px"
                    }}
                  >
                    <CheckCircle2
                      size={16}
                      style={{
                        display: "inline",
                        verticalAlign: "middle",
                        marginRight: "6px"
                      }}
                    />
                    Your registration has been approved.
                    {item.patient_number && (
                      <strong>
                        {" "}Patient number: {item.patient_number}
                      </strong>
                    )}
                  </div>
                )}

                {item.status === "pending" && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "12px",
                      background: "#fffbeb",
                      color: "#92400e",
                      borderRadius: "8px",
                      fontSize: "13px"
                    }}
                  >
                    Your request is awaiting review by the hospital.
                    You do not need to submit another request.
                  </div>
                )}

                {item.status === "rejected" && (
                  <div
                    style={{
                      marginTop: "12px",
                      padding: "12px",
                      background: "#fef2f2",
                      color: "#991b1b",
                      borderRadius: "8px",
                      fontSize: "13px",
                      lineHeight: 1.6
                    }}
                  >
                    <strong>Reason for rejection</strong>
                    <p style={{ margin: "5px 0 0" }}>
                      {item.rejection_reason ||
                        "The hospital did not provide a rejection reason."}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
