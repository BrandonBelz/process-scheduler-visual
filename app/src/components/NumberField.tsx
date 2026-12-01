import { useId } from "react";
import type { NumberRange } from "../core/validation";
import Toggle from "./Toggle";
import styles from "./NumberField.module.css";

interface NumberFieldProps {
  label: string;
  description?: string;
  value: string;
  range?: NumberRange;
  error?: string;
  onChange: (value: string) => void;
  /** Gives the field an on/off switch; while off, the input keeps its value but is disabled. */
  toggle?: { enabled: boolean; onChange: (enabled: boolean) => void };
}

// A text input for whole numbers that shows its allowed range and any validation error.
export default function NumberField({
  label,
  description,
  value,
  range,
  error,
  onChange,
  toggle,
}: NumberFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const labelContent = (
    <>
      {label}
      {range && (
        <span className={styles.range}>
          {" "}
          ({range.min}–{range.max})
        </span>
      )}
    </>
  );

  return (
    <div className={styles.field}>
      {toggle ? (
        <Toggle
          label={labelContent}
          description={description}
          checked={toggle.enabled}
          onChange={toggle.onChange}
        />
      ) : (
        <label htmlFor={id} title={description}>
          {labelContent}
        </label>
      )}
      <input
        id={id}
        type="text"
        inputMode="numeric"
        // The switch's label belongs to the checkbox, so the input names itself.
        aria-label={toggle ? label : undefined}
        disabled={toggle && !toggle.enabled}
        value={value}
        aria-invalid={error !== undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <span id={errorId} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}
