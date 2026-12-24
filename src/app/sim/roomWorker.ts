// Runs one online room, the host's or a guest's side of it, away from the UI thread.
import { CpuThreads } from "../../core/cpu/cpuThreads";
import { cpuLevels, HOST_COMPUTER } from "../../core/room/lobby";
import { GuestRoom } from "../../net/guestRoom";
import { HostRoom } from "../../net/hostRoom";
import type { Link } from "../../net/link";
import type { OnlineRoom, RoomState } from "../../net/room";
import type { PortClosed } from "../shared/bridge";
import { startCpuThreads, warmedUp } from "./cpuThreads";
import { FrameClock } from "./frameClock";
import { HeldButtons } from "./heldButtons";
import type { RoomCommand, RoomMessage } from "./roomProtocol";

let room: OnlineRoom | null = null;
/** How a guest wants to come in, until the connection is there. */
let join = { code: "", watches: false };
/** By seat of the round. */
const held = new Map<number, HeldButtons>();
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

/** Keeps going through pauses and after the round, because the other board may still have frames to show. */
const clock = new FrameClock((due) =>
  guarded(() => {
    if (!room?.state) return;
    for (let i = 0; i < due; i++) room.tick((seat) => held.get(seat)?.next() ?? 0);
    const views = room.views();
    if (views.length === 0) return clock.stop();
    const phase = room.state.phase === "playing" ? "playing" : "finished";
    const { targeting } = room;
    send({ type: "frame", frame: room.frame, phase, views, events: room.takeEvents(), waiting: room.isWaiting, ...(targeting ? { targeting } : {}) });
  }),
);

function onState(state: RoomState): void {
  send({ type: "state", state });
  const hasCpus = state.computer === HOST_COMPUTER && cpuLevels(state.lobby.setup).some((level) => level !== null);
  if (hasCpus) cpuThreads();
  // Someone who comes in late may see a round only after its end.
  if (state.phase !== "lobby" && state.round !== round) {
    round = state.round;
    held.clear();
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
        const host = new HostRoom({ setup: data.setup, code: data.code, randomSeed, newToken, onState, cpuThreads });
        room = host;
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
        else room = new GuestRoom({ link, ...join, onState, onEnd: (reason) => send({ type: "ended", reason }), onCutOff: () => send({ type: "cutOff" }) });
        break;
      }
      case "act":
        room?.act(data.action);
        break;
      case "buttons":
        if (!held.has(data.seat)) held.set(data.seat, new HeldButtons());
        held.get(data.seat)!.set(data.held);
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
