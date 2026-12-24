import type { MatchEvent } from "../../core/events";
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
