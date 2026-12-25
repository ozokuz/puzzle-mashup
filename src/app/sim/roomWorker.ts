// Runs one online room, the host's or a guest's side of it, away from the UI thread.
import { CpuThreads } from "../../core/cpu/cpuThreads";
import type { Handling } from "../../core/handling";
import { cpuLevels, HOST_COMPUTER, swapFramesOf } from "../../core/room/lobby";
import { activeBoard } from "../../core/swap";
import { GuestRoom } from "../../net/guestRoom";
import { HostRoom } from "../../net/hostRoom";
import type { Link } from "../../net/link";
import type { OnlineRoom, PlayedMatch, RoomState } from "../../net/room";
import type { PortClosed } from "../shared/bridge";
import { startCpuThreads, warmedUp } from "./cpuThreads";
import { FrameClock } from "./frameClock";
import { SeatButtons } from "./heldButtons";
import type { RoomCommand, RoomMessage } from "./roomProtocol";

let room: OnlineRoom | null = null;
/** How a guest wants to come in, until the connection is there. */
let join = { code: "", watches: false };
/** Of the people here. */
let handling: readonly Handling[] = [];
/** By seat of the round. */
const held = new Map<number, SeatButtons>();
/** Whose other boards are on the screen in Swap. Null until the screen has said so. */
let othersShown: ReadonlySet<number> | null = null;
let round = 0;
/** For the host's CPUs. Started once there are any, and kept. */
let threads: CpuThreads | undefined;
const cpuThreads = () => (threads ??= new CpuThreads(startCpuThreads()));

function send(message: RoomMessage): void {
  postMessage(message);
}

function guarded(run: () => void): void {
  try {
    run();
  } catch (error) {
    clock.stop();
    send({ type: "crash", message: error instanceof Error ? (error.stack ?? error.message) : String(error) });
  }
}

function buttonsOf(seat: number): number {
  const own = held.get(seat);
  return own?.next(activeBoard(swapFramesOf(room!.state!.lobby.setup), own.count, room!.frame)) ?? 0;
}

/** Keeps going through pauses and after the round, because the other board may still have frames to show. */
const clock = new FrameClock((due) =>
  guarded(() => {
    if (!room?.state) return;
    for (let i = 0; i < due; i++) room.tick(buttonsOf);
    const views = room.views((seat) => othersShown?.has(seat) ?? true);
    if (views.length === 0) return clock.stop();
    const phase = room.state.phase === "playing" ? "playing" : "finished";
    const { targeting } = room;
    send({ type: "frame", frame: room.frame, phase, views, stats: room.stats(), events: room.takeEvents(), waiting: room.isWaiting, ...(targeting ? { targeting } : {}) });
  }),
);

const onReplay = (match: PlayedMatch) => send({ type: "replay", match });

function onState(state: RoomState): void {
  send({ type: "state", state });
  const hasCpus = state.computer === HOST_COMPUTER && cpuLevels(state.lobby.setup).some((level) => level !== null);
  if (hasCpus) cpuThreads();
  // Someone who comes in late may see a round only after its end.
  if (state.phase !== "lobby" && state.round !== round) {
    round = state.round;
    held.clear();
    othersShown = null;
    clock.stop();
    if (hasCpus) void warmedUp(cpuThreads()).then(() => state.round === round && clock.start());
    else clock.start();
  }
}

/** The main process has the socket at the other end of this port. */
function portLink(port: MessagePort): Link {
  const link: Link = {
    send: (text) => port.postMessage(text),
    close: () => port.postMessage(null),
    onMessage: () => {},
    onClose: () => {},
  };
  port.onmessage = ({ data }: MessageEvent<string | PortClosed>) => guarded(() => (typeof data === "string" ? link.onMessage(data) : link.onClose(data.lost)));
  return link;
}

onmessage = ({ data, ports }: MessageEvent<RoomCommand>) =>
  guarded(() => {
    switch (data.type) {
      case "host": {
        const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
        const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
        const host = new HostRoom({ setup: data.setup, code: data.code, randomSeed, newToken, onState, onReplay, cpuThreads });
        room = host;
        room.setHandling(handling);
        onState(host.state);
        break;
      }
      case "join":
        join = { code: data.code, watches: data.watches };
        break;
      case "link": {
        const link = portLink(ports[0]!);
        if (room instanceof HostRoom) room.accept(link);
        else if (room instanceof GuestRoom) room.reconnect(link);
        else {
          room = new GuestRoom({ link, ...join, onState, onReplay, onEnd: (reason) => send({ type: "ended", reason }), onCutOff: () => send({ type: "cutOff" }) });
          room.setHandling(handling);
        }
        break;
      }
      case "act":
        room?.act(data.action);
        break;
      case "handling":
        handling = data.handling;
        room?.setHandling(handling);
        break;
      case "buttons":
        if (!held.has(data.seat)) held.set(data.seat, new SeatButtons(data.held.length));
        held.get(data.seat)!.set(data.held);
        break;
      case "showOthers":
        othersShown = new Set(data.seats);
        break;
      case "target":
        room?.chooseTarget(data.seat, data.choice);
        break;
      case "leave":
        room?.leave();
        clock.stop();
        break;
    }
  });
