import { networkInterfaces } from "node:os";
import { WebSocket, WebSocketServer } from "ws";
import { DEFAULT_PORT, formatAddress, type Address } from "../address";
import type { Link } from "../link";
import { MAX_MESSAGE_LENGTH } from "../protocol";

const CONNECT_TIMEOUT_MS = 5000;

function socketLink(socket: WebSocket): Link {
  let closedHere = false;
  const link: Link = {
    send: (text) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(text);
    },
    close: () => {
      closedHere = true;
      socket.close();
    },
    onMessage: () => {},
    onClose: () => {},
  };
  socket.on("message", (data, isBinary) => {
    // A binary message is never ours. Empty text is refused like any other bad message.
    if (!closedHere) link.onMessage(isBinary ? "" : data.toString());
  });
  socket.on("close", () => {
    if (!closedHere) link.onClose();
  });
  // "close" always follows, and that is what counts.
  socket.on("error", () => {});
  return link;
}

export interface RoomServer {
  port: number;
  /** Where a friend can reach it: every IPv4 address of this computer, a VPN's included. */
  addresses: string[];
  close(): Promise<void>;
}

/** Listens for guests. Takes any free port if the usual one is in use. */
export async function openRoomServer(onLink: (link: Link) => void, preferredPort = DEFAULT_PORT): Promise<RoomServer> {
  const server = await listen(preferredPort).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "EADDRINUSE") throw error;
    return listen(0);
  });
  server.on("connection", (socket) => onLink(socketLink(socket)));
  server.on("error", () => {});
  const { port } = server.address() as { port: number };
  return {
    port,
    addresses: localAddresses().map((host) => formatAddress({ host, port })),
    close: () =>
      new Promise((done) => {
        // Guests have been told already. This is for those who don't answer.
        const timer = setTimeout(() => server.clients.forEach((client) => client.terminate()), 500);
        server.close(() => {
          clearTimeout(timer);
          done();
        });
        for (const client of server.clients) client.close();
      }),
  };
}

function listen(port: number): Promise<WebSocketServer> {
  return new Promise((done, fail) => {
    const server = new WebSocketServer({ port, maxPayload: MAX_MESSAGE_LENGTH });
    server.once("listening", () => done(server));
    server.once("error", fail);
  });
}

function localAddresses(): string[] {
  const all = Object.values(networkInterfaces()).flatMap((addresses) => addresses ?? []);
  return all.filter((address) => address.family === "IPv4" && !address.internal).map((address) => address.address);
}

/** Connects to a host. Fails if nobody answers there. */
export function connectTo({ host, port }: Address, timeout = CONNECT_TIMEOUT_MS): Promise<Link> {
  return new Promise((done, fail) => {
    const socket = new WebSocket(`ws://${host}:${port}`, { handshakeTimeout: timeout, maxPayload: MAX_MESSAGE_LENGTH });
    socket.once("error", fail);
    socket.once("open", () => {
      socket.off("error", fail);
      done(socketLink(socket));
    });
  });
}
