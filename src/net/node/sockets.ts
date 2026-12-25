import { WebSocket, WebSocketServer } from "ws";
import { DEFAULT_PORT, formatAddress, type Address } from "../address";
import { MAX_BACKLOG, SILENCE_MS, type Link } from "../link";
import { MAX_GUEST_MESSAGE_LENGTH, MAX_GUESTS, MAX_MESSAGE_LENGTH } from "../protocol";
import { ipv4Interfaces } from "./interfaces";

const CONNECT_TIMEOUT_MS = 5000;
const PING_MS = 250;

export interface ServerLimits {
  /** A computer that connects has this long to say who it is. */
  introductionMs: number;
  /** One address gets one try per this long, so that nobody guesses the room code. */
  retryMs: number;
  /** Open connections at once, the guests' included. */
  connections: number;
  /** How many of them may be computers that haven't said anything yet, so that these can't fill the room. */
  callers: number;
  /**
   * A guest sends up to 60 messages per second in play. After a gap in the connection many come at once, so they may
   * run up to `messagesAhead` ahead. More than that is a flood, which would keep the host from playing.
   */
  messagesPerSecond: number;
  messagesAhead: number;
  /** Bytes that may wait for a guest whose connection is slow. */
  backlog: number;
}

const CALLERS = 16;
const SERVER_LIMITS: ServerLimits = {
  introductionMs: 5000, retryMs: 500, connections: MAX_GUESTS + CALLERS, callers: CALLERS, messagesPerSecond: 120, messagesAhead: 1200, backlog: MAX_BACKLOG,
};

/** Says of each message whether it still fits. */
function floodGate({ messagesPerSecond, messagesAhead }: ServerLimits): () => boolean {
  let ahead = 0;
  let last = performance.now();
  return () => {
    const now = performance.now();
    ahead = Math.max(0, ahead - ((now - last) / 1000) * messagesPerSecond) + 1;
    last = now;
    return ahead <= messagesAhead;
  };
}

/** After this many pings without any sign of life the connection counts as lost. */
export const MAX_MISSED_PINGS = SILENCE_MS / PING_MS;

function socketLink(socket: WebSocket, pingMs = PING_MS, fits: () => boolean = () => true, maxBacklog = MAX_BACKLOG): Link {
  let closedHere = false;
  // An unplugged cable closes nothing by itself. Pings are counted, not timed, so a computer that was
  // busy or asleep doesn't blame the other one.
  let missed = 0;
  const pings = setInterval(() => {
    if (++missed > MAX_MISSED_PINGS) socket.terminate();
    else if (socket.readyState === WebSocket.OPEN) socket.ping();
  }, pingMs);
  const alive = () => {
    missed = 0;
  };
  socket.on("pong", alive);
  socket.on("ping", alive);
  const link: Link = {
    send: (text) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      if (socket.bufferedAmount > maxBacklog) socket.terminate();
      else socket.send(text);
    },
    close: () => {
      closedHere = true;
      socket.close();
    },
    onMessage: () => {},
    onClose: () => {},
  };
  socket.on("message", (data, isBinary) => {
    alive();
    // A binary message is never ours, and nor is a flood. Empty text is refused like any other bad message.
    if (!closedHere) link.onMessage(isBinary || !fits() ? "" : data.toString());
  });
  socket.on("close", (code) => {
    clearInterval(pings);
    // 1006 means that no goodbye came.
    if (!closedHere) link.onClose(code === 1006);
  });
  // "close" always follows. A connection that breaks says no more than that, but a message that is too long, or isn't
  // one, is refused like any other bad message.
  socket.on("error", ({ code }: NodeJS.ErrnoException) => {
    if (!closedHere && code?.startsWith("WS_ERR_")) link.onMessage("");
  });
  return link;
}

export interface RoomServer {
  port: number;
  /** Where a guest can reach it: every IPv4 address of this computer, a VPN's included. */
  addresses: string[];
  /** Takes nobody in any more. Guests have `patienceMs` to hang up by themselves. */
  close(patienceMs?: number): Promise<void>;
}

/** Listens for guests. Takes any free port if the usual one is in use. */
export async function openRoomServer(onLink: (link: Link) => void, preferredPort = DEFAULT_PORT, changes: Partial<ServerLimits> = {}): Promise<RoomServer> {
  const limits = { ...SERVER_LIMITS, ...changes };
  const server = await listen(preferredPort).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "EADDRINUSE") throw error;
    return listen(0);
  });
  /** Per address, when its next connection may speak. */
  const nextTry = new Map<string, number>();
  let callers = 0;
  server.on("connection", (socket, request) => {
    if (server.clients.size > limits.connections || callers >= limits.callers) return socket.terminate();
    const now = performance.now();
    for (const [address, at] of nextTry) if (at <= now) nextTry.delete(address);
    const address = request.socket.remoteAddress ?? "";
    const wait = Math.max(0, (nextTry.get(address) ?? 0) - now);
    nextTry.set(address, now + wait + limits.retryMs);
    if (wait > 0) {
      socket.pause();
      setTimeout(() => socket.resume(), wait);
    }
    // The room lets the first message decide, so whoever has sent one is either in or gone.
    const silent = setTimeout(() => socket.terminate(), wait + limits.introductionMs);
    callers++;
    let isCaller = true;
    const introduced = () => {
      clearTimeout(silent);
      if (isCaller) callers--;
      isCaller = false;
    };
    socket.once("message", introduced);
    socket.once("close", introduced);
    onLink(socketLink(socket, PING_MS, floodGate(limits), limits.backlog));
  });
  server.on("error", () => {});
  const { port } = server.address() as { port: number };
  return {
    port,
    addresses: localAddresses().map((host) => formatAddress({ host, port })),
    close: (patienceMs = 0) =>
      new Promise((done) => {
        let timer: NodeJS.Timeout;
        const hangUp = () => {
          // Guests have been told already. This is for those who don't answer.
          timer = setTimeout(() => server.clients.forEach((client) => client.terminate()), 500);
          for (const client of server.clients) client.close();
        };
        server.close(() => {
          clearTimeout(timer);
          done();
        });
        if (patienceMs > 0) timer = setTimeout(hangUp, patienceMs);
        else hangUp();
      }),
  };
}

function listen(port: number): Promise<WebSocketServer> {
  return new Promise((done, fail) => {
    const server = new WebSocketServer({ port, maxPayload: MAX_GUEST_MESSAGE_LENGTH });
    server.once("listening", () => done(server));
    server.once("error", fail);
  });
}

function localAddresses(): string[] {
  return ipv4Interfaces().filter(({ internal }) => !internal).map(({ address }) => address);
}

/** Connects to a host. Fails if nobody answers there. */
export function connectTo({ host, port }: Address, timeout = CONNECT_TIMEOUT_MS, pingMs = PING_MS): Promise<Link> {
  return new Promise((done, fail) => {
    const socket = new WebSocket(`ws://${host}:${port}`, { handshakeTimeout: timeout, maxPayload: MAX_MESSAGE_LENGTH });
    socket.once("error", fail);
    socket.once("open", () => {
      socket.off("error", fail);
      done(socketLink(socket, pingMs));
    });
  });
}
