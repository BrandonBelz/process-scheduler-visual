import type Policy from "../types/policy";
import type { SchedulerContext, SchedulerDecision } from "../types/policy";
import type { FutureTellingProcessDto } from "../types/processDto";
import { allowOverlapField } from "./allowOverlap";
import { timeMetricField } from "./timeMetric";

interface SjfConfig {
  allowOverlap: boolean;
  useTotalTime: boolean;
}

function sjfScheduler(
  processes: readonly FutureTellingProcessDto[],
  _state: object,
  config: SjfConfig,
  context: SchedulerContext,
): SchedulerDecision<object> {
  if (processes.length == 0) throw RangeError("Process list cannot be empty.");
  if (context.runningProcessId !== undefined)
    return { selectedProgramId: context.runningProcessId, nextState: {} };

  const useTotalTime = !config.allowOverlap || config.useTotalTime;
  let shortest = processes[0];
  for (let index = 1; index < processes.length; index++) {
    const candidate = processes[index];
    if (useTotalTime) {
      if (candidate.remainingExecutionTime < shortest.remainingExecutionTime) {
        shortest = candidate;
      }
    } else if (
      candidate.remainingBurstTime < shortest.remainingBurstTime ||
      (candidate.remainingBurstTime === shortest.remainingBurstTime &&
        candidate.remainingExecutionTime < shortest.remainingExecutionTime)
    ) {
      shortest = candidate;
    }
  }

  return { selectedProgramId: shortest.programId, nextState: {} };
}

export default function sjfPolicyFactory(): Policy<object, SjfConfig> {
  return {
    name: "SJF",
    description:
      "Shortest Job First (SJF), as its name suggests, runs the shortest job first. It relies on knowing how long each process must run, which is unrealistic.",
    isPreemptive: false,
    canTellTheFuture: true,
    config: { allowOverlap: true, useTotalTime: false },
    getConfigFields: () => [allowOverlapField, timeMetricField],
    initialState: (_config: SjfConfig) => ({}),
    snapshotState: (state: object) => ({ ...state }),
    scheduler: sjfScheduler,
  };
}
