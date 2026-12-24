import { randomBytes } from "node:crypto";
import { createSocket, type Socket } from "node:dgram";
import { networkInterfaces } from "node:os";
import { DEFAULT_PORT, formatAddress } from "../address";
import { MAX_ANNOUNCEMENT_SIZE, readAnnouncement, writeAnnouncement, type FoundRoom } from "../discovery";
import { PROTOCOL_VERSION } from "../protocol";

/** A multicast group for private use. Routers don't pass it on, so it stays on the local network. */
export const DISCOVERY_GROUP = "239.255.47.60";
/** Announcements are UDP and rooms are TCP, so both can have the same number. */
const DISCOVERY_PORT = DEFAULT_PORT;
const ANNOUNCE_MS = 1000;
/** A room is gone after this many announcements that didn't come. */
const MISSED_ANNOUNCEMENTS = 4;
/** Rooms listed at once, in all and from one address. More are ignored, and those on the list stay. */
const MAX_ROOMS = 50;
const MAX_ROOMS_PER_SENDER = 4;

export interface DiscoveryOptions {
  /** The addresses of this computer to use. Read again and again, because networks come and go. */
  interfaces?: () => string[];
  port?: number;
  announceMs?: number;
}

export interface Discovery {
  stop(): void;
}

/** Loopback too, so that two copies of the game find each other without any network. */
function everyInterface(): string[] {
  const all = Object.values(networkInterfaces()).flatMap((addresses) => addresses ?? []);
  return all.filter(({ family }) => family === "IPv4").map(({ address }) => address);
}

/** Tells the local network about a room until stopped. A network that doesn't allow it is left alone. */
export function announceRoom(room: { name: string; port: number }, options: DiscoveryOptions = {}): Discovery {
  const { interfaces = everyInterface, port = DISCOVERY_PORT, announceMs = ANNOUNCE_MS } = options;
  const id = randomBytes(8).toString("hex");
  /** One per address, since each has to name its own. */
  const senders = new Map<string, { socket: Socket; ready: boolean }>();

  const send = (host: string, socket: Socket) => {
    const text = writeAnnouncement({ id, version: PROTOCOL_VERSION, name: room.name, address: formatAddress({ host, port: room.port }) });
    // The callback takes the error of a network that has just gone.
    socket.send(text, port, DISCOVERY_GROUP, () => {});
  };
  const drop = (host: string) => {
    senders.get(host)?.socket.close();
    senders.delete(host);
  };
  const open = (host: string) => {
    const socket = createSocket("udp4");
    const sender = { socket, ready: false };
    senders.set(host, sender);
    socket.on("error", () => {
      if (senders.get(host) === sender) drop(host);
    });
    socket.bind({ address: host, port: 0 }, () => {
      try {
        socket.setMulticastInterface(host);
      } catch {
        return drop(host);
      }
      sender.ready = true;
      send(host, socket);
    });
  };
  const announce = () => {
    const now = new Set(interfaces());
    for (const host of [...senders.keys()]) if (!now.has(host)) drop(host);
    for (const host of now) {
      const sender = senders.get(host);
      if (!sender) open(host);
      else if (sender.ready) send(host, sender.socket);
    }
  };
  announce();
  const timer = setInterval(announce, announceMs);
  return {
    stop: () => {
      clearInterval(timer);
      for (const host of [...senders.keys()]) drop(host);
    },
  };
}

/**
 * Lists the rooms on the local network until stopped, in the order they were found. Reports the list at first
 * and whenever it changes, but not more than a few times per second. Null means that searching isn't possible.
 */
export function searchRooms(onRooms: (rooms: FoundRoom[] | null) => void, options: DiscoveryOptions = {}): Discovery {
  const { interfaces = everyInterface, port = DISCOVERY_PORT, announceMs = ANNOUNCE_MS } = options;
  const rooms = new Map<string, { room: FoundRoom; sender: string; heardAt: number }>();
  const joined = new Set<string>();
  let socket: Socket | null = null;
  let bound = false;
  let reported = "";

  const hear = (data: Buffer, sender: string) => {
    if (data.length > MAX_ANNOUNCEMENT_SIZE) return;
    const room = readAnnouncement(data.toString(), sender);
    if (!room) return;
    const known = rooms.get(room.id);
    // The first address stays for as long as the room is heard there.
    if (known && known.sender !== sender) return;
    if (!known) {
      const fromSender = [...rooms.values()].filter((other) => other.sender === sender).length;
      if (rooms.size >= MAX_ROOMS || fromSender >= MAX_ROOMS_PER_SENDER) return;
    }
    rooms.set(room.id, { room, sender, heardAt: performance.now() });
  };
  const open = () => {
    // Shared, so that every copy of the game on this computer hears everything.
    const own = createSocket({ type: "udp4", reuseAddr: true });
    socket = own;
    own.on("message", (data, { address }) => hear(data, address));
    own.on("error", () => {
      if (socket !== own) return;
      own.close();
      socket = null;
      bound = false;
      joined.clear();
      report();
    });
    own.bind({ port }, () => {
      bound = true;
      join();
      report();
    });
  };
  const join = () => {
    const now = new Set(interfaces());
    for (const host of joined) {
      if (now.has(host)) continue;
      joined.delete(host);
      try {
        socket!.dropMembership(DISCOVERY_GROUP, host);
      } catch {
        // It went with the network.
      }
    }
    for (const host of now) {
      if (joined.has(host)) continue;
      try {
        socket!.addMembership(DISCOVERY_GROUP, host);
        joined.add(host);
      } catch {
        // This network can't do it. Another may.
      }
    }
  };
  const report = () => {
    const list = joined.size > 0 ? [...rooms.values()].map(({ room }) => room) : null;
    const text = JSON.stringify(list);
    if (text === reported) return;
    reported = text;
    onRooms(list);
  };
  open();
  const refresh = setInterval(() => {
    if (!socket) open();
    else if (bound) join();
  }, announceMs);
  const check = setInterval(() => {
    const oldest = performance.now() - announceMs * MISSED_ANNOUNCEMENTS;
    for (const [id, { heardAt }] of rooms) if (heardAt < oldest) rooms.delete(id);
    if (bound) report();
  }, announceMs / 4);
  return {
    stop: () => {
      clearInterval(refresh);
      clearInterval(check);
      const own = socket;
      socket = null;
      own?.close();
    },
  };
}
