import { describe, it, expect } from "vitest";
import { getPolicies } from "./api";
import type { ConfigField } from "./types/policy";
import {
  parseWholeNumber,
  validateWorkload,
  type PolicyInput,
  type ProgramInput,
} from "./validation";

const validProgram: ProgramInput = { executionTime: "3", arrivalTime: "0" };
const timeSliceField: ConfigField = {
  kind: "number",
  key: "timeSlice",
  label: "Time slice",
  description:
    "Number of CPU cycles a process may run before Round Robin considers the next ready process.",
  min: 1,
  max: 20,
};
const fifoInput: PolicyInput = { configFields: [], config: {}, enabled: {} };

describe("parseWholeNumber", () => {
  const range = { min: 1, max: 20 };

  it("should accept whole numbers within the range, ignoring whitespace", () => {
    expect(parseWholeNumber("1", range)).toEqual({ value: 1 });
    expect(parseWholeNumber(" 20 ", range)).toEqual({ value: 20 });
  });

  it("should reject missing, nonnumeric, fractional, and out-of-range values", () => {
    expect(parseWholeNumber("", range).error).toBe("Required.");
    expect(parseWholeNumber("   ", range).error).toBe("Required.");
    expect(parseWholeNumber("abc", range).error).toBe("Must be a number.");
    expect(parseWholeNumber("2.5", range).error).toBe(
      "Must be a whole number.",
    );
    expect(parseWholeNumber("0", range).error).toBe(
      "Must be between 1 and 20.",
    );
    expect(parseWholeNumber("21", range).error).toBe(
      "Must be between 1 and 20.",
    );
    expect(parseWholeNumber("-3", range).error).toBe(
      "Must be between 1 and 20.",
    );
  });

  it("should reject number forms other than plain decimal digits", () => {
    ["1e1", "0x14", "0b11", "5.", "+5", "Infinity"].forEach((raw) => {
      expect(parseWholeNumber(raw, range).error).toBe("Must be a number.");
    });
    expect(parseWholeNumber(".5", range).error).toBe("Must be a whole number.");
  });

  it("should read negative zero as zero", () => {
    expect(parseWholeNumber("-0", { min: 0, max: 20 }).value).toBe(0);
  });
});

