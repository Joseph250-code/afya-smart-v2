
export function PrescriptionsModule() {
  const { role, membership } = useAuth();
  const normalizedRole = normalizedStatus(role);

  const prescriptionsResource = useRemoteList(ENDPOINTS.prescriptions, ["prescriptions"]);
  const recordsResource = useRemoteList(ENDPOINTS.medicalRecords, ["medical_records"]);

  const { data: prescriptions, loading, error, load } = prescriptionsResource;
  const {
    data: medicalRecords,
    loading: recordsLoading,
    error: recordsError,
    load: loadMedicalRecords
  } = recordsResource;

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [form, setForm] = useState({
    medical_record_id: "",
    clinical_instructions: "",
    valid_until: ""
  });
  const [items, setItems] = useState([emptyMedicine()]);

  const doctorMembershipId =
    membership?.id ||
    membership?.membership_id ||
    membership?.hospital_membership_id ||
    "";

  const canCreate = normalizedRole === "doctor";
  // Administrative staff may view records, but prescribing and issuing
  // medication orders remain doctor-only clinical actions.
  const canManage = canCreate;

  // PrescriptionService requires the medical record to be finalized
  // and linked to an appointment. Exclude records that cannot pass that
  // backend validation instead of presenting them as selectable options.
  const finalizedRecords = useMemo(
    () => medicalRecords.filter((record) =>
      normalizedStatus(record.record_status || record.status) === "finalized"
    ),
    [medicalRecords]
  );

  const prescribableRecords = useMemo(
    () => finalizedRecords.filter((record) => Boolean(record.appointment_id)),
    [finalizedRecords]
  );

  const selectedRecord = prescribableRecords.find(
    (record) => String(record.id) === String(form.medical_record_id)
  );

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const updateItem = (index, event) => {
    setItems((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [event.target.name]: event.target.value } : item
    ));
  };

  const submitPrescription = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!doctorMembershipId) {
      setFormError("Your active hospital membership could not be identified. Refresh your session or contact the hospital administrator.");
      return;
    }
    if (!selectedRecord) {
      setFormError("Select a finalized medical record linked to an appointment before creating a prescription.");
      return;
    }
    if (!selectedRecord.patient_id) {
      setFormError("The selected medical record does not contain a patient reference.");
      return;
    }
    if (!selectedRecord.appointment_id) {
      setFormError("The selected medical record must be linked to an appointment.");
      return;
    }
    if (items.some((item) =>
      !item.medicine_name.trim() ||
      !item.dosage.trim() ||
      !item.frequency.trim() ||
      !Number.isInteger(Number(item.duration_days)) ||
      Number(item.duration_days) <= 0 ||
      !Number.isFinite(Number(item.quantity)) ||
      Number(item.quantity) <= 0
    )) {
      setFormError("Complete the medicine name, dosage, frequency, valid duration and quantity for every medicine.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(ENDPOINTS.prescriptions, {
        method: "POST",
        body: {
          patient_id: selectedRecord.patient_id,
          medical_record_id: form.medical_record_id,
          doctor_membership_id: doctorMembershipId,
          clinical_instructions: form.clinical_instructions.trim() || null,
          valid_until: form.valid_until || null,
          items: items.map((item) => ({
            medicine_name: item.medicine_name.trim(),
            strength: item.strength.trim() || null,
            dosage: item.dosage.trim(),
            route: item.route,
            frequency: item.frequency.trim(),
            duration_days: Number(item.duration_days),
            quantity: Number(item.quantity),
            instructions: item.instructions.trim() || null
          }))
        }
      });

      setForm({ medical_record_id: "", clinical_instructions: "", valid_until: "" });
      setItems([emptyMedicine()]);
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(getError(err, "Unable to create prescription."));
    } finally {
      setSubmitting(false);
    }
  };

  const changePrescriptionStatus = async (prescription, action) => {
    if (!prescription?.id) return;
    setActionError("");

    if (action === "issue") {
      if (!window.confirm(`Issue prescription ${prescription.prescription_number || prescription.id}? It will become available to the pharmacy.`)) return;
    }

    let reason;
    if (action === "cancel") {
      reason = window.prompt("Enter the reason for cancelling this prescription:");
      if (!reason?.trim()) return;
    }

    try {
      await apiRequest(`${ENDPOINTS.prescriptions}/${encodeURIComponent(prescription.id)}/${action}`, {
        method: "POST",
        ...(reason ? { body: { reason: reason.trim() } } : {})
      });
      await load();
    } catch (err) {
      setActionError(getError(err, `Unable to ${action} prescription.`));
    }
  };

  return (
    <section className="module-page">
      <Header
        title="Prescriptions"
        description="Create prescriptions from finalized medical records linked to appointments, issue them and track their pharmacy status."
        action={canCreate ? "New prescription" : null}
        onAction={() => {
          setFormError("");
          setFormOpen((value) => !value);
          loadMedicalRecords();
        }}
      />

      {formOpen && canCreate && (
        <form className="module-form" onSubmit={submitPrescription}>
          <h2>Create prescription</h2>

          <Field label="Finalized medical record">
            <select name="medical_record_id" value={form.medical_record_id} onChange={updateForm} required disabled={recordsLoading}>
              <option value="">{recordsLoading ? "Loading medical records..." : "Select finalized medical record"}</option>
              {prescribableRecords.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.record_number || record.id} | {patientLabel(record)} | {dateLabel(record.created_at)}
                </option>
              ))}
            </select>
          </Field>

          {recordsError && <p className="form-error">{recordsError}</p>}

          {!recordsLoading && finalizedRecords.length === 0 && (
            <p className="module-state">
              No finalized medical records are available. Complete and finalize a medical record before prescribing.
            </p>
          )}

          {!recordsLoading && finalizedRecords.length > 0 && prescribableRecords.length === 0 && (
            <p className="module-state">
              Finalized medical records exist, but none is linked to an appointment. Prescriptions require a finalized record linked to the patient's appointment.
            </p>
          )}

          {selectedRecord && (
            <div className="module-nested-form">
              <p><strong>Patient:</strong> {patientLabel(selectedRecord)}</p>
              <p><strong>Medical record:</strong> {selectedRecord.record_number || selectedRecord.id}</p>
              <p><strong>Appointment:</strong> {selectedRecord.appointment_id}</p>
            </div>
          )}

          <Field label="Clinical instructions">
            <textarea name="clinical_instructions" value={form.clinical_instructions} onChange={updateForm} rows="3" placeholder="Additional instructions for the pharmacy or patient" />
          </Field>

          <Field label="Prescription valid until">
            <input type="date" name="valid_until" value={form.valid_until} min={localDate()} onChange={updateForm} />
          </Field>

          <div className="module-panel-heading">
            <h2>Prescribed medicines</h2>
            <button type="button" className="secondary-button" onClick={() => setItems((current) => [...current, emptyMedicine()])}>Add medicine</button>
          </div>

          {items.map((item, index) => (
            <div className="module-nested-form" key={index}>
              <div className="module-panel-heading">
                <h3>Medicine {index + 1}</h3>
                {items.length > 1 && (
                  <button type="button" className="text-button danger-text" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
                )}
              </div>
              <div className="module-form-grid">
                <Field label="Medicine name"><input name="medicine_name" value={item.medicine_name} onChange={(event) => updateItem(index, event)} required /></Field>
                <Field label="Strength"><input name="strength" value={item.strength} onChange={(event) => updateItem(index, event)} placeholder="e.g. 500 mg" /></Field>
                <Field label="Dosage"><input name="dosage" value={item.dosage} onChange={(event) => updateItem(index, event)} placeholder="e.g. 1 tablet" required /></Field>
                <Field label="Route">
                  <select name="route" value={item.route} onChange={(event) => updateItem(index, event)}>
                    {["oral", "topical", "intravenous", "intramuscular", "subcutaneous", "inhalation", "ophthalmic", "otic", "rectal", "other"].map((route) => <option key={route} value={route}>{statusLabel(route)}</option>)}
                  </select>
                </Field>
                <Field label="Frequency"><input name="frequency" value={item.frequency} onChange={(event) => updateItem(index, event)} placeholder="e.g. Twice daily" required /></Field>
                <Field label="Duration in days"><input type="number" min="1" step="1" name="duration_days" value={item.duration_days} onChange={(event) => updateItem(index, event)} required /></Field>
                <Field label="Quantity"><input type="number" min="0.01" step="0.01" name="quantity" value={item.quantity} onChange={(event) => updateItem(index, event)} required /></Field>
                <Field label="Patient instructions"><input name="instructions" value={item.instructions} onChange={(event) => updateItem(index, event)} placeholder="e.g. Take after meals" /></Field>
              </div>
            </div>
          ))}

          {formError && <p className="form-error">{formError}</p>}
          <FormActions onCancel={() => setFormOpen(false)} submitting={submitting} label="Create prescription" />
        </form>
      )}

      {actionError && <p className="form-error">{actionError}</p>}

      <Panel title="Prescription records" action="Refresh" onAction={load}>
        <StateMessage loading={loading} error={error} onRetry={load}>
          <Table
            data={prescriptions}
            emptyMessage="No prescriptions found."
            columns={[
              { key: "prescription_number", label: "Prescription" },
              { key: "patient", label: "Patient", render: patientLabel },
              { key: "created_at", label: "Date", render: (row) => dateLabel(row.created_at) },
              { key: "prescription_status", label: "Status", render: (row) => <StatusPill value={row.prescription_status || row.status} /> },
              { key: "dispensing_status", label: "Pharmacy status", render: (row) => <StatusPill value={row.dispensing_status || "pending"} /> },
              {
                key: "actions",
                label: "Actions",
                render: (row) => {
                  const status = normalizedStatus(row.prescription_status || row.status);
                  if (!canManage) return "—";
                  return (
                    <div className="table-actions">
                      {status === "draft" && <button type="button" className="primary-button small-button" onClick={() => changePrescriptionStatus(row, "issue")}>Issue</button>}
                      {["draft", "issued"].includes(status) && <button type="button" className="secondary-button small-button" onClick={() => changePrescriptionStatus(row, "cancel")}>Cancel</button>}
                    </div>
                  );
                }
              }
            ]}
          />
        </StateMessage>
      </Panel>
    </section>
  );
}
