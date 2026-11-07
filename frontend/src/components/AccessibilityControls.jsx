
import { Eye, RotateCcw, Type } from "lucide-react";
import useAccessibility from "../hooks/useAccessibility";

const SIZE_OPTIONS = [
  { value: "normal", label: "Normal", sample: "A" },
  { value: "large", label: "Large", sample: "A+" },
  { value: "extra-large", label: "Extra large", sample: "A++" }
];

export default function AccessibilityControls({
  patientProfile = null,
  showTitle = true
}) {
  const {
    textSize,
    recommendedSize,
    patientNeedsLargerText,
    changeTextSize,
    resetTextSize
  } = useAccessibility(patientProfile);

  return (
    <section
      className="accessibility-panel"
      aria-labelledby="accessibility-heading"
    >
      {showTitle && (
        <div className="accessibility-heading">
          <span className="accessibility-heading-icon">
            <Eye size={19} />
          </span>

          <div>
            <h2 id="accessibility-heading">Reading preferences</h2>
            <p>Adjust text to make the platform easier to read.</p>
          </div>
        </div>
      )}

      {patientNeedsLargerText && (
        <p className="accessibility-recommendation">
          We recommend larger text for comfortable reading.
        </p>
      )}

      <div
        className="accessibility-options"
        role="group"
        aria-label="Choose text size"
      >
        {SIZE_OPTIONS.map((option) => {
          const selected = textSize === option.value;

          return (
            <button
              key={option.value}
              type="button"
              className={`accessibility-size-option ${
                selected ? "is-selected" : ""
              }`}
              aria-pressed={selected}
              onClick={() => changeTextSize(option.value)}
            >
              <span className="accessibility-size-sample">
                {option.sample}
              </span>

              <span>{option.label}</span>
            </button>
          );
        })}
      </div>

      <div className="accessibility-footer">
        <span>
          Recommended:{" "}
          {SIZE_OPTIONS.find(
            (option) => option.value === recommendedSize
          )?.label}
        </span>

        <button
          type="button"
          className="accessibility-reset"
          onClick={resetTextSize}
        >
          <RotateCcw size={14} />
          Reset
        </button>
      </div>
    </section>
  );
}
