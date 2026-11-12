
const INITIAL_MEDICAL_RECORD_FORM = {
  patient_id: "",
  appointment_id: "",
  record_type: "consultation",
  chief_complaint: "",
  symptoms: "",
  examination_findings: "",
  diagnosis: "",
  assessment: "",
  treatment_plan: "",
  clinical_notes: "",
  follow_up_date: ""
};

export function MedicalRecordsModule() {
  const { role, membership } = useAuth();

  const [records, setRecords] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState("");
  const [form, setForm] = useState(INITIAL_MEDICAL_RECORD_FORM);
  const [search, setSearch] = useState("");

  const normalizedRole = String(role || "").trim().toLowerCase();
  const doctorMembershipId =
    membership?.id ||
    membership?.membership_id ||
    membership?.hospital_membership_id ||
    "";

  // The backend validates that the supplied membership is an active
  // doctor membership belonging to this hospital.
  const canCreate = normalizedRole === "doctor";
  const canFinalize = normalizedRole === "doctor";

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
    if (formOpen && !editingRecordId) {
      loadPatients();
    }
  }, [formOpen, editingRecordId, loadPatients]);

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const resetForm = () => {
    setEditingRecordId("");
    setForm(INITIAL_MEDICAL_RECORD_FORM);
  };

  const openNewRecordForm = () => {
    setActionError("");
    setFormError("");
    resetForm();
    setFormOpen(true);
  };

  const openDraftForEditing = (record) => {
    if (!record?.id || record.record_status !== "draft") return;

    setActionError("");
    setFormError("");
    setEditingRecordId(record.id);
    setForm({
      patient_id: record.patient_id || "",
      appointment_id: record.appointment_id || "",
      record_type: record.record_type || "consultation",
      chief_complaint: record.chief_complaint || "",
      symptoms: record.symptoms || "",
      examination_findings: record.examination_findings || "",
      diagnosis: record.diagnosis || "",
      assessment: record.assessment || "",
      treatment_plan: record.treatment_plan || "",
      clinical_notes: record.clinical_notes || "",
      follow_up_date: record.follow_up_date || ""
    });
    setFormOpen(true);
  };

  const submitRecord = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!doctorMembershipId) {
      setFormError(
        "Your active doctor membership could not be identified. Refresh your session and try again."
      );
      return;
    }

    if (
      !form.diagnosis.trim() ||
      !form.assessment.trim() ||
      !form.treatment_plan.trim()
    ) {
      setFormError(
        "Enter the diagnosis, clinical assessment and treatment plan before saving."
      );
      return;
    }

    if (!editingRecordId && !form.patient_id) {
      setFormError("Select a patient before creating a medical record.");
      return;
    }

    setSubmitting(true);

    try {
      const clinicalFields = {
        record_type: form.record_type,
        chief_complaint: form.chief_complaint.trim() || null,
        symptoms: form.symptoms.trim() || null,
        examination_findings: form.examination_findings.trim() || null,
        diagnosis: form.diagnosis.trim(),
        assessment: form.assessment.trim(),
        treatment_plan: form.treatment_plan.trim(),
        clinical_notes: form.clinical_notes.trim() || null,
        follow_up_date: form.follow_up_date || null
      };

      if (editingRecordId) {
        // The backend permits editing only clinical fields on a draft.
        await apiRequest(
          `/api/medical-records/${encodeURIComponent(editingRecordId)}`,
          {
            method: "PATCH",
            body: clinicalFields
          }
        );
      } else {
        await apiRequest("/api/medical-records", {
          method: "POST",
          body: {
            ...clinicalFields,
            patient_id: form.patient_id,
            appointment_id: form.appointment_id.trim() || null,
            doctor_membership_id: doctorMembershipId
          }
        });
      }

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

  const finalizeRecord = async (record) => {
    if (!record?.id || record.record_status !== "draft") return;

    if (
      !record.assessment?.trim() ||
      !record.treatment_plan?.trim()
    ) {
      setActionError(
        "This draft needs a clinical assessment and treatment plan before it can be finalized. Edit the draft and complete both fields."
      );
      return;
    }

    const confirmed = window.confirm(
      `Finalize medical record ${record.record_number || record.id}? Finalized records become read-only.`
    );

    if (!confirmed) return;

    setActionError("");

    try {
      await apiRequest(
        `/api/medical-records/${encodeURIComponent(record.id)}/finalize`,
        {
          method: "POST",
          body: {}
        }
      );

      await loadRecords();
    } catch (err) {
      setActionError(
        getErrorMessage(err, "Unable to finalize medical record.")
      );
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
        record.record_number,
        record.diagnosis,
        record.assessment,
        record.treatment_plan,
        record.doctor?.full_name,
        record.doctor_name,
        record.record_status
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
        description="Document consultations, diagnoses and treatment plans. Save drafts, review them, then finalize completed records."
        action={canCreate ? "New medical record" : null}
        onAction={openNewRecordForm}
      />

      {actionError && (
        <div className="module-state module-error">
          {actionError}
        </div>
      )}

      {formOpen && canCreate && (
        <form className="module-form" onSubmit={submitRecord}>
          <h2>
            {editingRecordId ? "Edit draft medical record" : "Record a consultation"}
          </h2>

          {!doctorMembershipId && (
            <p className="form-error">
              Your active doctor membership is unavailable. Refresh your session before saving.
            </p>
          )}

          {!editingRecordId && (
            <Field label="Patient">
              <select
                name="patient_id"
                value={form.patient_id}
                onChange={updateForm}
                disabled={patientsLoading}
                required
              >
                <option value="">
                  {patientsLoading ? "Loading patients..." : "Select patient"}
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
          )}

          {!editingRecordId && (
            <Field label="Appointment ID (optional)">
              <input
                name="appointment_id"
                value={form.appointment_id}
                onChange={updateForm}
                placeholder="Enter the appointment ID to link this record"
              />
              <small>
                Prescriptions can only be created from finalized records linked to an appointment.
              </small>
            </Field>
          )}

          {editingRecordId && (
            <p className="module-help">
              Patient and appointment links cannot be changed while editing an existing draft.
            </p>
          )}

          <Field label="Record type">
            <select
              name="record_type"
              value={form.record_type}
              onChange={updateForm}
              required
            >
              {[
                ["consultation", "Consultation"],
                ["follow_up", "Follow-up"],
                ["emergency", "Emergency"],
                ["progress", "Progress note"],
                ["discharge", "Discharge"]
              ].map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Field>

          <Field label="Chief complaint">
            <textarea
              name="chief_complaint"
              value={form.chief_complaint}
              onChange={updateForm}
              rows="2"
              placeholder="What brought the patient in?"
            />
          </Field>

          <Field label="Symptoms">
            <textarea
              name="symptoms"
              value={form.symptoms}
              onChange={updateForm}
              rows="3"
              placeholder="Document reported symptoms and their duration"
            />
          </Field>

          <Field label="Examination findings">
            <textarea
              name="examination_findings"
              value={form.examination_findings}
              onChange={updateForm}
              rows="3"
              placeholder="Record relevant examination findings and observations"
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

          <Field label="Clinical assessment">
            <textarea
              name="assessment"
              value={form.assessment}
              onChange={updateForm}
              rows="3"
              placeholder="Enter the clinical assessment. Required before finalizing."
              required
            />
          </Field>

          <Field label="Treatment plan">
            <textarea
              name="treatment_plan"
              value={form.treatment_plan}
              onChange={updateForm}
              rows="3"
              placeholder="Document the treatment and care plan. Required before finalizing."
              required
            />
          </Field>

          <Field label="Additional clinical notes">
            <textarea
              name="clinical_notes"
              value={form.clinical_notes}
              onChange={updateForm}
              rows="3"
              placeholder="Additional clinical notes"
            />
          </Field>

          <Field label="Follow-up date">
            <input
              type="date"
              name="follow_up_date"
              min={getLocalDate()}
              value={form.follow_up_date}
              onChange={updateForm}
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
            submitLabel={editingRecordId ? "Save draft changes" : "Save medical record"}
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
                key: "treatment_plan",
                label: "Treatment plan",
                render: (row) =>
                  row.treatment_plan ||
                  "Not recorded"
              },
              {
                key: "record_status",
                label: "Status",
                render: (row) => <StatusPill value={row.record_status || "draft"} />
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
              },
              {
                key: "actions",
                label: "Actions",
                render: (row) => {
                  if (!canFinalize || row.record_status !== "draft") {
                    return row.record_status === "finalized"
                      ? "Finalized"
                      : "—";
                  }

                  return (
                    <div className="table-actions">
                      <button
                        type="button"
                        className="secondary-button small-button"
                        onClick={() => openDraftForEditing(row)}
                      >
                        Edit draft
                      </button>
                      <button
                        type="button"
                        className="primary-button small-button"
                        onClick={() => finalizeRecord(row)}
                      >
                        Finalize
                      </button>
                    </div>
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
