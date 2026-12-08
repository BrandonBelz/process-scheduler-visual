# Frontend integration plan

The app is a single page with two views: configuration and simulation. `App`
holds the workload being edited and the current run, and switches views with
state rather than a router.

## 1. Connect results to core statistics (done)

`runSimulations` produces the histories for `ProcessTimeline`, and
`calculateAllStatistics` produces the `Statistic[]` that `ResultsTable` renders
in API order, joined by program ID. Calculation rules stay in core.

## 2. Configuration view with one policy (done)

- **Policy:** choose one policy from `getPolicies()` and show its description.
  Edit only the fields it lists through `getConfigFields()`; an empty list means
  no settings. Each field carries its own label and limits. Build the run with
  `makePolicyInstance(policy, id, config)`.
- **Programs:** 1–10 programs with CPU cycles (1–20), arrival time (0–20), and
  optional I/O interval and length (1–10 each). Users can add, reorder, and
  remove programs. Labels follow list position (P0, P1, …), and program IDs are
  assigned by position when the run starts; React keys are separate stable IDs.
  The UI calls these "processes"; code and core keep the name `Program`.
- **Validation:** `validateWorkload` in core takes the raw text of every field
  and returns either runnable programs and config or a message per field.
  Missing, nonnumeric, fractional, and out-of-range values show beside the
  field; disabled I/O fields are ignored; Run stays disabled until the workload
  is valid (FR-020, FR-027).
- **Running:** each Run recomputes from the current configuration, and Back
  discards the run, so stale results are never shown (FR-005). Configuration is
  kept while switching views (FR-021). Calculation errors are caught and shown
  on the configuration view (NFR-010). A fresh visit starts with a prefilled
  example (FR-019).

## 3. Multiple policy instances and comparison (done)

- **Instances:** the single policy becomes a list of 1–5 instances (FR-020),
  each with its own policy and settings. Users can add, reorder, and remove
  them; Add suggests a policy not yet in the list. Instance IDs follow list
  position when the run starts, and React keys are separate stable IDs, as with
  programs. The prefilled example runs FIFO and Round Robin. Settings reset to
  the policy's defaults when the policy changes.
