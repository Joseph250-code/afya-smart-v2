
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

/* =========================================================
   SHARED HELPERS
========================================================= */

function getRows(response) {
  if (Array.isArray(response)) return response;

  const possibleRows = [
    "medical_records",
    "appointments",
    "patients",
    "doctors",
    "prescriptions",
    "prescription_items",
    "requests",
    "registrations",
    "results",
    "items",
    "data"
  ];

  for (const key of possibleRows) {
    if (Array.isArray(response?.[key])) return response[key];
  }

  if (Array.isArray(response?.data?.items)) return response.data.items;
  if (Array.isArray(response?.data?.results)) return response.data.results;

  return [];
}

function getObject(response, keys = []) {
  for (const key of keys) {
    if (response?.[key] && typeof response[key] === "object") {
      return response[key];
    }

    if (response?.data?.[key] && typeof response.data[key] === "object") {
      return response.data[key];
    }
  }

  return response?.data && typeof response.data === "object"
    ? response.data
    : response;
}

function formatDate(value) {
  if (!value) return "Not specified";

  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const [year, month, day] = String(value).split("-").map(Number);
    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString("en-KE", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString("en-KE");
}

function formatCurrency(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "KES 0.00";

  return `KES ${amount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function normalizeStatus(value) {
  return String(value || "pending")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function getErrorMessage(error, fallback) {
  return error?.message || fallback;
}

function getPatientName(patient) {
  return (
    patient?.full_name ||
    patient?.patient_name ||
    patient?.name ||
    patient?.profile?.full_name ||
    "Unnamed patient"
  );
}

function getDoctorName(doctor) {
  return (
    doctor?.full_name ||
    doctor?.doctor_name ||
    doctor?.profile?.full_name ||
    "Doctor"
  );
}

function getInvoiceFromResponse(response) {
  return (
    response?.invoice ||
    response?.data?.invoice ||
    response?.appointment?.invoice ||
    response?.data?.appointment?.invoice ||
    null
  );
}

function getPaymentFromResponse(response) {
  return (
    response?.payment ||
    response?.data?.payment ||
    response?.data ||
    response
  );
}

function Field({ label, children }) {
  return (
    <label className="module-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function ModuleState({ loading, error, empty, onRetry }) {
  if (loading) {
    return <div className="module-state">Loading records...</div>;
  }

  if (error) {
    return (
      <div className="module-state module-error">
        <p>{error}</p>

        {onRetry && (
          <button
            type="button"
            className="secondary-button"
            onClick={onRetry}
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return <div className="module-state">No records found.</div>;
  }

  return null;
}

function DataTable({ columns, rows, emptyMessage }) {
  if (!rows.length) {
    return <div className="module-state">{emptyMessage}</div>;
  }

  return (
    <div className="module-table-wrapper">
      <table className="module-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id || row.uuid || index}>
              {columns.map((column) => (
                <td key={column.key}>
                  {column.render
                    ? column.render(row)
                    : row[column.key] ?? "Not available"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ModuleHeader({ title, description, action, onAction }) {
  return (
    <div className="dashboard-page-heading module-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>

      {action && (
        <button
          type="button"
          className="primary-button"
          onClick={onAction}
        >
          {action}
        </button>
      )}
    </div>
  );
}

function FormActions({ onCancel, submitting, submitLabel }) {
  return (
    <div className="module-form-actions">
      <button
        type="button"
        className="secondary-button"
        onClick={onCancel}
        disabled={submitting}
      >
        Cancel
      </button>

      <button
        type="submit"
        className="primary-button"
        disabled={submitting}
      >
        {submitting ? "Saving..." : submitLabel}
      </button>
    </div>
  );
}

function StatusPill({ value }) {
  const normalized = String(value || "pending").toLowerCase();

  const statusClass =
    normalized === "paid" ||
    normalized === "completed" ||
    normalized === "active" ||
    normalized === "dispensed"
      ? "status-success"
      : normalized === "failed" ||
          normalized === "cancelled" ||
          normalized === "rejected" ||
          normalized === "inactive"
        ? "status-danger"
        : normalized === "processing" ||
            normalized === "confirmed" ||
            normalized === "approved_awaiting_payment"
          ? "status-info"
          : "status-pending";

  return (
    <span className={`status-pill ${statusClass}`}>
      {normalizeStatus(value)}
    </span>
  );
}

/* =========================================================
   APPOINTMENTS MODULE
========================================================= */

const INITIAL_APPOINTMENT_FORM = {
  patient_id: "",
  doctor_membership_id: "",
  appointment_date: "",
  start_time: "",
  end_time: "",
  appointment_type: "consultation",
  reason: "",
  payment_method: "mpesa"
};

export function AppointmentsModule() {
  const { role, membership } = useAuth();

  const normalizedRole = String(role || "").toLowerCase();
  const isPatient = normalizedRole === "patient";
  const isDoctor = normalizedRole === "doctor";

  const staffHospitalId =
    membership?.hospital_id ||
    membership?.hospital?.id ||
    "";

  const staffMembershipId = membership?.id || "";

  const canManageAppointments = [
    "doctor",
    "hospital_admin",
    "hospital_administrator"
  ].includes(normalizedRole);

  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [hospitalId, setHospitalId] = useState(staffHospitalId);

  const [loading, setLoading] = useState(true);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(INITIAL_APPOINTMENT_FORM);

  const [actionLoading, setActionLoading] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [paymentPrompt, setPaymentPrompt] = useState(null);
  const [paymentPhone, setPaymentPhone] = useState("");
  const [pendingPaymentId, setPendingPaymentId] = useState("");
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");

  const canCreate = [
    "patient",
    "doctor",
    "nurse",
    "receptionist",
    "hospital_admin",
    "hospital_administrator"
  ].includes(normalizedRole);

  const canChoosePatient = !isPatient;

  const activeRegistrations = useMemo(
    () =>
      registrations.filter(
        (item) =>
          item.hospital_id &&
          String(item.patient_status || item.status || "active")
            .toLowerCase() === "active"
      ),
    [registrations]
  );

  const loadAppointments = useCallback(
    async (selectedHospitalId) => {
      setLoading(true);
      setError("");

      try {
        let response;

        if (isPatient) {
          if (!selectedHospitalId) {
            setAppointments([]);
            return;
          }

          response = await apiRequest(
            `/api/appointments/mine?hospital_id=${encodeURIComponent(
              selectedHospitalId
            )}`
          );
        } else {
          const params = new URLSearchParams();

          if (isDoctor) {
            if (!staffMembershipId) {
              throw new Error(
                "Your doctor hospital membership could not be identified. Please sign in again."
              );
            }

            params.set("doctor_membership_id", staffMembershipId);
          }

          if (selectedHospitalId) {
            params.set("hospital_id", selectedHospitalId);
          }

          const query = params.toString();

          response = await apiRequest(
            `/api/appointments${query ? `?${query}` : ""}`
          );
        }

        setAppointments(getRows(response));
      } catch (err) {
        setError(
          getErrorMessage(err, "Unable to load appointments.")
        );
      } finally {
        setLoading(false);
      }
    },
    [isPatient, isDoctor, staffMembershipId]
  );

  const loadPatientRegistration = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/api/patients/mine");
      const rows = getRows(response);

      const active = rows.filter(
        (item) =>
          item.hospital_id &&
          String(item.patient_status || item.status || "active")
            .toLowerCase() === "active"
      );

      setRegistrations(active);

      if (!active.length) {
        setHospitalId("");
        setAppointments([]);
        setError(
          "You do not have an active hospital patient record yet. Complete hospital registration before booking an appointment."
        );
        return;
      }

      const selectedHospitalId =
        active.find((item) => item.hospital_id === hospitalId)
          ?.hospital_id || active[0].hospital_id;

      setHospitalId(selectedHospitalId);
      await loadAppointments(selectedHospitalId);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Unable to retrieve your active hospital registrations."
        )
      );
      setLoading(false);
    }
  }, [hospitalId, loadAppointments]);

  const loadPatientDoctors = useCallback(async (selectedHospitalId) => {
    if (!selectedHospitalId) {
      setDoctors([]);
      return;
    }

    setDoctorsLoading(true);
    setFormError("");

    try {
      const response = await apiRequest(
        `/api/staff/doctors?hospital_id=${encodeURIComponent(
          selectedHospitalId
        )}`
      );

      setDoctors(getRows(response));
    } catch (err) {
      setDoctors([]);
      setFormError(
        getErrorMessage(err, "Unable to load the hospital's doctors.")
      );
    } finally {
      setDoctorsLoading(false);
    }
  }, []);

  const loadStaffOptions = useCallback(async () => {
    if (!staffHospitalId) {
      setDoctors([]);
      setPatients([]);
      setFormError(
        "Your active hospital workspace could not be identified."
      );
      return;
    }

    setDoctorsLoading(true);
    setFormError("");

    const doctorRequest = apiRequest(
      `/api/staff/doctors?hospital_id=${encodeURIComponent(
        staffHospitalId
      )}`
    )
      .then((response) => {
        const rows = getRows(response);
        setDoctors(rows);

        if (!rows.length) {
          setFormError("No active doctors are currently available.");
        }
      })
      .catch((err) => {
        setDoctors([]);
        setFormError(
          getErrorMessage(err, "Unable to load hospital doctors.")
        );
      })
      .finally(() => {
        setDoctorsLoading(false);
      });

    const patientRequest = apiRequest("/api/patients")
      .then((response) => {
        setPatients(getRows(response));
      })
      .catch((err) => {
        setPatients([]);
        setFormError(
          getErrorMessage(err, "Unable to load registered patients.")
        );
      });

    await Promise.all([doctorRequest, patientRequest]);
  }, [staffHospitalId]);

  useEffect(() => {
    if (isPatient) {
      loadPatientRegistration();
    } else {
      loadAppointments();
    }
  }, [
    isPatient,
    loadPatientRegistration,
    loadAppointments
  ]);

  useEffect(() => {
    if (!formOpen) return;

    if (isPatient) {
      loadPatientDoctors(hospitalId);
    } else {
      loadStaffOptions();
    }
  }, [
    formOpen,
    isPatient,
    hospitalId,
    loadPatientDoctors,
    loadStaffOptions
  ]);

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const resetForm = () => {
    setForm(INITIAL_APPOINTMENT_FORM);
  };

  /* ---------------------------------------------------------
     DOCTOR / ADMIN APPOINTMENT ACTIONS
  --------------------------------------------------------- */

  const handleAppointmentAction = async (appointment, action) => {
    if (!appointment?.id) {
      setActionError("The appointment ID is missing.");
      return;
    }

    if (!canManageAppointments) {
      setActionError(
        "You do not have permission to manage appointments."
      );
      return;
    }

    if (appointment.status !== "pending") {
      setActionError(
        "Only pending appointment requests can be approved or declined."
      );
      return;
    }

    const actionKey = `${appointment.id}:${action}`;

    setActionLoading(actionKey);
    setActionError("");
    setActionMessage("");

    try {
      if (action === "approve") {
        await apiRequest(
          `/api/appointments/${encodeURIComponent(
            appointment.id
          )}/approve`,
          {
            method: "PATCH",
            body: JSON.stringify({})
          }
        );

        setActionMessage(
          `Appointment ${appointment.appointment_number || appointment.id} approved successfully. The patient can now complete payment.`
        );
      } else if (action === "decline") {
        await apiRequest(
          `/api/appointments/${encodeURIComponent(
            appointment.id
          )}/status`,
          {
            method: "PATCH",
            body: JSON.stringify({
              status: "cancelled",
              cancellation_reason:
                "Appointment request declined by the hospital."
            })
          }
        );

        setActionMessage(
          `Appointment ${appointment.appointment_number || appointment.id} declined.`
        );
      }

      await loadAppointments();
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          action === "approve"
            ? "Unable to approve this appointment."
            : "Unable to decline this appointment."
        )
      );
    } finally {
      setActionLoading("");
    }
  };

  const submitAppointment = async (event) => {
    event.preventDefault();
    setFormError("");
    setPaymentMessage("");

    if (isPatient && !hospitalId) {
      setFormError(
        "Your active hospital patient record could not be identified."
      );
      return;
    }

    if (!form.appointment_date) {
      setFormError("Select an appointment date.");
      return;
    }

    if (form.appointment_date < getLocalDate()) {
      setFormError("The appointment date cannot be in the past.");
      return;
    }

    if (!form.start_time || !form.end_time) {
      setFormError(
        "Select both the appointment start time and end time."
      );
      return;
    }

    if (form.end_time <= form.start_time) {
      setFormError(
        "The appointment end time must be later than its start time."
      );
      return;
    }

    if (!form.doctor_membership_id) {
      setFormError("Please select a doctor.");
      return;
    }

    if (!form.reason.trim()) {
      setFormError("Enter the reason for your appointment.");
      return;
    }

    if (canChoosePatient && !form.patient_id) {
      setFormError("Select a patient.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        doctor_membership_id: form.doctor_membership_id,
        appointment_date: form.appointment_date,
        start_time: form.start_time,
        end_time: form.end_time,
        appointment_type: form.appointment_type,
        reason: form.reason.trim()
      };

      let bookingResponse;

      if (isPatient) {
        payload.hospital_id = hospitalId;
        payload.payment_method = form.payment_method;

        bookingResponse = await apiRequest("/api/appointments/book", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      } else {
        payload.patient_id = form.patient_id;

        bookingResponse = await apiRequest("/api/appointments", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }

      resetForm();
      setFormOpen(false);

      if (isPatient) {
        const invoice = getInvoiceFromResponse(bookingResponse);

        if (invoice?.id && form.payment_method === "mpesa") {
          setPaymentError("");
          setPaymentMessage("");
          setPaymentPhone("");
          setPendingPaymentId("");
          setPaymentPrompt({
            invoice,
            appointment:
              bookingResponse?.appointment ||
              bookingResponse?.data?.appointment ||
              null
          });
        } else if (invoice?.id) {
          setPaymentMessage(
            `Appointment request submitted. Invoice ${
              invoice.invoice_number || ""
            } has been created. You can complete payment later from Payments.`
          );
        } else {
          setPaymentMessage(
            "Appointment request submitted. Check Payments for the invoice and outstanding balance."
          );
        }
      } else {
        setPaymentMessage("Appointment successfully recorded.");
      }

      await loadAppointments(isPatient ? hospitalId : undefined);
    } catch (err) {
      setFormError(
        getErrorMessage(err, "Unable to submit the appointment.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const initiateAppointmentPayment = async (event) => {
    event.preventDefault();
    setPaymentError("");
    setPaymentMessage("");

    if (!paymentPrompt?.invoice?.id) {
      setPaymentError(
        "The invoice could not be identified. Open Payments and select the invoice there."
      );
      return;
    }

    if (!paymentPhone.trim()) {
      setPaymentError(
        "Enter the M-Pesa phone number that should receive the payment prompt."
      );
      return;
    }

    setPaymentSubmitting(true);

    try {
      let paymentId = pendingPaymentId;

      if (!paymentId) {
        const paymentResponse = await apiRequest("/api/payments/mine", {
          method: "POST",
          body: JSON.stringify({
            invoice_id: paymentPrompt.invoice.id,
            method: "mpesa"
          })
        });

        const payment = getPaymentFromResponse(paymentResponse);

        paymentId =
          payment?.id ||
          payment?.payment_id ||
          paymentResponse?.payment_id;

        if (!paymentId) {
          throw new Error(
            paymentResponse?.message ||
              "The payment record was not created or its ID was not returned."
          );
        }

        setPendingPaymentId(paymentId);
      }

      const stkResponse = await apiRequest(
        `/api/payments/mine/${encodeURIComponent(
          paymentId
        )}/mpesa/stk-push`,
        {
          method: "POST",
          body: JSON.stringify({
            phone_number: paymentPhone.trim()
          })
        }
      );

      setPaymentPrompt(null);
      setPaymentPhone("");
      setPendingPaymentId("");

      setPaymentMessage(
        stkResponse?.customer_message ||
          stkResponse?.message ||
          "M-Pesa payment prompt sent. Check your phone and enter your M-Pesa PIN to approve the payment."
      );

      await loadAppointments(hospitalId);
    } catch (err) {
      setPaymentError(
        getErrorMessage(err, "Unable to initiate the M-Pesa payment.")
      );
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const refreshAppointments = () => {
    if (isPatient) {
      loadAppointments(hospitalId);
    } else {
      loadAppointments();
    }
  };

  return (
    <section className="module-page">
      <ModuleHeader
        title="Appointments"
        description={
          isPatient
            ? "Book a consultation and manage your appointment requests."
            : isDoctor
              ? "Review patient appointment requests and manage your schedule."
              : "Schedule and manage patient appointments."
        }
        action={canCreate ? "New appointment" : null}
        onAction={() => {
          setFormError("");
          setFormOpen((value) => !value);
        }}
      />

      {isPatient && activeRegistrations.length > 1 && (
        <Field label="Registered hospital">
          <select
            value={hospitalId}
            onChange={(event) => {
              const selectedHospitalId = event.target.value;

              setHospitalId(selectedHospitalId);
              setDoctors([]);
              setFormError("");
              loadAppointments(selectedHospitalId);
            }}
          >
            {activeRegistrations.map((registration) => (
              <option
                key={registration.id || registration.hospital_id}
                value={registration.hospital_id}
              >
                {registration.hospital_name ||
                  registration.hospital?.name ||
                  registration.hospital_id}
              </option>
            ))}
          </select>
        </Field>
      )}

      {formOpen && (
        <form className="module-form" onSubmit={submitAppointment}>
          <h2>Book an appointment</h2>

          {canChoosePatient && (
            <Field label="Patient">
              <select
                name="patient_id"
                value={form.patient_id}
                onChange={updateForm}
                required
              >
                <option value="">Select patient</option>

                {patients.map((patient) => (
                  <option
                    key={patient.id || patient.profile_id}
                    value={patient.id}
                  >
                    {getPatientName(patient)}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Preferred doctor">
            <select
              name="doctor_membership_id"
              value={form.doctor_membership_id}
              onChange={updateForm}
              disabled={doctorsLoading || doctors.length === 0}
              required
            >
              <option value="">
                {doctorsLoading ? "Loading doctors..." : "Select a doctor"}
              </option>

              {doctors.map((doctor) => (
                <option
                  key={doctor.membership_id || doctor.id}
                  value={doctor.membership_id || doctor.id}
                >
                  {getDoctorName(doctor)}
                </option>
              ))}
            </select>
          </Field>

          {!doctorsLoading && doctors.length === 0 && (
            <p className="form-error">
              No active doctors are currently available.
            </p>
          )}

          <Field label="Appointment date">
            <input
              type="date"
              name="appointment_date"
              value={form.appointment_date}
              onChange={updateForm}
              min={getLocalDate()}
              required
            />
          </Field>

          <div className="module-form-grid">
            <Field label="Start time">
              <input
                type="time"
                name="start_time"
                value={form.start_time}
                onChange={updateForm}
                required
              />
            </Field>

            <Field label="End time">
              <input
                type="time"
                name="end_time"
                value={form.end_time}
                onChange={updateForm}
                required
              />
            </Field>
          </div>

          <Field label="Appointment type">
            <select
              name="appointment_type"
              value={form.appointment_type}
              onChange={updateForm}
            >
              <option value="consultation">Consultation</option>
              <option value="follow_up">Follow-up</option>
              <option value="telemedicine">Telemedicine</option>
              <option value="emergency">Emergency</option>
            </select>
          </Field>

          <Field label="Reason for appointment">
            <textarea
              name="reason"
              value={form.reason}
              onChange={updateForm}
              rows="3"
              placeholder="Describe why you need the appointment"
              required
            />
          </Field>

          {isPatient && (
            <Field label="Preferred payment method">
              <select
                name="payment_method"
                value={form.payment_method}
                onChange={updateForm}
              >
                <option value="mpesa">M-Pesa</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="bank">Bank transfer</option>
                <option value="insurance">Insurance</option>
              </select>
            </Field>
          )}

          {isPatient && (
            <p className="module-help">
              The consultation charge and any additional fees are calculated
              by the hospital and returned with your invoice. The amount
              displayed in the invoice is the amount payable.
            </p>
          )}

          {formError && <p className="form-error">{formError}</p>}

          <FormActions
            onCancel={() => {
              setFormOpen(false);
              setFormError("");
            }}
            submitting={submitting}
            submitLabel="Submit appointment request"
          />
        </form>
      )}

      {isPatient && paymentMessage && (
        <div className="module-state">{paymentMessage}</div>
      )}

      {isPatient && paymentPrompt && (
        <form
          className="module-form"
          onSubmit={initiateAppointmentPayment}
        >
          <h2>Complete appointment payment</h2>

          <p>
            Your appointment request has been submitted and an invoice has
            been generated. Review the invoice before requesting an M-Pesa
            prompt.
          </p>

          <div className="module-panel">
            <p>
              <strong>Invoice:</strong>{" "}
              {paymentPrompt.invoice.invoice_number || "New invoice"}
            </p>

            <p>
              <strong>Description:</strong>{" "}
              {paymentPrompt.invoice.description ||
                paymentPrompt.invoice.items?.[0]?.description ||
                "Appointment consultation"}
            </p>

            {Array.isArray(paymentPrompt.invoice.items) &&
              paymentPrompt.invoice.items.length > 0 && (
                <div className="module-table-wrapper">
                  <table className="module-table">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Amount</th>
                      </tr>
                    </thead>

                    <tbody>
                      {paymentPrompt.invoice.items.map((item, index) => (
                        <tr key={item.id || index}>
                          <td>
                            {item.description ||
                              item.item_name ||
                              item.name ||
                              "Invoice item"}
                          </td>
                          <td>
                            {formatCurrency(
                              item.total_amount ??
                                item.amount ??
                                item.line_total ??
                                0
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            <p>
              <strong>Total:</strong>{" "}
              {formatCurrency(
                paymentPrompt.invoice.total_amount ??
                  paymentPrompt.invoice.total ??
                  0
              )}
            </p>

            <p>
              <strong>Amount due:</strong>{" "}
              {formatCurrency(
                paymentPrompt.invoice.balance_due ??
                  paymentPrompt.invoice.total_amount ??
                  paymentPrompt.invoice.total ??
                  0
              )}
            </p>
          </div>

          <Field label="M-Pesa phone number">
            <input
              type="tel"
              value={paymentPhone}
              onChange={(event) => setPaymentPhone(event.target.value)}
              placeholder="e.g. 0712345678"
              autoComplete="tel"
              required
            />
          </Field>

          <p className="module-help">
            Use the number that should receive the STK Push. You must approve
            the payment by entering your M-Pesa PIN on your phone.
          </p>

          {paymentError && <p className="form-error">{paymentError}</p>}

          <div className="module-form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setPaymentPrompt(null);
                setPaymentPhone("");
                setPendingPaymentId("");
                setPaymentError("");
                setPaymentMessage(
                  "Appointment request submitted. Payment remains outstanding and can be completed later from Payments."
                );
              }}
              disabled={paymentSubmitting}
            >
              Pay later
            </button>

            <button
              type="submit"
              className="primary-button"
              disabled={paymentSubmitting}
            >
              {paymentSubmitting
                ? "Sending prompt..."
                : "Send M-Pesa prompt"}
            </button>
          </div>
        </form>
      )}

      {!isPatient && (
        <>
          {actionMessage && (
            <div className="module-state">{actionMessage}</div>
          )}

          {actionError && (
            <div className="module-state module-error">
              {actionError}
            </div>
          )}
        </>
      )}

      <div className="module-panel">
        <div className="module-panel-heading">
          <div>
            <h2>
              {isPatient
                ? "My appointments"
                : isDoctor
                  ? "My patient appointments"
                  : "Appointment records"}
            </h2>

            <p>
              {appointments.length} appointment
              {appointments.length === 1 ? "" : "s"}
            </p>
          </div>

          <button
            type="button"
            className="secondary-button"
            onClick={refreshAppointments}
            disabled={loading || Boolean(actionLoading)}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={refreshAppointments}
          />
        ) : (
          <DataTable
            rows={appointments}
            emptyMessage={
              isDoctor
                ? "No appointments have been assigned to you yet."
                : "No appointments have been recorded."
            }
            columns={[
              {
                key: "appointment_number",
                label: "Reference",
                render: (row) => row.appointment_number || row.id
              },
              {
                key: "patient_name",
                label: "Patient",
                render: (row) =>
                  row.patient?.full_name ||
                  row.patient_name ||
                  row.patient_id ||
                  "Not available"
              },
              {
                key: "doctor_name",
                label: "Doctor",
                render: (row) =>
                  row.doctor?.full_name ||
                  row.doctor_name ||
                  row.doctor_membership_id ||
                  "Unassigned"
              },
              {
                key: "appointment_date",
                label: "Date",
                render: (row) => formatDate(row.appointment_date)
              },
              {
                key: "start_time",
                label: "Time",
                render: (row) =>
                  row.start_time && row.end_time
                    ? `${row.start_time} - ${row.end_time}`
                    : "Not specified"
              },
              {
                key: "status",
                label: "Status",
                render: (row) => <StatusPill value={row.status} />
              },
              {
                key: "payment_status",
                label: "Payment",
                render: (row) => (
                  <StatusPill value={row.payment_status || "pending"} />
                )
              },
              ...(canManageAppointments
                ? [
                    {
                      key: "actions",
                      label: "Actions",
                      render: (row) => {
                        if (row.status !== "pending") {
                          return (
                            <span className="module-help">
                              No action required
                            </span>
                          );
                        }

                        const approving =
                          actionLoading === `${row.id}:approve`;
                        const declining =
                          actionLoading === `${row.id}:decline`;

                        const busy = approving || declining || Boolean(actionLoading);

                        return (
                          <div className="module-form-actions">
                            <button
                              type="button"
                              className="primary-button"
                              disabled={busy}
                              onClick={() =>
                                handleAppointmentAction(row, "approve")
                              }
                            >
                              {approving ? "Approving..." : "Approve"}
                            </button>

                            <button
                              type="button"
                              className="secondary-button"
                              disabled={busy}
                              onClick={() =>
                                handleAppointmentAction(row, "decline")
                              }
                            >
                              {declining ? "Declining..." : "Decline"}
                            </button>
                          </div>
                        );
                      }
                    }
                  ]
                : [])
            ]}
          />
        )}
      </div>
    </section>
  );
}

/* =========================================================
   PATIENTS MODULE
========================================================= */

export function PatientsModule() {
  const { role } = useAuth();

  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const normalizedRole = String(role || "").toLowerCase();

  const canViewPatients = [
    "doctor",
    "nurse",
    "receptionist",
    "hospital_admin",
    "hospital_administrator",
    "admin"
  ].includes(normalizedRole);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/api/patients");
      setPatients(getRows(response));
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to load registered patients.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canViewPatients) {
      loadPatients();
    } else {
      setLoading(false);
    }
  }, [canViewPatients, loadPatients]);

  const filteredPatients = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return patients;

    return patients.filter((patient) => {
      const searchableValues = [
        getPatientName(patient),
        patient.patient_number,
        patient.phone,
        patient.profile?.phone,
        patient.email,
        patient.profile?.email,
        patient.id
      ];

      return searchableValues.some((value) =>
        String(value || "").toLowerCase().includes(query)
      );
    });
  }, [patients, search]);

  if (!canViewPatients) {
    return (
      <section className="module-page">
        <ModuleHeader
          title="Patient management"
          description="Access to the registered-patients directory is restricted."
        />

        <div className="module-state">
          You do not have permission to view this directory.
        </div>
      </section>
    );
  }

  return (
    <section className="module-page">
      <ModuleHeader
        title="Patient management"
        description="View registered patients and their basic information."
      />

      <div className="module-panel">
        <div className="module-panel-heading">
          <div>
            <h2>Registered patients</h2>
            <p>
              {filteredPatients.length} patient
              {filteredPatients.length === 1 ? "" : "s"} found
            </p>
          </div>

          <button
            type="button"
            className="secondary-button"
            onClick={loadPatients}
            disabled={loading}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        <Field label="Search patients">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, patient number, phone or email"
          />
        </Field>

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={loadPatients}
          />
        ) : (
          <DataTable
            rows={filteredPatients}
            emptyMessage={
              search
                ? "No patients match your search."
                : "No patients have been registered."
            }
            columns={[
              {
                key: "patient_number",
                label: "Patient number",
                render: (row) => row.patient_number || "Not available"
              },
              {
                key: "full_name",
                label: "Patient",
                render: (row) => getPatientName(row)
              },
              {
                key: "phone",
                label: "Phone",
                render: (row) =>
                  row.phone ||
                  row.profile?.phone ||
                  "Not available"
              },
              {
                key: "email",
                label: "Email",
                render: (row) =>
                  row.email ||
                  row.profile?.email ||
                  "Not available"
              },
              {
                key: "date_of_birth",
                label: "Date of birth",
                render: (row) =>
                  formatDate(
                    row.date_of_birth ||
                      row.profile?.date_of_birth
                  )
              },
              {
                key: "gender",
                label: "Gender",
                render: (row) =>
                  row.gender ||
                  row.profile?.gender ||
                  "Not available"
              },
              {
                key: "account_status",
                label: "Account status",
                render: (row) => {
                  const status =
                    row.account_status ||
                    row.profile?.account_status ||
                    row.patient_status ||
                    row.status;

                  return <StatusPill value={status || "unknown"} />;
                }
              }
            ]}
          />
        )}
      </div>
    </section>
  );
}

/* =========================================================
   MEDICAL RECORDS MODULE
========================================================= */

const INITIAL_MEDICAL_RECORD_FORM = {
  patient_id: "",
  appointment_id: "",
  diagnosis: "",
  symptoms: "",
  treatment: "",
  notes: ""
};

export function MedicalRecordsModule() {
  const { role } = useAuth();

  const [records, setRecords] = useState([]);
  const [patients, setPatients] = useState([]);

  const [loading, setLoading] = useState(true);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(INITIAL_MEDICAL_RECORD_FORM);
  const [search, setSearch] = useState("");

  const normalizedRole = String(role || "").toLowerCase();

  const canCreate = [
    "doctor",
    "nurse",
    "hospital_admin",
    "hospital_administrator"
  ].includes(normalizedRole);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/api/medical-records");
      setRecords(getRows(response));
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to load medical records.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPatients = useCallback(async () => {
    setPatientsLoading(true);
    setFormError("");

    try {
      const response = await apiRequest("/api/patients");
      setPatients(getRows(response));
    } catch (err) {
      setPatients([]);
      setFormError(
        getErrorMessage(err, "Unable to load registered patients.")
      );
    } finally {
      setPatientsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    if (formOpen) {
      loadPatients();
    }
  }, [formOpen, loadPatients]);

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const resetForm = () => {
    setForm(INITIAL_MEDICAL_RECORD_FORM);
  };

  const submitRecord = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.patient_id || !form.diagnosis.trim()) {
      setFormError("Select a patient and enter a diagnosis.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        patient_id: form.patient_id,
        appointment_id: form.appointment_id.trim() || null,
        diagnosis: form.diagnosis.trim(),
        symptoms: form.symptoms.trim(),
        treatment: form.treatment.trim(),
        notes: form.notes.trim()
      };

      await apiRequest("/api/medical-records", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      resetForm();
      setFormOpen(false);
      await loadRecords();
    } catch (err) {
      setFormError(
        getErrorMessage(err, "Unable to save medical record.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return records;

    return records.filter((record) => {
      const searchableValues = [
        record.patient?.full_name,
        record.patient_name,
        record.patient_id,
        record.diagnosis,
        record.treatment,
        record.treatment_plan,
        record.doctor?.full_name,
        record.doctor_name
      ];

      return searchableValues.some((value) =>
        String(value || "").toLowerCase().includes(query)
      );
    });
  }, [records, search]);

  return (
    <section className="module-page">
      <ModuleHeader
        title="Medical records"
        description="Document consultations, diagnoses and treatment plans."
        action={canCreate ? "New medical record" : null}
        onAction={() => {
          setFormError("");
          setFormOpen((value) => !value);
        }}
      />

      {formOpen && canCreate && (
        <form className="module-form" onSubmit={submitRecord}>
          <h2>Record a consultation</h2>

          <Field label="Patient">
            <select
              name="patient_id"
              value={form.patient_id}
              onChange={updateForm}
              disabled={patientsLoading}
              required
            >
              <option value="">
                {patientsLoading
                  ? "Loading patients..."
                  : "Select patient"}
              </option>

              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {getPatientName(patient)}
                  {patient.patient_number
                    ? ` (${patient.patient_number})`
                    : ""}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Appointment ID (optional)">
            <input
              name="appointment_id"
              value={form.appointment_id}
              onChange={updateForm}
              placeholder="Link this record to an appointment"
            />
          </Field>

          <Field label="Diagnosis">
            <textarea
              name="diagnosis"
              value={form.diagnosis}
              onChange={updateForm}
              rows="3"
              placeholder="Enter the clinical diagnosis"
              required
            />
          </Field>

          <Field label="Symptoms and clinical findings">
            <textarea
              name="symptoms"
              value={form.symptoms}
              onChange={updateForm}
              rows="3"
              placeholder="Document symptoms, observations and examination findings"
            />
          </Field>

          <Field label="Treatment plan">
            <textarea
              name="treatment"
              value={form.treatment}
              onChange={updateForm}
              rows="3"
              placeholder="Document the treatment and care plan"
            />
          </Field>

          <Field label="Additional clinical notes">
            <textarea
              name="notes"
              value={form.notes}
              onChange={updateForm}
              rows="3"
              placeholder="Additional notes"
            />
          </Field>

          {formError && <p className="form-error">{formError}</p>}

          <FormActions
            onCancel={() => {
              setFormOpen(false);
              setFormError("");
              resetForm();
            }}
            submitting={submitting}
            submitLabel="Save medical record"
          />
        </form>
      )}

      <div className="module-panel">
        <div className="module-panel-heading">
          <div>
            <h2>Medical record history</h2>
            <p>
              {filteredRecords.length} record
              {filteredRecords.length === 1 ? "" : "s"} found
            </p>
          </div>

          <button
            type="button"
            className="secondary-button"
            onClick={loadRecords}
            disabled={loading}
          >
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>

        <Field label="Search medical records">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by patient, diagnosis or treatment"
          />
        </Field>

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={loadRecords}
          />
        ) : (
          <DataTable
            rows={filteredRecords}
            emptyMessage={
              search
                ? "No medical records match your search."
                : "No medical records are available."
            }
            columns={[
              {
                key: "patient_name",
                label: "Patient",
                render: (row) =>
                  row.patient?.full_name ||
                  row.patient_name ||
                  row.patient_id ||
                  "Not available"
              },
              {
                key: "diagnosis",
                label: "Diagnosis",
                render: (row) => row.diagnosis || "Not recorded"
              },
              {
                key: "treatment",
                label: "Treatment",
                render: (row) =>
                  row.treatment ||
                  row.treatment_plan ||
                  "Not available"
              },
              {
                key: "created_at",
                label: "Recorded",
                render: (row) => formatDate(row.created_at)
              },
              {
                key: "doctor_name",
                label: "Recorded by",
                render: (row) =>
                  row.doctor?.full_name ||
                  row.doctor_name ||
                  row.recorded_by ||
                  "Not available"
              }
            ]}
          />
        )}
      </div>
    </section>
  );
}