describe("validateWorkload", () => {
  it("should convert valid input to programs numbered by position", () => {
    const result = validateWorkload({
      programs: [
        { executionTime: "3", arrivalTime: "0" },
        {
          executionTime: "4",
          arrivalTime: "2",
          io: { interval: "2", length: "3" },
        },
      ],
      policies: [
        fifoInput,
        {
          configFields: [timeSliceField],
          config: { timeSlice: "2" },
          enabled: {},
        },
      ],
    });

    expect(result).toEqual({
      valid: true,
      programs: [
        { id: 0, executionTime: 3, arrivalTime: 0 },
        {
          id: 1,
          executionTime: 4,
          arrivalTime: 2,
          ioSetting: { interval: 2, length: 3 },
        },
      ],
      policyConfigs: [{}, { timeSlice: 2 }],
    });
  });

  it("should report errors beside the affected program fields", () => {
    const result = validateWorkload({
      programs: [
        validProgram,
        {
          executionTime: "0",
          arrivalTime: "x",
          io: { interval: "1.5", length: "" },
        },
      ],
      policies: [fifoInput],
    });

    expect(result).toEqual({
      valid: false,
      errors: {
        programs: [
          {},
          {
            executionTime: "Must be between 1 and 20.",
            arrivalTime: "Must be a number.",
            ioInterval: "Must be a whole number.",
            ioLength: "Required.",
          },
        ],
        policies: [{}],
      },
    });
  });

  it("should ignore I/O fields when I/O is disabled", () => {
    const result = validateWorkload({
      programs: [validProgram],
      policies: [fifoInput],
    });

    expect(result.valid).toBe(true);
    if (result.valid) expect(result.programs[0].ioSetting).toBeUndefined();
  });

  it("should require between 1 and 10 programs", () => {
    const empty = validateWorkload({
      programs: [],
      policies: [fifoInput],
    });
    const tooMany = validateWorkload({
      programs: Array(11).fill(validProgram),
      policies: [fifoInput],
    });
    const atLimit = validateWorkload({
      programs: Array(10).fill(validProgram),
      policies: [fifoInput],
    });

    expect(empty.valid).toBe(false);
    if (!empty.valid) {
      expect(empty.errors.programCount).toBe("Add between 1 and 10 processes.");
    }
    expect(tooMany.valid).toBe(false);
    expect(atLimit.valid).toBe(true);
  });

  it("should require between 1 and 5 policies, counting duplicates", () => {
    const empty = validateWorkload({ programs: [validProgram], policies: [] });
    const tooMany = validateWorkload({
      programs: [validProgram],
      policies: Array(6).fill(fifoInput),
    });
    const atLimit = validateWorkload({
      programs: [validProgram],
      policies: Array(5).fill(fifoInput),
    });

    expect(empty.valid).toBe(false);
    if (!empty.valid) {
      expect(empty.errors.policyCount).toBe("Add between 1 and 5 policies.");
    }
    expect(tooMany.valid).toBe(false);
    expect(atLimit.valid).toBe(true);
  });

  it("should validate each policy's config fields against their limits", () => {
    const quantumField = { ...timeSliceField, key: "quantum" };
    const result = validateWorkload({
      programs: [validProgram],
      policies: [
        {
          configFields: [timeSliceField, quantumField],
          config: { timeSlice: "21", unknownField: "x" },
          enabled: {},
        },
        fifoInput,
        {
          configFields: [timeSliceField],
          config: { timeSlice: "abc" },
          enabled: {},
        },
      ],
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.policies).toEqual([
        {
          timeSlice: "Must be between 1 and 20.",
          quantum: "Required.",
        },
        {},
        { timeSlice: "Must be a number." },
      ]);
    }
  });

  it("should leave optional fields undefined, and unchecked, while off", () => {
    const optionalField: ConfigField = { ...timeSliceField, optional: true };
    const result = validateWorkload({
      programs: [validProgram],
      policies: [
        {
          configFields: [optionalField],
          config: { timeSlice: "abc" },
          enabled: { timeSlice: false },
        },
        {
          configFields: [optionalField],
          config: { timeSlice: "5" },
          enabled: { timeSlice: true },
        },
      ],
    });

    expect(result).toMatchObject({
      valid: true,
      policyConfigs: [{ timeSlice: undefined }, { timeSlice: 5 }],
    });
    // The key is present, so merging it over the policy's defaults switches the default off.
    if (result.valid)
      expect(result.policyConfigs[0]).toHaveProperty("timeSlice");
  });

  it("should check optional fields while on", () => {
    const optionalField: ConfigField = { ...timeSliceField, optional: true };
    const result = validateWorkload({
      programs: [validProgram],
      policies: [
        {
          configFields: [optionalField],
          config: { timeSlice: "" },
          enabled: { timeSlice: true },
        },
      ],
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.policies).toEqual([{ timeSlice: "Required." }]);
    }
  });

  it("should pass toggles through as booleans", () => {
    const toggleField: ConfigField = {
      kind: "toggle",
      key: "allowOverlap",
      label: "Allow overlap",
      description: "",
      offLabel: "No overlap",
    };
    const result = validateWorkload({
      programs: [validProgram],
      policies: [
        {
          configFields: [toggleField],
          config: {},
          enabled: { allowOverlap: true },
        },
        { configFields: [toggleField], config: {}, enabled: {} },
      ],
    });

    expect(result).toMatchObject({
      valid: true,
      policyConfigs: [{ allowOverlap: true }, { allowOverlap: false }],
    });
  });

  it("should keep identical policy instances separate", () => {
    const roundRobinInput: PolicyInput = {
      configFields: [timeSliceField],
      config: { timeSlice: "2" },
      enabled: {},
    };
    const result = validateWorkload({
      programs: [validProgram],
      policies: [roundRobinInput, roundRobinInput],
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.policyConfigs).toEqual([
        { timeSlice: 2 },
        { timeSlice: 2 },
      ]);
      expect(result.policyConfigs[0]).not.toBe(result.policyConfigs[1]);
    }
  });
});

