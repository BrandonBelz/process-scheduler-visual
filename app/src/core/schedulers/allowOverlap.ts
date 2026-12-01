import type { ToggleConfigField } from "../types/policy";

/** The on/off setting every non-preemptive policy declares for its `allowOverlap` config. */
export const allowOverlapField: ToggleConfigField = {
  kind: "toggle",
  key: "allowOverlap",
  label: "Allow overlap",
  description:
    "Allow the running process to overlap with other processes when blocked.",
  offLabel: "No overlap",
};
