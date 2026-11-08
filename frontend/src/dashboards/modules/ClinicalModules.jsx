
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

/*
 * Handles different response formats returned by the backend.
 */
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
    if (Array.isArray(response?.[key])) {
      return response[key];
    }
  }

  return [];
}

function formatDate(value) {
  if (!value) return "Not specified";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString();
}

function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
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
        <button
          type="button"
          className="secondary-button"
          onClick={onRetry}
        >
          Try again
        </button>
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

/* =========================================================
   APPOINTMENTS MODULE
   ========================================================= */

export function AppointmentsModule() {
  const { role, membership } = useAuth();

  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [hospitalId, setHospitalId] = useState(
    membership?.hospital_id ||
    membership?.hospital?.id ||
    ""
  );

  const [loading, setLoading] = useState(true);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentPrompt, setPaymentPrompt] = useState(null);
  const [paymentPhone, setPaymentPhone] = useState("");
  const [pendingPaymentId, setPendingPaymentId] = useState("");
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");

  const isPatient = role === "patient";

  const canCreate = [
    "patient",
    "doctor",
    "nurse",
    "receptionist",
    "hospital_admin"
  ].includes(role);

  const staffHospitalId =
    membership?.hospital_id ||
    membership?.hospital?.id ||
    "";

  const [form, setForm] = useState({
    patient_id: "",
    doctor_membership_id: "",
    appointment_date: "",
    start_time: "",
    end_time: "",
    appointment_type: "consultation",
    reason: "",
    payment_method: "mpesa"
  });

  /*
   * Load appointments.
   *
   * Patients can only retrieve their own appointments.
   * Staff use the hospital appointment directory.
   */
  const loadAppointments = useCallback(async (selectedHospitalId) => {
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
        response = await apiRequest("/api/appointments");
      }

      setAppointments(getRows(response));
    } catch (err) {
      setError(err.message || "Unable to load appointments.");
    } finally {
      setLoading(false);
    }
  }, [isPatient]);

  /*
   * Retrieve the authenticated patient's active hospital records.
   *
   * The backend derives the profile ID from the access token.
   * This supports patients linked to more than one hospital and
   * does not depend on a separate registration-request row.
   */
  const loadPatientRegistration = useCallback(async () => {
    setError("");

    try {
      const response = await apiRequest("/api/patients/mine");
      const activeRegistrations = getRows(response).filter(
        (item) =>
          item.hospital_id &&
          String(item.patient_status || "").toLowerCase() === "active"
      );

      setRegistrations(activeRegistrations);

      if (!activeRegistrations.length) {
        setHospitalId("");
        setAppointments([]);
        setError(
          "You do not have an active hospital patient record yet. Complete hospital registration before booking an appointment."
        );
        setLoading(false);
        return;
      }

      const selectedHospitalId =
        activeRegistrations.find(
          (item) => item.hospital_id === hospitalId
        )?.hospital_id || activeRegistrations[0].hospital_id;

      setHospitalId(selectedHospitalId);

      await loadAppointments(selectedHospitalId);
    } catch (err) {
      setError(
        err.message ||
          "Unable to retrieve your active hospital registrations."
      );
      setLoading(false);
    }
  }, [hospitalId, loadAppointments]);

  /*
   * Retrieve doctors for a specific hospital.
   *
   * The backend expects hospital membership IDs,
   * not profile IDs.
   */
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

      const rows = getRows(response);

      setDoctors(rows);

      if (!rows.length) {
        setFormError(
          "No active doctors are currently available at this hospital."
        );
      }
    } catch (err) {
      setDoctors([]);

      setFormError(
        err.message || "Unable to load the hospital's doctors."
      );
    } finally {
      setDoctorsLoading(false);
    }
  }, []);

  /*
   * Staff appointment options.
   *
   * Both requests are made independently so that a
   * failed patient request does not hide the doctor error.
   */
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
          setFormError(
            "No active doctors are currently available."
          );
        }
      })
      .catch((err) => {
        setDoctors([]);

        setFormError(
          err.message || "Unable to load hospital doctors."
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
          err.message || "Unable to load registered patients."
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
    setForm({
      patient_id: "",
      doctor_membership_id: "",
      appointment_date: "",
      start_time: "",
      end_time: "",
      appointment_type: "consultation",
      reason: "",
      payment_method: "mpesa"
    });
  };

  /*
   * Submit an appointment request.
   *
   * Patient requests derive patient_id from the authenticated
   * account on the backend. It is never supplied by the client.
   */
  const submitAppointment = async (event) => {
    event.preventDefault();
    setFormError("");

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

    if (!isPatient && !form.patient_id) {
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

      let bookingResponse = null;

      if (isPatient) {
        payload.hospital_id = hospitalId;
        payload.payment_method = form.payment_method;

        bookingResponse = await apiRequest("/api/appointments/book", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      } else {
        payload.patient_id = form.patient_id;

        await apiRequest("/api/appointments", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }

      resetForm();
      setFormOpen(false);

      if (isPatient) {
        const invoice =
          bookingResponse?.invoice ||
          bookingResponse?.data?.invoice ||
          bookingResponse?.appointment?.invoice ||
          bookingResponse?.data?.appointment?.invoice ||
          null;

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
            `Appointment booked. Invoice ${invoice.invoice_number || ""} has been created. You can pay it later from Payments.`
          );
        } else {
          setPaymentMessage(
            "Appointment request submitted. Your invoice details were not included in the booking response. Check Payments for the amount due."
          );
        }
      }

      await loadAppointments(
        isPatient ? hospitalId : undefined
      );
    } catch (err) {
      setFormError(
        err.message || "Unable to submit the appointment."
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
      setPaymentError("The invoice could not be identified. Open Payments and select the invoice there.");
      return;
    }

    if (!paymentPhone.trim()) {
      setPaymentError("Enter the M-Pesa phone number that should receive the payment prompt.");
      return;
    }

    setPaymentSubmitting(true);

    try {
      // The backend reads the outstanding invoice balance.
      // Deliberately do not send an amount from the browser.
      let paymentId = pendingPaymentId;

      if (!paymentId) {
        const paymentResponse = await apiRequest("/api/payments/mine", {
          method: "POST",
          body: JSON.stringify({
            invoice_id: paymentPrompt.invoice.id,
            method: "mpesa"
          })
        });

        const payment =
          paymentResponse?.payment ||
          paymentResponse?.data?.payment ||
          paymentResponse?.data ||
          paymentResponse;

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

        // Keep the same payment record if the STK request needs retrying.
        setPendingPaymentId(paymentId);
      }

      const stkResponse = await apiRequest(
        `/api/payments/mine/${encodeURIComponent(paymentId)}/mpesa/stk-push`,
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
        "M-Pesa payment prompt sent. Check the phone and enter your M-Pesa PIN to approve the payment."
      );

      await loadAppointments(hospitalId);
    } catch (err) {
      setPaymentError(
        err.message || "Unable to initiate the M-Pesa payment."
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
            : "Schedule and manage patient appointments."
        }
        action={canCreate ? "New appointment" : null}
        onAction={() => {
          setFormError("");
          setFormOpen((value) => !value);
        }}
      />

      {isPatient && registrations.length > 1 && (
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
            {registrations.map((registration) => (
              <option
                key={registration.id}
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
        <form
          className="module-form"
          onSubmit={submitAppointment}
        >
          <h2>Book an appointment</h2>

          {!isPatient && (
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
                    key={patient.id}
                    value={patient.id}
                  >
                    {patient.full_name ||
                      patient.name ||
                      patient.profile?.full_name ||
                      "Unnamed patient"}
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
                {doctorsLoading
                  ? "Loading doctors..."
                  : "Select a doctor"}
              </option>

              {doctors.map((doctor) => (
                <option
                  key={doctor.membership_id}
                  value={doctor.membership_id}
                >
                  {doctor.full_name || "Doctor"}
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

          {formError && (
            <p className="form-error">{formError}</p>
          )}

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
        <div className="module-state">
          {paymentMessage}
        </div>
      )}

      {isPatient && paymentPrompt && (
        <form
          className="module-form"
          onSubmit={initiateAppointmentPayment}
        >
          <h2>Complete appointment payment</h2>
          <p>
            Your appointment has been booked and an invoice has been generated.
            Confirm the amount below before requesting an M-Pesa prompt.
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
                "Appointment service"}
            </p>
            <p>
              <strong>Amount due:</strong>{" "}
              KES{" "}
              {Number(
                paymentPrompt.invoice.balance_due ??
                paymentPrompt.invoice.total_amount ??
                0
              ).toLocaleString("en-KE", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })}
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
            Use the number that should receive the STK Push. You will approve
            the payment by entering your M-Pesa PIN on your phone.
          </p>

          {paymentError && (
            <p className="form-error">{paymentError}</p>
          )}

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
                  "Appointment booked. Payment has been left pending and can be completed later from Payments."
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

      <div className="module-panel">
        <div className="module-panel-heading">
          <h2>
            {isPatient
              ? "My appointments"
              : "Appointment records"}
          </h2>

          <button
            type="button"
            className="secondary-button"
            onClick={refreshAppointments}
          >
            Refresh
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
            emptyMessage="No appointments have been recorded."
            columns={[
              {
                key: "appointment_number",
                label: "Reference",
                render: (row) =>
                  row.appointment_number || row.id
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
                render: (row) =>
                  formatDate(row.appointment_date)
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
                render: (row) => (
                  <span className="status-pill">
                    {(row.status || "pending").replaceAll("_", " ")}
                  </span>
                )
              },
              {
                key: "payment_status",
                label: "Payment",
                render: (row) => (
                  <span className="status-pill">
                    {(row.payment_status || "pending").replaceAll("_", " ")}
                  </span>
                )
              }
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

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/api/patients");
      setPatients(getRows(response));
    } catch (err) {
      setError(
        err.message || "Unable to load registered patients."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const canViewPatients = [
    "doctor",
    "nurse",
    "receptionist",
    "hospital_admin",
    "hospital_administrator",
    "admin"
  ].includes(role);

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
              {patients.length} patient
              {patients.length === 1 ? "" : "s"} found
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

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={loadPatients}
          />
        ) : (
          <DataTable
            rows={patients}
            emptyMessage="No patients have been registered."
            columns={[
              {
                key: "patient_number",
                label: "Patient number",
                render: (row) =>
                  row.patient_number || "Not available"
              },
              {
                key: "full_name",
                label: "Patient",
                render: (row) =>
                  row.full_name ||
                  row.patient_name ||
                  row.name ||
                  row.profile?.full_name ||
                  "Name not available"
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
                  row.date_of_birth ||
                  row.profile?.date_of_birth ||
                  "Not available"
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

                  return (
                    <span className="status-pill">
                      {status
                        ? String(status).replaceAll("_", " ")
                        : "Not available"}
                    </span>
                  );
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

export function MedicalRecordsModule() {
  const { role } = useAuth();

  const [records, setRecords] = useState([]);
  const [patients, setPatients] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentPrompt, setPaymentPrompt] = useState(null);
  const [paymentPhone, setPaymentPhone] = useState("");
  const [pendingPaymentId, setPendingPaymentId] = useState("");
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    patient_id: "",
    appointment_id: "",
    diagnosis: "",
    symptoms: "",
    treatment: "",
    notes: ""
  });

  const canCreate = [
    "doctor",
    "nurse",
    "hospital_admin"
  ].includes(role);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/api/medical-records");
      setRecords(getRows(response));
    } catch (err) {
      setError(
        err.message || "Unable to load medical records."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPatients = useCallback(async () => {
    try {
      const response = await apiRequest("/api/patients");
      setPatients(getRows(response));
    } catch {
      setPatients([]);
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
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const submitRecord = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.patient_id || !form.diagnosis.trim()) {
      setFormError(
        "Select a patient and enter a diagnosis."
      );
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest("/api/medical-records", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          diagnosis: form.diagnosis.trim(),
          symptoms: form.symptoms.trim(),
          treatment: form.treatment.trim(),
          notes: form.notes.trim()
        })
      });

      setForm({
        patient_id: "",
        appointment_id: "",
        diagnosis: "",
        symptoms: "",
        treatment: "",
        notes: ""
      });

      setFormOpen(false);
      await loadRecords();
    } catch (err) {
      setFormError(
        err.message || "Unable to save medical record."
      );
    } finally {
      setSubmitting(false);
    }
  };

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

      {formOpen && (
        <form
          className="module-form"
          onSubmit={submitRecord}
        >
          <h2>Record a consultation</h2>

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
                  value={patient.id || patient.profile_id}
                >
                  {patient.full_name ||
                    patient.name ||
                    patient.profile?.full_name ||
                    "Unnamed patient"}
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
              required
            />
          </Field>

          <Field label="Symptoms and clinical findings">
            <textarea
              name="symptoms"
              value={form.symptoms}
              onChange={updateForm}
              rows="3"
            />
          </Field>

          <Field label="Treatment plan">
            <textarea
              name="treatment"
              value={form.treatment}
              onChange={updateForm}
              rows="3"
            />
          </Field>

          <Field label="Additional clinical notes">
            <textarea
              name="notes"
              value={form.notes}
              onChange={updateForm}
              rows="3"
            />
          </Field>

          {formError && (
            <p className="form-error">{formError}</p>
          )}

          <FormActions
            onCancel={() => {
              setFormOpen(false);
              setFormError("");
            }}
            submitting={submitting}
            submitLabel="Save medical record"
          />
        </form>
      )}

      <div className="module-panel">
        <div className="module-panel-heading">
          <h2>Medical record history</h2>

          <button
            type="button"
            className="secondary-button"
            onClick={loadRecords}
          >
            Refresh
          </button>
        </div>

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={loadRecords}
          />
        ) : (
          <DataTable
            rows={records}
            emptyMessage="No medical records are available."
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
                label: "Diagnosis"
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
                render: (row) =>
                  formatDate(row.created_at)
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
