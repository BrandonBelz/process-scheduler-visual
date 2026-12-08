import { useEffect, useMemo, useReducer } from "react";
import {
  createPlayback,
  isAtEnd,
  playbackReducer,
  type PlaybackSpeed,
  type PlaybackState,
} from "../core/playback";

export interface Playback extends PlaybackState {
  atStart: boolean;
  atEnd: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  stepForward: () => void;
  stepBack: () => void;
  seek: (position: number) => void;
  restart: () => void;
  jumpToEnd: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
}

/**
 * Shared playback over a run `end` cycles long. The end is read once, so give
 * the owning component a new `key` (or remount it) for a new run.
 */
export function usePlayback(end: number): Playback {
  const [state, dispatch] = useReducer(playbackReducer, end, createPlayback);
  const { playing, speed, position } = state;

  // One timeout per cycle: each tick schedules the next, and any pause,
  // step, or speed change cancels the pending one.
  useEffect(() => {
    if (!playing) return;
    const timeout = window.setTimeout(
      () => dispatch({ type: "tick" }),
      1000 / speed,
    );
    return () => window.clearTimeout(timeout);
  }, [playing, speed, position]);

  // `dispatch` never changes, so the controls are stable across renders.
  const controls = useMemo(
    () => ({
      play: () => dispatch({ type: "play" }),
      pause: () => dispatch({ type: "pause" }),
      toggle: () => dispatch({ type: "toggle" }),
      stepForward: () => dispatch({ type: "step", by: 1 }),
      stepBack: () => dispatch({ type: "step", by: -1 }),
      seek: (position: number) => dispatch({ type: "seek", position }),
      restart: () => dispatch({ type: "restart" }),
      jumpToEnd: () => dispatch({ type: "jumpToEnd" }),
      setSpeed: (speed: PlaybackSpeed) => dispatch({ type: "setSpeed", speed }),
    }),
    [],
  );

  return useMemo(
    () => ({
      ...state,
      atStart: state.position === 0,
      atEnd: isAtEnd(state),
      ...controls,
    }),
    [state, controls],
  );
}
