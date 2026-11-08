
export function AppointmentsModule() {
  const { role } = useAuth();

  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [hospitalId, setHospitalId] = useState("");

  const [loading, setLoading] = useState(true);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isPatient = role === "patient";

  const canCreate = [
    "patient",
    "doctor",
    "nurse",
    "receptionist",
    "hospital_admin"
  ].includes(role);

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

  // -------------------------------------------------------
  // LOAD APPOINTMENTS
  // -------------------------------------------------------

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
      setError(
        err.message || "Unable to load appointments."
      );
    } finally {
      setLoading(false);
    }
  }, [isPatient]);

  // -------------------------------------------------------
  // LOAD PATIENT'S APPROVED HOSPITAL REGISTRATIONS
  // -------------------------------------------------------

  const loadPatientRegistration = useCallback(async () => {
    setError("");

    try {
      const response = await apiRequest(
        "/api/patient-registration/requests"
      );

      const rows = getRows(response);

      const approved = rows.filter(
        (item) =>
          String(item.status || "").toLowerCase() === "approved" &&
          item.hospital_id
      );

      setRegistrations(approved);

      if (!approved.length) {
        setHospitalId("");
        setAppointments([]);

        setError(
          "You do not have an approved hospital registration yet. Your hospital must approve your registration before you can book an appointment."
        );

        return;
      }

      const selectedHospitalId = approved[0].hospital_id;

      setHospitalId(selectedHospitalId);

      await loadAppointments(selectedHospitalId);
    } catch (err) {
      setError(
        err.message ||
        "Unable to retrieve your hospital registrations."
      );
    }
  }, [loadAppointments]);

  // -------------------------------------------------------
  // LOAD DOCTORS FOR PATIENT BOOKING
  // -------------------------------------------------------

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

  // -------------------------------------------------------
  // LOAD OPTIONS FOR STAFF BOOKING
  // -------------------------------------------------------

  const loadStaffOptions = useCallback(async () => {
    setDoctorsLoading(true);
    setFormError("");

    try {
      const [doctorResponse, patientResponse] = await Promise.all([
        apiRequest("/api/staff/doctors"),
        apiRequest("/api/patients")
      ]);

      setDoctors(getRows(doctorResponse));
      setPatients(getRows(patientResponse));
    } catch (err) {
      setFormError(
        err.message || "Unable to load appointment options."
      );
    } finally {
      setDoctorsLoading(false);
    }
  }, []);

  // -------------------------------------------------------
  // INITIAL LOAD
  // -------------------------------------------------------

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

  // -------------------------------------------------------
  // LOAD FORM OPTIONS WHEN OPENED
  // -------------------------------------------------------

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

  // -------------------------------------------------------
  // FORM HANDLING
  // -------------------------------------------------------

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

  // -------------------------------------------------------
  // SUBMIT APPOINTMENT
  // -------------------------------------------------------

  const submitAppointment = async (event) => {
    event.preventDefault();
    setFormError("");

    if (isPatient && !hospitalId) {
      setFormError(
        "Your approved hospital registration could not be identified."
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
        reason: form.reason.trim(),
        payment_method: form.payment_method
      };

      if (isPatient) {
        // The backend resolves the patient record
        // from the authenticated profile.
        payload.hospital_id = hospitalId;

        await apiRequest("/api/appointments/book", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      } else {
        // Staff booking uses the selected hospital patient.
        payload.patient_id = form.patient_id;

        await apiRequest("/api/appointments", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }

      resetForm();
      setFormOpen(false);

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

  // -------------------------------------------------------
  // REFRESH
  // -------------------------------------------------------

  const refreshAppointments = () => {
    if (isPatient) {
      loadAppointments(hospitalId);
    } else {
      loadAppointments();
    }
  };

  // -------------------------------------------------------
  // USER INTERFACE
  // -------------------------------------------------------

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

      {/* HOSPITAL SELECTION FOR PATIENTS */}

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

      {/* APPOINTMENT FORM */}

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
              min={new Date().toLocaleDateString("en-CA")}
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
              <option value="consultation">
                Consultation
              </option>

              <option value="follow_up">
                Follow-up
              </option>

              <option value="telemedicine">
                Telemedicine
              </option>

              <option value="emergency">
                Emergency
              </option>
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
            <p className="form-error">
              {formError}
            </p>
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

      {/* APPOINTMENT RECORDS */}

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
