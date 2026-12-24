import type { BoardView } from "../../core/boardView";
import type { MatchEvent } from "../../core/events";
import { FRAMES_PER_SECOND } from "../../core/longRounds";
import { SWAP_WARNING_FRAMES } from "../../core/swap";
import type { SoundPlayer } from "./soundPlayer";

/** From this link on, a chain sounds bigger. */
const BIG_CHAIN = 3;
/** From this many panels on, one clear does. */
const BIG_COMBO = 6;

/** Plays what one simulation message calls for. Each sound plays at most once per message. */
export function playMatchSounds(player: SoundPlayer, events: readonly MatchEvent[]): void {
  const has = (type: MatchEvent["type"]) => events.some((event) => event.type === type);
  const clear = events.find((event) => event.type === "linesCleared");

  if (has("toppedOut")) player.play("topOut");
  if (has("garbageLanded")) player.play("garbage");
  if (clear) {
    const special = clear.lines === 4 || clear.spin !== "none";
    player.play(clear.perfectClear ? "perfectClear" : special ? "bigClear" : "clear", Math.max(0, clear.combo - 1));
  }
  const popped = events.findLast((event) => event.type === "blobsPopped");
  if (popped) {
    player.play(popped.allClear ? "perfectClear" : popped.chain >= BIG_CHAIN ? "bigClear" : "clear", popped.chain - 1);
  }
  const cleared = events.findLast((event) => event.type === "capsulesCleared");
  if (cleared) {
    player.play(cleared.emptied ? "perfectClear" : cleared.totalLines >= 2 ? "bigClear" : "clear", cleared.chain - 1);
  }
  const link = events.findLast((event) => event.type === "fusionCleared");
  if (link) player.play(link.chain >= BIG_CHAIN || link.lines === 4 ? "bigClear" : "clear", link.chain - 1);
  if (has("virusesRaised")) player.play("raise");
  const panels = events.findLast((event) => event.type === "panelsCleared");
  if (panels) player.play(panels.chain >= BIG_CHAIN || panels.panels >= BIG_COMBO ? "bigClear" : "clear", panels.chain - 1);
  if (has("panelsSwapped")) player.play("swap");
  if (has("hardDropped")) player.play("hardDrop");
  else if (has("pieceLocked")) player.play("lock");
  if (has("pieceHeld")) player.play("hold");
  if (has("pieceRotated") || has("pieceShifted")) player.play("rotate");
  if (has("pieceMoved")) player.play("move");
}

/**
 * In Swap, the last seconds of each turn and the swap itself, for the people here only. `before` and `views`
 * are what they saw last and see now.
 */
export function playSwapSounds(
  player: Pick<SoundPlayer, "play">,
  events: readonly MatchEvent[],
  before: readonly BoardView[],
  views: readonly BoardView[],
  people: readonly number[],
): void {
  if (events.some((event) => event.type === "swapped" && people.includes(event.seat))) player.play("gameSwap");
  // Everyone here swaps at the same moment, so anyone still playing will do.
  const seat = people.find((own) => views[own]?.alive);
  if (seat === undefined) return;
  const [last, now] = [secondsToSwap(before[seat]), secondsToSwap(views[seat])];
  if (now < last && now > 0 && now * FRAMES_PER_SECOND <= SWAP_WARNING_FRAMES) player.play("swapWarning", SWAP_WARNING_FRAMES / FRAMES_PER_SECOND - now);
}

/** Begun seconds, as the warning on the board counts them. */
const secondsToSwap = (view: BoardView | undefined) => Math.ceil((view?.swap?.framesLeft ?? 0) / FRAMES_PER_SECOND);
