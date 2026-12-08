import { useEffect, useId, type CSSProperties } from "react";
import { PLAYBACK_SPEEDS } from "../core/playback";
import type { Playback } from "../hooks/usePlayback";
import styles from "./PlaybackControls.module.css";

// Material Icons paths (Apache License 2.0), drawn on a 24px grid.
const ICON_PATHS = {
  play: "M8 5v14l11-7z",
  pause: "M6 19h4V5H6v14zm8-14v14h4V5h-4z",
  replay:
    "M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z",
  restart: "M6 6h2v12H6zm3.5 6l8.5 6V6z",
  end: "M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z",
  previous: "M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z",
  next: "M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z",
  check: "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
} as const;

type IconName = keyof typeof ICON_PATHS;

function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} fill="currentColor" />
    </svg>
  );
}

interface IconButtonProps {
  icon: IconName;
  label: string;
  /** Shown in the tooltip, such as "←". */
  shortcutLabel: string;
  /** The `aria-keyshortcuts` value, such as "ArrowLeft". */
  shortcut: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
}

function IconButton({
  icon,
  label,
  shortcutLabel,
  shortcut,
  onClick,
  disabled,
  primary,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className={`${styles.iconButton} ${primary ? styles.primary : ""}`}
      aria-label={label}
      aria-keyshortcuts={shortcut}
      data-tooltip={`${label} (${shortcutLabel})`}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );
}

// Inputs that use these keys themselves keep them; a focused button keeps Space.
function isKeyHandledByTarget(target: EventTarget | null, key: string) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  switch (target.tagName) {
    case "TEXTAREA":
    case "SELECT":
      return true;
    case "INPUT":
      // The slider steps and seeks with arrows, Home, and End.
      return (target as HTMLInputElement).type !== "range" || key !== " ";
    case "BUTTON":
      return key === " ";
    default:
      return false;
  }
}

// Space plays or pauses, arrows step, and Home/End go to either end.
function usePlaybackShortcuts(playback: Playback) {
  const { toggle, stepBack, stepForward, restart, jumpToEnd } = playback;

  useEffect(() => {
    const actions: Record<string, () => void> = {
      " ": toggle,
      ArrowLeft: stepBack,
      ArrowRight: stepForward,
      Home: restart,
      End: jumpToEnd,
    };

    function handleKeyDown(event: KeyboardEvent) {
      const action = actions[event.key];
      if (
        !action ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isKeyHandledByTarget(event.target, event.key)
      ) {
        return;
      }
      // Also stops Space and Home/End from scrolling the page.
      event.preventDefault();
      action();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggle, stepBack, stepForward, restart, jumpToEnd]);
}

interface PlaybackControlsProps {
  playback: Playback;
}

// One toolbar steers the shared position of every timeline (FR-011).
export default function PlaybackControls({ playback }: PlaybackControlsProps) {
  const { position, end, playing, speed, atStart, atEnd } = playback;
  const speedLabelId = useId();
  usePlaybackShortcuts(playback);

  const playLabel = playing ? "Pause" : atEnd ? "Replay" : "Play";
  const playIcon: IconName = playing ? "pause" : atEnd ? "replay" : "play";

  return (
    <section className={styles.bar} aria-label="Playback">
      <div className={styles.transport}>
        <IconButton
          icon="restart"
          label="Restart"
          shortcutLabel="Home"
          shortcut="Home"
          onClick={playback.restart}
          disabled={atStart}
        />
        <IconButton
          icon="previous"
          label="Previous cycle"
          shortcutLabel="←"
          shortcut="ArrowLeft"
          onClick={playback.stepBack}
          disabled={atStart}
        />
        <IconButton
          icon={playIcon}
          label={playLabel}
          shortcutLabel="Space"
          shortcut="Space"
          onClick={playback.toggle}
          disabled={end === 0}
          primary
        />
        <IconButton
          icon="next"
          label="Next cycle"
          shortcutLabel="→"
          shortcut="ArrowRight"
          onClick={playback.stepForward}
          disabled={atEnd}
        />
        <IconButton
          icon="end"
          label="Jump to end"
          shortcutLabel="End"
          shortcut="End"
          onClick={playback.jumpToEnd}
          disabled={atEnd}
        />
      </div>

      <input
        type="range"
        className={styles.slider}
        aria-label="Time"
        aria-valuetext={`Time ${position} of ${end}`}
        min={0}
        max={end}
        step={1}
        value={position}
        disabled={end === 0}
        onChange={(event) => playback.seek(Number(event.target.value))}
        // Fills the track up to the thumb.
        style={
          { "--fraction": end === 0 ? 0 : position / end } as CSSProperties
        }
      />

      <span className={styles.readout} aria-hidden="true">
        Time <span className={styles.position}>{position}</span> / {end}
      </span>

      <div className={styles.speed}>
        <span id={speedLabelId}>Speed</span>
        <div
          className={styles.segmented}
          role="group"
          aria-labelledby={speedLabelId}
        >
          {PLAYBACK_SPEEDS.map((option) => (
            <button
              key={option}
              type="button"
              className={styles.segment}
              aria-pressed={speed === option}
              title={`${option} ${option === 1 ? "cycle" : "cycles"} per second`}
              onClick={() => playback.setSpeed(option)}
            >
              {speed === option && <Icon name="check" size={16} />}
              {option}×
            </button>
          ))}
        </div>
      </div>

      {/* Announces where playback stopped, but not every cycle while playing. */}
      <span className={styles.visuallyHidden} aria-live="polite">
        {playing ? "" : `Time ${position} of ${end}`}
      </span>
    </section>
  );
}