describe("policy config fields", () => {
  it("should report only fields whose config defaults are valid", () => {
    getPolicies().forEach((policy) => {
      policy.getConfigFields().forEach((field) => {
        expect(policy.config).toHaveProperty(field.key);
        const value = policy.config[field.key];
        if (field.kind === "toggle") {
          expect(typeof value).toBe("boolean");
        } else if (!(field.optional && value === undefined)) {
          expect(value).toBeGreaterThanOrEqual(field.min);
          expect(value).toBeLessThanOrEqual(field.max);
        }
      });
    });
  });

  it("should let every non-preemptive policy toggle overlap", () => {
    getPolicies()
      .filter((policy) => !policy.isPreemptive)
      .forEach((policy) => {
        expect(
          policy.getConfigFields().find(({ key }) => key === "allowOverlap")
            ?.kind,
        ).toBe("toggle");
      });
  });

  it("should expose a time slice config field for Round Robin", () => {
    const roundRobin = getPolicies().find(
      (policy) => policy.name === "Round Robin",
    );

    expect(roundRobin?.getConfigFields().map(({ key }) => key)).toEqual([
      "timeSlice",
    ]);
  });

  it("should expose concise labels and descriptions for configurable fields", () => {
    const fields = getPolicies()
      .flatMap((policy) => policy.getConfigFields())
      .map(({ key, label, description }) => ({ key, label, description }));

    const allowOverlap = {
      key: "allowOverlap",
      label: "Allow overlap",
      description:
        "Allow the running process to overlap with other processes when blocked.",
    };
    expect(fields).toEqual([
      allowOverlap,
      allowOverlap,
      {
        key: "useTotalTime",
        label: "Use total time",
        description:
          "Use total remaining execution time instead of the remaining current CPU burst.",
      },
      {
        key: "useTotalTime",
        label: "Use total time",
        description:
          "Use total remaining execution time instead of the remaining current CPU burst.",
      },
      {
        key: "timeSlice",
        label: "Slice",
        description:
          "Number of CPU cycles a process may run before Round Robin considers the next ready process.",
      },
      {
        key: "numberOfQueues",
        label: "Queues",
        description:
          "Number of priority queues. Higher-priority queues are selected before lower-priority queues.",
      },
      {
        key: "timeSlice",
        label: "Slice",
        description:
          "Number of CPU cycles a process may run before Round Robin selects the next process in this queue.",
      },
      {
        key: "allotmentPerProcess",
        label: "Allotment",
        description:
          "Maximum number of CPU cycles a process may receive at its current priority before it moves to a lower-priority queue. When off, a process moves down after using a whole time slice and keeps its priority if it gives up the CPU first.",
      },
      {
        key: "priorityBoostInterval",
        label: "Boost interval",
        description:
          "Number of simulation cycles between priority boosts that return processes to the highest-priority queue. When off, priorities are never boosted.",
      },
    ]);
  });

  it("should default Round Robin to a two-cycle time slice (FR-022)", () => {
    const roundRobin = getPolicies().find(
      (policy) => policy.name === "Round Robin",
    );

    expect(roundRobin?.config).toEqual({ timeSlice: 2 });
  });

  it("should expose burst-versus-total time toggles for SJF and STCF", () => {
    const sjf = getPolicies().find((policy) => policy.name === "SJF");
    const stcf = getPolicies().find((policy) => policy.name === "STCF");

    expect(sjf?.getConfigFields().map(({ key }) => key)).toEqual([
      "allowOverlap",
      "useTotalTime",
    ]);
    expect(sjf?.config).toEqual({ allowOverlap: true, useTotalTime: false });
    expect(stcf?.getConfigFields().map(({ key }) => key)).toEqual([
      "useTotalTime",
    ]);
    expect(stcf?.config).toEqual({ useTotalTime: false });
  });
});
