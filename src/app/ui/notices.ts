import type { BoardView } from "../../core/boardView";
import type { CapsuleClearDetails, ClearDetails, FusionClearDetails, MatchEvent, PanelClearDetails, PopDetails } from "../../core/events";

/** A clear notice on one board. */
export interface Notice {
  lines: string[];
  /** 1 at first, fading to 0. */
  strength: number;
  /** Its size as it pops in. 1 once it has. Left out for 1. */
  scale?: number;
}

const SHOWN_FRAMES = 80;
const FADE_FRAMES = 20;
/** A notice grows from half its size to a little too large, and then goes back to its own. */
const GROW_FRAMES = 5;
const SHRINK_FRAMES = 5;
const SMALLEST = 0.5;
const LARGEST = 1.18;
const LINE_NAMES = ["", "Single", "Double", "Triple", "Quad"];

/** The size of something that popped in this many frames ago. */
export function popScale(age: number): number {
  if (age < GROW_FRAMES) return SMALLEST + (age / GROW_FRAMES) * (LARGEST - SMALLEST);
  return 1 + (LARGEST - 1) * Math.max(0, 1 - (age - GROW_FRAMES) / SHRINK_FRAMES);
}

function wording({ lines, spin, combo, backToBack, perfectClear }: ClearDetails): string[] {
  const size = LINE_NAMES[lines]!;
  return [
    { none: size, tSpin: `T-spin ${size}`, mini: `T-spin mini ${size}`, other: `Spin ${size}` }[spin],
    ...(backToBack >= 2 ? ["Back-to-back"] : []),
    ...(combo >= 2 ? [`Combo ${combo}`] : []),
    ...(perfectClear ? ["Perfect clear"] : []),
  ];
}

function popWording({ chain, allClear }: PopDetails): string[] {
  return [chain >= 2 ? `${chain}-chain` : "Pop", ...(allClear ? ["All clear"] : [])];
}

function capsuleWording({ chain, totalLines, viruses, emptied }: CapsuleClearDetails): string[] {
  return [
    totalLines === 1 ? "1 line" : `${totalLines} lines`,
    ...(chain >= 2 ? [`${chain}-chain`] : []),
    ...(viruses > 0 ? [viruses === 1 ? "1 virus" : `${viruses} viruses`] : []),
    ...(emptied ? ["Bottle emptied"] : []),
  ];
}

/** Three panels are too common to announce. Combos and chains are what counts. */
function panelWording({ panels, chain }: PanelClearDetails): string[] {
  return [...(chain >= 2 ? [`${chain}-chain`] : []), ...(panels >= 4 ? [`Combo ${panels}`] : [])];
}

/** Lines, or a pop when nothing else says what cleared, and the chain that every clear extends. */
function fusionWording({ chain, lines, viruses }: FusionClearDetails): string[] {
  return [...(chain >= 2 ? [`${chain}-chain`] : []), ...(lines > 0 ? [LINE_NAMES[lines] ?? `${lines} lines`] : chain === 1 ? ["Pop"] : []), ...(viruses > 0 ? [viruses === 1 ? "1 virus" : `${viruses} viruses`] : [])];
}

/**
 * The newest clear notice of each seat's board. Ages in match frames, so pausing holds it. In Swap a notice goes with
 * its board, and what the boards that were left still clear isn't announced over the active one.
 */
export class Notices {
  private readonly newest = new Map<number, { lines: string[]; frame: number }>();
  /** No more frames come, so a notice has its own size at once. */
  private isOver = false;

  /** `views` are those after the events. */
  add(events: readonly MatchEvent[], frame: number, views: readonly BoardView[]): void {
    for (const event of events) {
      if (event.type === "roundOver") this.isOver = true;
      if (event.type === "swapped") this.newest.delete(event.seat);
      if ("board" in event && event.board !== views[event.seat]!.swap?.active) continue;
      if (event.type === "linesCleared") this.newest.set(event.seat, { lines: wording(event), frame });
      if (event.type === "blobsPopped") this.newest.set(event.seat, { lines: popWording(event), frame });
      if (event.type === "fusionCleared") this.newest.set(event.seat, { lines: fusionWording(event), frame });
      if (event.type === "capsulesCleared") this.newest.set(event.seat, { lines: capsuleWording(event), frame });
      if (event.type === "panelsCleared" && panelWording(event).length > 0) {
        this.newest.set(event.seat, { lines: panelWording(event), frame });
      }
    }
  }

  at(frame: number, seats: number): (Notice | null)[] {
    return Array.from({ length: seats }, (_, seat) => {
      const notice = this.newest.get(seat);
      const left = notice ? notice.frame + SHOWN_FRAMES - frame : 0;
      return left > 0 ? { lines: notice!.lines, strength: Math.min(1, left / FADE_FRAMES), scale: this.isOver ? 1 : popScale(SHOWN_FRAMES - left) } : null;
    });
  }
}
