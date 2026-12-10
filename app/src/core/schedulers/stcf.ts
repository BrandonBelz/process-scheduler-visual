import type Policy from "../types/policy";
import type { SchedulerContext, SchedulerDecision } from "../types/policy";
import type { FutureTellingProcessDto } from "../types/processDto";
import { timeMetricField } from "./timeMetric";

interface StcfConfig {
  useTotalTime: boolean;
}

function stcfScheduler(
  processes: readonly FutureTellingProcessDto[],
  _state: object,
  config: StcfConfig,
  _context: SchedulerContext,
): SchedulerDecision<object> {
  if (processes.length == 0) throw RangeError("Process list cannot be empty.");
  let shortest = processes[0];
  for (let index = 1; index < processes.length; index++) {
    const candidate = processes[index];
    if (config.useTotalTime) {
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

export default function stcfPolicyFactory(): Policy<object, StcfConfig> {
  return {
    name: "STCF",
    description:
      "Shortest Time to Completion First (STCF) is a preemptive scheduling algorithm that selects the process with the shortest remaining CPU burst or total remaining execution time.",
    isPreemptive: true,
    canTellTheFuture: true,
    config: { useTotalTime: false },
    getConfigFields: () => [timeMetricField],
    initialState: (_config: StcfConfig) => ({}),
    snapshotState: (state: object) => ({ ...state }),
    scheduler: stcfScheduler,
  };
}
