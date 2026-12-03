import type Policy from "../types/policy";
import type { StandardPolicy } from "../types/policy";
import type { SchedulerContext, SchedulerDecision } from "../types/policy";
import type { StandardProcessDto } from "../types/processDto";
import type { RoundRobinState, RoundRobinConfig } from "./roundRobin";
import roundRobinPolicyFactory from "./roundRobin";

interface PerProcessState {
  ticksUsed: number;
  priority: number; // index in the array of queues
}

interface MLFQState {
  queues: StandardPolicy<RoundRobinState, RoundRobinConfig>[]; // higher indexes run first
  queueStates: RoundRobinState[];
  processStates: Record<number, PerProcessState>;
  lastRunningProcessId?: number;
}

function snapshotMlfqState(state: MLFQState): MLFQState {
  return {
    queues: state.queues.map(
      (queue) =>
        roundRobinPolicyFactory({ ...queue.config }) as StandardPolicy<
          RoundRobinState,
          RoundRobinConfig
        >,
    ),
    queueStates: state.queueStates.map((queueState) => ({
      ...queueState,
      queue: [...queueState.queue],
    })),
    processStates: Object.fromEntries(
      Object.entries(state.processStates).map(([programId, processState]) => [
        programId,
        { ...processState },
      ]),
    ),
    lastRunningProcessId: state.lastRunningProcessId,
  };
}

function initialMLFQState(config: MLFQConfig): MLFQState {
  validateConfig(config);
  const queues = [];
  const queueStates = [];
  for (let i = 0; i < config.numberOfQueues; i++) {
    const queuePolicy = roundRobinPolicyFactory({
      timeSlice: config.timeSlice,
    }) as StandardPolicy<RoundRobinState, RoundRobinConfig>;
    queues.push(queuePolicy);
    queueStates.push(queuePolicy.initialState(queuePolicy.config));
  }

  return {
    queues,
    queueStates,
    processStates: {},
  };
}

interface MLFQConfig {
  numberOfQueues: number;
  timeSlice: number;
  allotmentPerProcess?: number;
  priorityBoostInterval?: number;
}

function validateConfig(config: MLFQConfig): void {
  if (!Number.isInteger(config.numberOfQueues) || config.numberOfQueues <= 0) {
    throw RangeError("Number of queues must be a positive integer.");
  }
  if (config.timeSlice <= 0) {
    throw RangeError("Time slice must be positive.");
  }
  if (
    config.allotmentPerProcess !== undefined &&
    config.allotmentPerProcess <= 0
  ) {
    throw RangeError("Allotment must be positive.");
  }
  if (
    config.priorityBoostInterval !== undefined &&
    config.priorityBoostInterval <= 0
  ) {
    throw RangeError("Priority boost interval must be positive.");
  }
}

function removeFromQueue(queue: RoundRobinState, programId: number): void {
  queue.queue = queue.queue.filter((id) => id !== programId);
  if (queue.lastRunningId === programId) {
    queue.lastRunningId = undefined;
    queue.runLength = 0;
  }
}

function addToQueue(queue: RoundRobinState, programId: number): void {
  if (!queue.queue.includes(programId)) {
    queue.queue.push(programId);
  }
}

