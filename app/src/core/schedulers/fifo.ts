import type Policy from "../types/policy";
import type { SchedulerContext, SchedulerDecision } from "../types/policy";
import type { StandardProcessDto } from "../types/processDto";
import { allowOverlapField } from "./allowOverlap";

interface FifoState {
  queue: number[];
}

function snapshotFifoState(state: FifoState): FifoState {
  return { queue: [...state.queue] };
}

function initialFifoState(_config: object): FifoState {
  return { queue: [] };
}

function fifo_scheduler(
  processes: readonly StandardProcessDto[],
  state: FifoState,
  _config: object,
  context: SchedulerContext,
): SchedulerDecision<FifoState> {
  processes.forEach((process) => {
    if (
      process.programId !== context.runningProcessId &&
      !state.queue.includes(process.programId)
    ) {
      state.queue.push(process.programId);
    }
  });

  if (context.runningProcessId !== undefined) {
    return {
      selectedProgramId: context.runningProcessId,
      nextState: state,
    };
  }

  const nextProgramId = state.queue.shift() ?? processes[0].programId;

  return {
    selectedProgramId: nextProgramId,
    nextState: state,
  };
}

export default function fifoPolicyFactory(): Policy<FifoState> {
  return {
    name: "FIFO",
    description:
      "First In, First Out (FIFO) is the most basic algorithm. It runs processes to completion in the order that they arrive.",
    isPreemptive: false,
    canTellTheFuture: false,
    config: { allowOverlap: true },
    getConfigFields: () => [allowOverlapField],
    initialState: initialFifoState,
    snapshotState: snapshotFifoState,
    scheduler: fifo_scheduler,
  };
}
