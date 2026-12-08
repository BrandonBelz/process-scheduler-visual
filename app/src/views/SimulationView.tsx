import { useMemo, useState } from "react";
import ComparisonTable from "../components/ComparisonTable";
import PlaybackControls from "../components/PlaybackControls";
import PolicyOverview from "../components/PolicyOverview";
import PolicyTags from "../components/PolicyTags";
import ProcessTimeline from "../components/ProcessTimeline";
import ResultsTable from "../components/ResultsTable";
import type Policy from "../core/types/policy";
import type Process from "../core/types/process";
import type { Statistic } from "../core/types/statistic";
import type { SimulationResult } from "../core/api";
import { runLength } from "../core/cpuTimeline";
import { usePlayback, type Playback } from "../hooks/usePlayback";
import styles from "./SimulationView.module.css";

/** One policy instance's results, labeled for display. */
export interface InstanceRun {
  id: number;
  title: string;
  policy: Policy;
  processes: Process[];
  policyStateHistory?: SimulationResult["policyStateHistory"];
  statistics: Statistic[];
}

export interface SimulationRun {
  /** In configuration order. */
  instances: InstanceRun[];
}

type SimulationTab = "timeline" | "comparison";

const TABS: { id: SimulationTab; label: string }[] = [
  { id: "timeline", label: "Timeline" },
  { id: "comparison", label: "Comparison" },
];

interface SimulationViewProps {
  run: SimulationRun;
  onBack: () => void;
}

export default function SimulationView({ run, onBack }: SimulationViewProps) {
  const [tab, setTab] = useState<SimulationTab>("timeline");
  const [selectedId, setSelectedId] = useState<number>();
  const { instances } = run;
  const processCount = instances[0]?.processes.length ?? 0;
  const policyCount = instances.length;

  // Every policy shares one playback position over the longest run (FR-001).
  const length = useMemo(
    () =>
      Math.max(
        0,
        ...instances.map((instance) => runLength(instance.processes)),
      ),
    [instances],
  );
  // This view unmounts on Back, so every run starts paused at 0 (FR-005).
  const playback = usePlayback(length);

  // A single policy has nothing to compare against, so it always shows in detail.
  const detailInstance =
    policyCount === 1
      ? instances[0]
      : instances.find((instance) => instance.id === selectedId);

  return (
    <>
      <button type="button" onClick={onBack}>
        ← Back to configuration
      </button>
      <header className={styles.header}>
        <h1>Simulation</h1>
        <p className={styles.summary}>
          {processCount} {processCount === 1 ? "process" : "processes"} under{" "}
          {policyCount} {policyCount === 1 ? "policy" : "policies"}
        </p>
        {policyCount > 1 && (
          <div className={styles.tabs} role="group" aria-label="View">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className={styles.tab}
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>
      <PlaybackControls playback={playback} />

      {tab === "comparison" ? (
        <ComparisonTable instances={instances} />
      ) : detailInstance ? (
        <PolicyDetail
          instance={detailInstance}
          length={length}
          playback={playback}
          onShowAll={
            policyCount > 1 ? () => setSelectedId(undefined) : undefined
          }
        />
      ) : (
        <>
          <p className={styles.hint}>
            Each row shows the process running on that policy's CPU, or the
            blocked processes when nothing can run. Press play or step through
            the cycles, and select a policy to see every process.
          </p>
          <PolicyOverview
            instances={instances}
            length={length}
            position={playback.position}
            playing={playback.playing}
            onSeek={playback.seek}
            onSelect={setSelectedId}
          />
          <h2>Results</h2>
          {instances.map((instance) => (
            <section key={instance.id} className={styles.results}>
              <h3>{instance.title}</h3>
              <ResultsTable statistics={instance.statistics} />
            </section>
          ))}
        </>
      )}
    </>
  );
}

// Every process's states and results for one policy.
function PolicyDetail({
  instance,
  length,
  playback,
  onShowAll,
}: {
  instance: InstanceRun;
  /** The shared length of every run, so shorter runs pad as completed. */
  length: number;
  playback: Playback;
  /** Omitted when there are no other policies to return to. */
  onShowAll?: () => void;
}) {
  return (
    <>
      {onShowAll && (
        <button type="button" onClick={onShowAll}>
          ← All policies
        </button>
      )}
      <div className={styles.detailHeader}>
        <h2 className={styles.detailTitle}>{instance.title}</h2>
        <PolicyTags policy={instance.policy} />
      </div>
      <ProcessTimeline
        processes={instance.processes}
        length={length}
        position={playback.position}
        playing={playback.playing}
        onSeek={playback.seek}
      />
      <h2>Results</h2>
      <ResultsTable statistics={instance.statistics} />
    </>
  );
}
