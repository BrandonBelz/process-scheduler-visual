import { describe, it, expect } from "vitest";
import {
  createPlayback,
  isAtEnd,
  playbackReducer,
  type PlaybackAction,
  type PlaybackState,
} from "./playback";

function at(
  position: number,
  overrides: Partial<PlaybackState> = {},
): PlaybackState {
  return { ...createPlayback(10), position, ...overrides };
}

function apply(
  state: PlaybackState,
  ...actions: PlaybackAction[]
): PlaybackState {
  return actions.reduce(playbackReducer, state);
}

describe("createPlayback", () => {
  it("should start paused at cycle 0 at one cycle per second", () => {
    expect(createPlayback(12)).toEqual({
      position: 0,
      end: 12,
      playing: false,
      speed: 1,
    });
  });

  it("should treat a negative, fractional, or invalid end as a whole cycle count", () => {
    expect(createPlayback(-3).end).toBe(0);
    expect(createPlayback(4.7).end).toBe(4);
    expect(createPlayback(Number.NaN).end).toBe(0);
  });
});

describe("isAtEnd", () => {
  it("should be true only at the final moment", () => {
    expect(isAtEnd(at(9))).toBe(false);
    expect(isAtEnd(at(10))).toBe(true);
  });

  it("should be true for an empty run", () => {
    expect(isAtEnd(createPlayback(0))).toBe(true);
  });
});

describe("playbackReducer", () => {
  describe("play and pause", () => {
    it("should play from the current position", () => {
      expect(apply(at(3), { type: "play" })).toEqual(at(3, { playing: true }));
    });

    it("should start over when played from the end", () => {
      expect(apply(at(10), { type: "play" })).toEqual(at(0, { playing: true }));
    });

    it("should not play an empty run", () => {
      const state = createPlayback(0);
      expect(apply(state, { type: "play" })).toBe(state);
    });

    it("should pause in place", () => {
      expect(apply(at(4, { playing: true }), { type: "pause" })).toEqual(at(4));
    });

    it("should toggle between playing and paused", () => {
      const playing = apply(at(2), { type: "toggle" });
      expect(playing.playing).toBe(true);
      expect(apply(playing, { type: "toggle" })).toEqual(at(2));
    });

    it("should start over when toggled from the end", () => {
      expect(apply(at(10), { type: "toggle" })).toEqual(
        at(0, { playing: true }),
      );
    });
  });

  describe("tick", () => {
    it("should advance one cycle while playing", () => {
      expect(apply(at(3, { playing: true }), { type: "tick" })).toEqual(
        at(4, { playing: true }),
      );
    });

    it("should do nothing while paused", () => {
      const state = at(3);
      expect(apply(state, { type: "tick" })).toBe(state);
    });

    it("should pause on reaching the end", () => {
      expect(apply(at(9, { playing: true }), { type: "tick" })).toEqual(at(10));
    });

    it("should play through every cycle exactly once", () => {
      let state = apply(createPlayback(3), { type: "play" });
      const positions: number[] = [];
      while (state.playing) {
        state = apply(state, { type: "tick" });
        positions.push(state.position);
      }

      expect(positions).toEqual([1, 2, 3]);
    });
  });

  describe("step", () => {
    it("should move to the next or previous cycle", () => {
      expect(apply(at(3), { type: "step", by: 1 }).position).toBe(4);
      expect(apply(at(3), { type: "step", by: -1 }).position).toBe(2);
    });

    it("should pause at the new position", () => {
      expect(apply(at(3, { playing: true }), { type: "step", by: 1 })).toEqual(
        at(4),
      );
    });

    it("should not go before cycle 0 or beyond the end", () => {
      const start = at(0);
      const end = at(10);
      expect(apply(start, { type: "step", by: -1 })).toBe(start);
      expect(apply(end, { type: "step", by: 1 })).toBe(end);
    });
  });

  describe("seek", () => {
    it("should jump to a moment and pause there", () => {
      expect(
        apply(at(2, { playing: true }), { type: "seek", position: 7 }),
      ).toEqual(at(7));
    });

    it("should clamp to the run and round to a whole cycle", () => {
      expect(apply(at(5), { type: "seek", position: -4 }).position).toBe(0);
      expect(apply(at(5), { type: "seek", position: 99 }).position).toBe(10);
      expect(apply(at(5), { type: "seek", position: 6.6 }).position).toBe(7);
    });

    it("should ignore a position that is not a number", () => {
      const state = at(5, { playing: true });
      expect(apply(state, { type: "seek", position: Number.NaN })).toBe(state);
    });
  });

  describe("restart", () => {
    it("should pause at cycle 0 and keep the speed", () => {
      expect(
        apply(at(6, { playing: true, speed: 3 }), { type: "restart" }),
      ).toEqual(at(0, { speed: 3 }));
    });
  });

  describe("jumpToEnd", () => {
    it("should pause at the final position", () => {
      expect(
        apply(at(3, { playing: true, speed: 2 }), { type: "jumpToEnd" }),
      ).toEqual(at(10, { speed: 2 }));
    });
  });

  describe("setSpeed", () => {
    it("should change speed without pausing or moving", () => {
      expect(
        apply(at(4, { playing: true }), { type: "setSpeed", speed: 4 }),
      ).toEqual(at(4, { playing: true, speed: 4 }));
    });

    it("should ignore an unsupported speed", () => {
      const state = at(4);
      const action = {
        type: "setSpeed",
        speed: 8,
      } as unknown as PlaybackAction;
      expect(apply(state, action)).toBe(state);
    });
  });

  it("should return the same state when nothing changes", () => {
    const state = at(4);
    expect(apply(state, { type: "pause" })).toBe(state);
    expect(apply(state, { type: "seek", position: 4 })).toBe(state);
    expect(apply(state, { type: "setSpeed", speed: 1 })).toBe(state);
  });
});
