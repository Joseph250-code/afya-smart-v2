
import { useEffect, useMemo, useState } from "react";

const TEXT_SIZES = {
  normal: "normal",
  large: "large",
  extraLarge: "extra-large"
};

function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;

  const birthDate = new Date(dateOfBirth);

  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();

  const birthdayHasPassed =
    today.getMonth() > birthDate.getMonth() ||
    (
      today.getMonth() === birthDate.getMonth() &&
      today.getDate() >= birthDate.getDate()
    );

  if (!birthdayHasPassed) age--;

  return age >= 0 ? age : null;
}

export default function useAccessibility(patientProfile = null) {
  const [manualTextSize, setManualTextSize] = useState(null);

  const patientNeedsLargerText = useMemo(() => {
    if (!patientProfile) return false;

    const age = calculateAge(patientProfile.dateOfBirth);

    return (
      (age !== null && age >= 65) ||
      patientProfile.needsLargerText === true
    );
  }, [patientProfile]);

  const recommendedSize = patientNeedsLargerText
    ? TEXT_SIZES.large
    : TEXT_SIZES.normal;

  const textSize = manualTextSize || recommendedSize;

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
  }, [textSize]);

  const changeTextSize = (size) => {
    if (!Object.values(TEXT_SIZES).includes(size)) return;

    setManualTextSize(size);
  };

  const resetTextSize = () => {
    setManualTextSize(null);
  };

  return {
    textSize,
    recommendedSize,
    patientNeedsLargerText,
    changeTextSize,
    resetTextSize,
    availableTextSizes: TEXT_SIZES
  };
}
