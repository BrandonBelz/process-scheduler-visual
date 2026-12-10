import { useId } from "react";
import type Policy from "../core/types/policy";
import type { PolicyErrors } from "../core/validation";
import NumberField from "./NumberField";
import PolicyTags from "./PolicyTags";
import Toggle from "./Toggle";
import styles from "./PolicySettings.module.css";

interface PolicySettingsProps {
  label: string;
  policies: Policy[];
  policy: Policy;
  config: Record<string, string>;
  enabled: Record<string, boolean>;
  errors: PolicyErrors;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSelect: (policyName: string) => void;
  onConfigChange: (field: string, value: string) => void;
  onEnabledChange: (field: string, enabled: boolean) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}

// Edits one policy instance: its policy, the config fields it reports, and its place in the list.
export default function PolicySettings({
  label,
  policies,
  policy,
  config,
  enabled,
  errors,
  canMoveUp,
  canMoveDown,
  onSelect,
  onConfigChange,
  onEnabledChange,
  onMove,
  onRemove,
}: PolicySettingsProps) {
  const selectId = useId();

  return (
    <fieldset className={styles.settings}>
      <legend className={styles.label}>{label}</legend>
      <div className={styles.fields}>
        <div className={styles.select}>
          <label htmlFor={selectId}>Scheduling policy</label>
          <select
            id={selectId}
            value={policy.name}
            onChange={(event) => onSelect(event.target.value)}
          >
            {policies.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        {policy.getConfigFields().map((field) => {
          const { key, label, description } = field;
          const isSjfWithoutOverlap =
            policy.name === "SJF" &&
            key === "useTotalTime" &&
            enabled.allowOverlap === false;
          const isEnabled = isSjfWithoutOverlap || (enabled[key] ?? false);
          const setEnabled = (value: boolean) => onEnabledChange(key, value);

          return field.kind === "toggle" ? (
            <div key={key} className={styles.toggleField}>
              <Toggle
                label={label}
                description={description}
                checked={isEnabled}
                disabled={isSjfWithoutOverlap}
                onChange={setEnabled}
              />
            </div>
          ) : (
            <NumberField
              key={key}
              label={label}
              description={description}
              value={config[key] ?? ""}
              range={{ min: field.min, max: field.max }}
              error={errors[key]}
              onChange={(value) => onConfigChange(key, value)}
              toggle={
                field.optional
                  ? { enabled: isEnabled, onChange: setEnabled }
                  : undefined
              }
            />
          );
        })}
        <div className={styles.actions}>
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={!canMoveUp}
            aria-label={`Move ${label} up`}
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={!canMoveDown}
            aria-label={`Move ${label} down`}
          >
            ↓
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${label}`}
          >
            Remove
          </button>
        </div>
      </div>
      <PolicyTags policy={policy} />
      <p className={styles.description}>{policy.description}</p>
    </fieldset>
  );
}