- **Config fields:** each policy declares its settings through
  `getConfigFields()` as one of two kinds. A `number` field is a whole number
  with limits; marked `optional`, it gets an on/off switch, and while off its
  input keeps its text but is disabled, skips validation, and leaves the value
  `undefined` in the config (MLFQ's allotment and boost interval). A `toggle`
  field is an on/off switch stored as a boolean, such as "Allow overlap"
  (`allowOverlap`), which every non-preemptive policy declares. Both kinds of
  switch use the shared `Toggle` component.
- **Labels:** `numberPolicyNames` in core numbers policies that appear more than
  once, in list order, and `labelPolicyInstances` adds their settings, for
  example `Round Robin #2 (Time slice: 5)` (FR-026). A number switched off reads
  `Allotment: off`; a toggle is named only while off, by its `offLabel`, as in
  `FIFO (No overlap)`. The configuration view
  shows the numbered names, since the settings are visible beside them.
- **Validation:** `validateWorkload` takes a `policies` list and returns
  `policyConfigs` and per-instance errors, index-aligned with the input, plus a
  count message.
- **Overview:** with more than one instance, `PolicyOverview` shows one row per
  instance on a shared cycle axis, with a line at every moment through all rows.
  Each cell shows the running process; when nothing runs, it lists the blocked
  processes (two, then `+n`), or shows idle. `summarizeCpuCycles` in core
  derives this from the histories and pads shorter runs as completed, for
  display only (FR-001, FR-017). Per-process rows are not shown here. A results
  table per instance follows, unchanged for now.
- **Process colors:** running cells take a fixed per-process color (P0–P7, from
  a palette checked for color-blind separation between neighbors; P8 and P9
  share a neutral fill), and the label always names the process, so color is
  never the only cue (NFR-006). Blocked cells are striped and neutral, with a
  colored dot per process. The detail view shows the same color beside each
  process label.
- **Detail:** selecting an instance in the overview shows every process for
  that instance in `ProcessTimeline`, with its results table. A run with one
  instance opens in this view. Policy and process labels stay in view while
  either grid scrolls sideways.
- **Comparison:** a second tab shows `ComparisonTable`: mean statistics per
  instance, then each statistic per process with a column per instance
  (FR-006). Switching tabs keeps the run; Back discards it.

## 4. Shared playback

One playback position is shared by every policy run and by both tabs
(FR-001, FR-011). It is delivered in three pull requests, each of which leaves
the app working. The controls and the timeline changes ship together, so the
controls never appear without moving the timelines.

- **Position:** a moment from 0 to the end, the length of the longest run,
  matching the axis labels. At moment _k_, cycles 0 to _k_ − 1 are shown. A run
  opens paused at 0 at one cycle per second (FR-005). Playback pauses by itself
  at the end, and playing from the end starts over. Stepping, seeking, restart,
  and jumping to the end pause at the new position. Speeds are 1–4 cycles per
  second. Playback never changes histories or statistics (NFR-003).
- **State (1, done):** `playbackReducer` in `core/playback.ts` holds these
  rules and is unit tested. `usePlayback` in `hooks/` wraps it with a timer
  that schedules one tick per cycle and exposes stable control callbacks.
- **Controls (2, this change):** `PlaybackControls` is a sticky toolbar under
  the simulation header, shared by both tabs and both timelines: restart,
  previous cycle, play/pause (Replay at the end), next cycle, jump to end, a
  slider for seeking, a `Time k / end` readout, and a 1×–4× speed selector. It
  follows Material Design with CSS modules rather than MUI: 40px circular icon
  buttons with hover, focus, and pressed state layers; play/pause as the one
  filled 48px button; controls disabled at 38% opacity at either end; a
  continuous slider; single-select segmented buttons with a check on the
  selected speed; plain inverse tooltips naming each shortcut; and Material
  Icons paths inline. Space plays or pauses, ←/→ step, and Home/End restart or
  jump to the end, except where the focused control uses the key itself (Space
  on a button, arrows on the slider). A polite live region announces the time
  whenever playback is paused, but not every tick while playing. The state
  lives in `SimulationView`, which unmounts on Back, so every run starts fresh
  (FR-005).
- **Timelines (2, this change):** `PolicyOverview` and `ProcessTimeline` share
  one axis length, the longest run (`runLength` in `core/cpuTimeline.ts`), and
  render cells only before the playhead; the axis keeps its full length so the
  size of the run stays visible. Shorter runs and finished processes pad as
  completed, for display only (FR-017). The playhead is an accent line through
  every row with a filled label above it. Moment labels are buttons that seek
  there; they skip the tab order, since the slider is the keyboard route.
  `useFollowPlayhead` scrolls the grid to keep the playhead in view (FR-012):
  instantly while playing, so the newest cycle stays pinned near the right edge
  and history moves left, and smoothly after a step or seek unless the user
  prefers reduced motion. `ProcessTimeline` now places every cell explicitly so
  the playhead line can span its rows.
- **Results (3):** until the end is reached, the results tables and the
  comparison tab show "Results appear when playback finishes" with a Jump to
  end button (FR-016).

## 5. Process editing modal

Move process editing on the configuration view into a modal. Save keeps the
edits and Cancel discards them, and the page shows the saved processes as a
compact summary.

## Where things live

| Path                          | Contents                                                                                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/validation.ts`          | Input limits and `validateWorkload`                                                                                                                                  |
| `workloadDraft.ts`            | Form state types, the prefilled example, config field labels                                                                                                         |
| `views/ConfigurationView.tsx` | Policy and program editing, Run                                                                                                                                      |
| `core/cpuTimeline.ts`         | `summarizeCpuCycles`, the per-cycle summary for the overview                                                                                                         |
| `core/playback.ts`            | `playbackReducer`, the playback rules                                                                                                                                |
| `hooks/usePlayback.ts`        | Playback state with its timer and controls                                                                                                                           |
| `hooks/useFollowPlayhead.ts`  | Keeps a timeline's playhead scrolled into view                                                                                                                       |
| `views/SimulationView.tsx`    | Overview, detail, and comparison for a finished run                                                                                                                  |
| `components/`                 | `PolicySettings`, `PolicyTags`, `ProgramEditor`, `NumberField`, `Toggle`, `PlaybackControls`, `PolicyOverview`, `ProcessTimeline`, `ResultsTable`, `ComparisonTable` |

## Testing

There are no automated frontend tests for now, and CI coverage applies to core
only. Keep logic that needs tests (simulation, statistics, validation) in core,
and check the views by hand in Chrome and Firefox.

## Open items

- The arrival range of 0–20 is a placeholder; FR-014 does not define one.
- Policies are identified by display name; import/export (FR-028) will need a
  stable key.
- Section 9 of the requirements still lists import/export as excluded, which
  contradicts FR-028.
- `architecture.mmd` still names `getAvailablePolicies()` and FCFS/SPN.
- FR-001 and section 6 of the requirements describe stacked per-process views
  for every policy; the multi-policy view now shows only the CPU's process per
  cycle, with per-process detail one policy at a time.
- Results are still shown for every instance on the overview; their layout is
  expected to change.

Acceptance details remain in [requirements.md](requirements.md), especially
FR-005–FR-006, FR-011, FR-016–FR-022, FR-024, FR-026–FR-027, and section 6.
