
import { useId } from "react";

export default function FormField({
  label,
  name,
  type = "text",
  value,
  onChange,
  placeholder,
  hint,
  error,
  required = false,
  disabled = false,
  options = [],
  rows = 4,
  autoComplete,
  min,
  max,
  step,
  className = "",
  ...props
}) {
  const generatedId = useId();
  const fieldId = props.id || `field-${generatedId}`;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;

  const describedBy = [
    hint ? hintId : null,
    error ? errorId : null
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  const commonProps = {
    id: fieldId,
    name,
    value: value ?? "",
    onChange,
    disabled,
    required,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy,
    className: `form-control ${error ? "has-error" : ""}`,
    ...props
  };

  let field;

  if (type === "textarea") {
    field = (
      <textarea
        {...commonProps}
        rows={rows}
        placeholder={placeholder}
      />
    );
  } else if (type === "select") {
    field = (
      <select {...commonProps}>
        <option value="" disabled>
          {placeholder || "Select an option"}
        </option>

        {options.map((option) => {
          const item = typeof option === "string"
            ? { value: option, label: option }
            : option;

          return (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          );
        })}
      </select>
    );
  } else {
    field = (
      <input
        {...commonProps}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        min={min}
        max={max}
        step={step}
      />
    );
  }

  return (
    <div className={`form-field ${className}`}>
      {label && (
        <label className="form-label" htmlFor={fieldId}>
          {label}

          {required && (
            <span className="form-required" aria-hidden="true">
              {" "}*
            </span>
          )}
        </label>
      )}

      {field}

      {hint && (
        <p className="form-hint" id={hintId}>
          {hint}
        </p>
      )}

      {error && (
        <p className="form-error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
