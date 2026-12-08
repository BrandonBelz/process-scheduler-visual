import { useRef, type CSSProperties } from "react";
import type Process from "../core/types/process";
import { ProcessState } from "../core/types/processState";
import { useFollowPlayhead } from "../hooks/useFollowPlayhead";
import { processMarkerStyle } from "../utils/processColors";
import styles from "./ProcessTimeline.module.css";

interface StateDisplay {
  label: string;
  symbol: string;
  className: string;
}

// Pairs each state's color with a symbol so states are readable without color.
const STATE_DISPLAY: Record<ProcessState, StateDisplay> = {
  [ProcessState.RUNNING]: {
    label: "Running",
    symbol: "R",
    className: styles.running,
  },
  [ProcessState.READY]: {
    label: "Ready",
    symbol: "·",
    className: styles.ready,
  },
  [ProcessState.BLOCKED]: {
    label: "Blocked",
    symbol: "B",
    className: styles.blocked,
  },
  [ProcessState.COMPLETED]: {
    label: "Completed",
    symbol: "✓",
    className: styles.completed,
  },
  [ProcessState.NOT_STARTED]: {
    label: "Not started",
    symbol: "-",
    className: styles.notStarted,
  },
};

interface ProcessTimelineProps {
  processes: Process[];
  /** Cycles on the axis; shorter histories pad as completed (FR-017). */
  length: number;
  /** The playback moment: only cycles before it are shown. */
  position: number;
  playing: boolean;
  onSeek: (moment: number) => void;
}

// Renders every process's state over time for one policy run, up to the playhead.
export default function ProcessTimeline({
  processes,
  length,
  position,
  playing,
  onSeek,
}: ProcessTimelineProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLSpanElement>(null);
  const labelColumnRef = useRef<HTMLSpanElement>(null);
  useFollowPlayhead(
    scrollerRef,
    playheadRef,
    labelColumnRef,
    position,
    playing,
  );

  // Labels mark moments between cycles, so N cycles have N + 1 moments.
  const moments = Array.from({ length: length + 1 }, (_, moment) => moment);

  return (
    <section>
      <div ref={scrollerRef} className={styles.scroller}>
        <div
          className={styles.grid}
          style={{
            // The zero-width last column anchors the final moment's label.
            gridTemplateColumns: `max-content repeat(${length}, 2rem) 0`,
            gridTemplateRows: `auto repeat(${processes.length}, 2rem)`,
          }}
        >
          <span
            ref={labelColumnRef}
            className={styles.stickyColumn}
            style={{ gridRow: 1 }}
          />
          {moments.map((moment) => (
            <MomentLabel
              key={moment}
              moment={moment}
              current={moment === position}
              onSeek={onSeek}
            />
          ))}
          {processes.map((process, index) => (
            <TimelineRow
              key={process.program.id}
              process={process}
              row={index + 2}
              position={position}
            />
          ))}
          <span
            ref={playheadRef}
            className={styles.playhead}
            aria-hidden="true"
            style={{ gridRow: "2 / -1", gridColumn: position + 2 }}
          />
        </div>
      </div>
      <StateLegend />
    </section>
  );
}

// Clicking a moment seeks there; the slider is the keyboard route, so these skip the tab order.
function MomentLabel({
  moment,
  current,
  onSeek,
}: {
  moment: number;
  current: boolean;
  onSeek: (moment: number) => void;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`${styles.momentLabel} ${moment === 0 ? styles.firstMoment : ""} ${current ? styles.currentMoment : ""}`}
      style={{ gridRow: 1, gridColumn: moment + 2 }}
      aria-label={`Go to time ${moment}`}
      aria-current={current ? "time" : undefined}
      onClick={() => onSeek(moment)}
    >
      {moment}
    </button>
  );
}

function TimelineRow({
  process,
  row,
  position,
}: {
  process: Process;
  row: number;
  position: number;
}) {
  const label = `P${process.program.id}`;
  // Cycles past the end of this process's history show it completed.
  const shown = Array.from(
    { length: position },
    (_, cycle) => process.stateHistory[cycle] ?? ProcessState.COMPLETED,
  );

  return (
    <>
      <span
        className={`${styles.processLabel} ${styles.stickyColumn}`}
        style={{ gridRow: row }}
      >
        {/* Matches the process's color in the multi-policy view. */}
        <span
          className={styles.marker}
          style={processMarkerStyle(process.program.id)}
          aria-hidden="true"
        />
        {label}
      </span>
      {shown.map((state, cycle) => (
        <StateCell
          key={cycle}
          state={state}
          title={`${label}, time ${cycle}–${cycle + 1}`}
          style={{ gridRow: row, gridColumn: cycle + 2 }}
        />
      ))}
    </>
  );
}

function StateCell({
  state,
  title,
  style,
}: {
  state: ProcessState;
  title?: string;
  style?: CSSProperties;
}) {
  const { label, symbol, className } = STATE_DISPLAY[state];

  return (
    <span
      className={`${styles.cell} ${className}`}
      style={style}
      title={title ? `${title}: ${label}` : label}
      aria-label={title ? `${title}: ${label}` : label}
    >
      {symbol}
    </span>
  );
}

function StateLegend() {
  return (
    <ul className={styles.legend}>
      {Object.entries(STATE_DISPLAY).map(([state, { label }]) => (
        <li key={state}>
          <StateCell state={state as ProcessState} />
          {label}
        </li>
      ))}
    </ul>
  );
}
