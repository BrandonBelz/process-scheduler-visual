/** Playback speeds in cycles per second (FR-011). */
export const PLAYBACK_SPEEDS = [1, 2, 3, 4] as const;

export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

/** One playback position shared by every policy run in a simulation. */
export interface PlaybackState {
  /** The moment shown, from 0 to `end`; every cycle before it is revealed. */
  position: number;
  /** The final moment: the length of the longest run. */
  end: number;
  playing: boolean;
  speed: PlaybackSpeed;
}

export type PlaybackAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "toggle" }
  /** Advances one cycle while playing; sent by the playback timer. */
  | { type: "tick" }
  /** Moves by whole cycles, such as -1 for the previous cycle, and pauses. */
  | { type: "step"; by: number }
  /** Jumps to a moment and pauses. */
  | { type: "seek"; position: number }
  | { type: "restart" }
  /** Jumps to the final shared position and pauses. */
  | { type: "jumpToEnd" }
  | { type: "setSpeed"; speed: PlaybackSpeed };

// A new simulation starts paused at cycle 0 at one cycle per second (FR-005, FR-011).
export function createPlayback(end: number): PlaybackState {
  return {
    position: 0,
    end: Number.isFinite(end) ? Math.max(0, Math.floor(end)) : 0,
    playing: false,
    speed: 1,
  };
}

export function isAtEnd(state: PlaybackState): boolean {
  return state.position >= state.end;
}

// Keeps a position within the run and on a whole cycle.
function clampPosition(state: PlaybackState, position: number): number {
  return Math.min(state.end, Math.max(0, Math.round(position)));
}

// Returns the same object when nothing changes, so React can skip a render.
function update(
  state: PlaybackState,
  changes: Partial<PlaybackState>,
): PlaybackState {
  const changed = (Object.keys(changes) as (keyof PlaybackState)[]).some(
    (key) => changes[key] !== state[key],
  );
  return changed ? { ...state, ...changes } : state;
}

function play(state: PlaybackState): PlaybackState {
  // An empty run has nothing to play.
  if (state.end === 0) return state;
  // Playing from the end starts over, as media players do.
  return update(state, {
    playing: true,
    position: isAtEnd(state) ? 0 : state.position,
  });
}

// Moving the position by hand pauses there (requirements section 6).
function moveTo(state: PlaybackState, position: number): PlaybackState {
  if (!Number.isFinite(position)) return state;
  return update(state, {
    playing: false,
    position: clampPosition(state, position),
  });
}

// Never changes the computed runs; only which moment is shown (NFR-003).
export function playbackReducer(
  state: PlaybackState,
  action: PlaybackAction,
): PlaybackState {
  switch (action.type) {
    case "play":
      return play(state);
    case "pause":
      return update(state, { playing: false });
    case "toggle":
      return state.playing ? update(state, { playing: false }) : play(state);
    case "tick": {
      if (!state.playing) return state;
      const position = clampPosition(state, state.position + 1);
      // Playback stops by itself at the final shared position (FR-011).
      return update(state, { position, playing: position < state.end });
    }
    case "step":
      return moveTo(state, state.position + action.by);
    case "seek":
      return moveTo(state, action.position);
    case "restart":
      return moveTo(state, 0);
    case "jumpToEnd":
      return moveTo(state, state.end);
    case "setSpeed":
      return PLAYBACK_SPEEDS.includes(action.speed)
        ? update(state, { speed: action.speed })
        : state;
  }
}
