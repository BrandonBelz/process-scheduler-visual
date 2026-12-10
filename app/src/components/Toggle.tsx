import type { ReactNode } from "react";
import styles from "./Toggle.module.css";

interface ToggleProps {
  label: ReactNode;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

// A labeled checkbox for any on/off setting, so every switch looks and reads the same.
export default function Toggle({
  label,
  description,
  checked,
  disabled = false,
  onChange,
}: ToggleProps) {
  return (
    <label className={styles.toggle} title={description}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}
