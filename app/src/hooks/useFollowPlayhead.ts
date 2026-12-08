import { useEffect, type RefObject } from "react";

// Room kept between the playhead and either edge of the visible timeline.
const EDGE_MARGIN = 64;

/**
 * Scrolls a timeline sideways so the playhead stays in view whenever it moves.
 * While playing forward this keeps the newest cycle near the right edge, so
 * history extends to the left (FR-012). Playing scrolls instantly, since a
 * smooth scroll restarted every tick never catches up; a step or seek glides
 * there unless the user prefers reduced motion.
 */
export function useFollowPlayhead(
  scrollerRef: RefObject<HTMLElement | null>,
  playheadRef: RefObject<HTMLElement | null>,
  /** The sticky label column, which covers the left of the scroller. */
  labelColumnRef: RefObject<HTMLElement | null>,
  position: number,
  playing: boolean,
) {
  useEffect(() => {
    const scroller = scrollerRef.current;
    const playhead = playheadRef.current;
    if (!scroller || !playhead) return;

    const scrollerLeft = scroller.getBoundingClientRect().left;
    const visibleLeft =
      scrollerLeft + (labelColumnRef.current?.offsetWidth ?? 0) + EDGE_MARGIN;
    const visibleRight = scrollerLeft + scroller.clientWidth - EDGE_MARGIN;
    const x = playhead.getBoundingClientRect().left;

    const offset =
      x < visibleLeft
        ? x - visibleLeft
        : x > visibleRight
          ? x - visibleRight
          : 0;
    if (offset === 0) return;

    const smooth =
      !playing &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({ left: offset, behavior: smooth ? "smooth" : "auto" });
  }, [scrollerRef, playheadRef, labelColumnRef, position, playing]);
}
