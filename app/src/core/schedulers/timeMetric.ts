import type { ToggleConfigField } from "../types/policy";

/** The shortest-time comparison mode shared by SJF and STCF. */
export const timeMetricField: ToggleConfigField = {
  kind: "toggle",
  key: "useTotalTime",
  label: "Use total time",
  description:
    "Use total remaining execution time instead of the remaining current CPU burst.",
  offLabel: "Burst time",
};