function mlfqScheduler(
  processes: readonly StandardProcessDto[],
  state: MLFQState,
  config: MLFQConfig,
  context: SchedulerContext,
): SchedulerDecision<MLFQState> {
  if (processes.length === 0) throw RangeError("Process list cannot be empty.");
  validateConfig(config);

  const readyIds = processes.map((process) => process.programId);
  const topPriority = config.numberOfQueues - 1;

  state.queueStates.forEach((queue) => {
    queue.queue = queue.queue.filter((programId) =>
      readyIds.includes(programId),
    );
  });

  processes.forEach((process) => {
    if (state.processStates[process.programId] === undefined) {
      state.processStates[process.programId] = {
        ticksUsed: 0,
        priority: topPriority,
      };
    }

    const isQueued = state.queueStates.some((queue) =>
      queue.queue.includes(process.programId),
    );
    if (!isQueued) {
      addToQueue(
        state.queueStates[state.processStates[process.programId].priority],
        process.programId,
      );
    }
  });

  if (
    config.priorityBoostInterval !== undefined &&
    context.tick > 0 &&
    context.tick % config.priorityBoostInterval === 0
  ) {
    Object.entries(state.processStates).forEach(([programId, processState]) => {
      const id = Number(programId);
      processState.priority = topPriority;
      processState.ticksUsed = 0;
      state.queueStates.forEach((queue) => removeFromQueue(queue, id));
      if (readyIds.includes(id)) {
        addToQueue(state.queueStates[topPriority], id);
      }
    });
  }

  if (
    state.lastRunningProcessId !== undefined &&
    state.lastRunningProcessId !== context.runningProcessId &&
    config.allotmentPerProcess === undefined
  ) {
    state.processStates[state.lastRunningProcessId].ticksUsed = 0;
  }

  let selectedPriority: number | undefined;
  for (let priority = topPriority; priority >= 0; priority--) {
    if (state.queueStates[priority].queue.length > 0) {
      selectedPriority = priority;
      break;
    }
  }

  if (selectedPriority === undefined) {
    throw RangeError("No ready process is available in MLFQ queues.");
  }

  const selectedQueue = state.queueStates[selectedPriority];
  const selectedProcesses = processes.filter((process) =>
    selectedQueue.queue.includes(process.programId),
  );
  const decision = state.queues[selectedPriority].scheduler(
    selectedProcesses,
    selectedQueue,
    { timeSlice: config.timeSlice },
    context,
  );
  const selectedProcessState = state.processStates[decision.selectedProgramId];
  selectedProcessState.ticksUsed += 1;
  state.lastRunningProcessId = decision.selectedProgramId;

  // With an allotment, CPU use counts across yields (OSTEP rule 4). Without
  // one, a process moves down after using a whole time slice and stays put if
  // it gives up the CPU first, since its count resets above (rules 4a and 4b).
  const allotment = config.allotmentPerProcess ?? config.timeSlice;
  if (selectedProcessState.ticksUsed >= allotment) {
    selectedProcessState.ticksUsed = 0;
    const nextPriority = Math.max(0, selectedPriority - 1);
    if (nextPriority !== selectedPriority) {
      removeFromQueue(selectedQueue, decision.selectedProgramId);
      selectedProcessState.priority = nextPriority;
      addToQueue(state.queueStates[nextPriority], decision.selectedProgramId);
    }
  }

  return {
    selectedProgramId: decision.selectedProgramId,
    nextState: state,
  };
}

const defaultConfig: MLFQConfig = {
  numberOfQueues: 3,
  timeSlice: 2,
  // Users can switch these two off, which leaves them undefined.
  allotmentPerProcess: 4,
  priorityBoostInterval: 20,
};

export default function mlfqPolicyFactory(
  config: MLFQConfig = defaultConfig,
): Policy<MLFQState, MLFQConfig> {
  return {
    name: "Multi-Level Feedback Queue",
    description:
      "Multi-Level Feedback Queue is a scheduling algorithm that uses multiple queues with different priorities.",
    isPreemptive: true,
    canTellTheFuture: false,
    config: config,
    getConfigFields: () => [
      {
        kind: "number",
        key: "numberOfQueues",
        label: "Queues",
        description:
          "Number of priority queues. Higher-priority queues are selected before lower-priority queues.",
        min: 1,
        max: 5,
      },
      {
        kind: "number",
        key: "timeSlice",
        label: "Slice",
        description:
          "Number of CPU cycles a process may run before Round Robin selects the next process in this queue.",
        min: 1,
        max: 20,
      },
      {
        kind: "number",
        key: "allotmentPerProcess",
        label: "Allotment",
        description:
          "Maximum number of CPU cycles a process may receive at its current priority before it moves to a lower-priority queue. When off, a process moves down after using a whole time slice and keeps its priority if it gives up the CPU first.",
        min: 1,
        max: 20,
        optional: true,
      },
      {
        kind: "number",
        key: "priorityBoostInterval",
        label: "Boost interval",
        description:
          "Number of simulation cycles between priority boosts that return processes to the highest-priority queue. When off, priorities are never boosted.",
        min: 1,
        max: 100,
        optional: true,
      },
    ],
    initialState: initialMLFQState,
    snapshotState: snapshotMlfqState,
    scheduler: mlfqScheduler,
  };
}
