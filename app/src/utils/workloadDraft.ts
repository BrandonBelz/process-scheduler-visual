import { getPolicies, getPolicy } from "../core/api";
import type Policy from "../core/types/policy";
import type { WorkloadInput } from "../core/validation";

export const POLICIES = getPolicies();

/** Editable form state for one program; numbers stay as text until validated. */
export interface ProgramDraft {
  key: string;
  executionTime: string;
  arrivalTime: string;
  ioEnabled: boolean;
  ioInterval: string;
  ioLength: string;
}

/** Editable form state for one policy instance; settings stay as text until validated. */
export interface PolicyDraft {
  key: string;
  policyName: string;
  /** Text of each number field. */
  config: Record<string, string>;
  /** Whether each toggle, or optional number field, is switched on. */
  enabled: Record<string, boolean>;
}

export interface WorkloadDraft {
  programs: ProgramDraft[];
  policies: PolicyDraft[];
}

// A counter rather than crypto.randomUUID(), which only exists on HTTPS and localhost.
let nextKey = 0;

export function createProgramDraft(
  values: Partial<Omit<ProgramDraft, "key">> = {},
): ProgramDraft {
  return {
    key: String(nextKey++),
    executionTime: "5",
    arrivalTime: "0",
    ioEnabled: false,
    ioInterval: "2",
    ioLength: "2",
    ...values,
  };
}

// Falls back to the first policy so the form always has one selected.
export function findPolicy(name: string): Policy {
  return getPolicy(name) ?? POLICIES[0];
}

// The editable settings a newly chosen policy starts with, from its core defaults.
export function defaultPolicySettings(
  policy: Policy,
): Omit<PolicyDraft, "key"> {
  const config: Record<string, string> = {};
  const enabled: Record<string, boolean> = {};
  policy.getConfigFields().forEach((field) => {
    const value = policy.config[field.key];
    if (field.kind === "toggle") {
      enabled[field.key] = value === true;
      return;
    }
    config[field.key] = value === undefined ? "" : String(value);
    if (field.optional) enabled[field.key] = value !== undefined;
  });
  return { policyName: policy.name, config, enabled };
}

export function createPolicyDraft(policy: Policy): PolicyDraft {
  return { key: String(nextKey++), ...defaultPolicySettings(policy) };
}

// Prefilled example shown on a fresh visit (FR-019).
export function createDefaultWorkload(): WorkloadDraft {
  return {
    programs: [
      createProgramDraft({ executionTime: "3" }),
      createProgramDraft({ executionTime: "4", ioEnabled: true }),
      createProgramDraft({ executionTime: "2" }),
    ],
    policies: [
      createPolicyDraft(findPolicy("FIFO")),
      createPolicyDraft(findPolicy("Round Robin")),
    ],
  };
}

export function toWorkloadInput(draft: WorkloadDraft): WorkloadInput {
  return {
    programs: draft.programs.map((program) => ({
      executionTime: program.executionTime,
      arrivalTime: program.arrivalTime,
      io: program.ioEnabled
        ? { interval: program.ioInterval, length: program.ioLength }
        : undefined,
    })),
    policies: draft.policies.map((policy) => ({
      configFields: findPolicy(policy.policyName).getConfigFields(),
      config: policy.config,
      enabled: policy.enabled,
    })),
  };
}
