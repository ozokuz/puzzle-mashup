import { randomInt } from "node:crypto";
import { MessageChannelMain, type IpcMain, type WebContents } from "electron";
import { parseAddress } from "../../net/address";
import type { Link } from "../../net/link";
import { announceRoom, searchRooms, type Discovery, type DiscoveryOptions } from "../../net/node/discovery";
import { connectTo, openRoomServer, type RoomServer } from "../../net/node/sockets";
import type { HostResult, JoinResult, PortClosed } from "../shared/bridge";

/** Says nothing about the computer or its owner. The lobby shows it, so the host can tell friends. */
const randomName = () => `Room ${randomInt(100, 1000)}`;

/**
 * Sockets live here, and rooms live in the page's worker. Every connection gets its own port to the page.
 * On a port, text is a message. A `PortClosed` or null means that the link is closed.
 */
export function serveRooms(
  ipc: IpcMain,
  page: WebContents,
  /** Whether the host lets their room be found. Call `settingsChanged` when that may have changed. */
  isFindable: () => boolean,
  discovery: DiscoveryOptions = {},
): { settingsChanged(): void } {
  let server: (RoomServer & { name: string }) | null = null;
  let announcement: Discovery | null = null;
  let search: Discovery | null = null;
  /** A new room waits for the old one, or the usual port would still be taken. */
  let closing: Promise<unknown> = Promise.resolve();
  /** Counts what the page asked for, so an answer that comes too late is dropped. */
  let request = 0;

  const handOver = (link: Link) => {
    const { port1, port2 } = new MessageChannelMain();
    link.onMessage = (text) => port1.postMessage(text);
    link.onClose = (lost) => port1.postMessage({ lost } satisfies PortClosed);
    port1.on("message", ({ data }) => {
      if (typeof data === "string") link.send(data);
      else link.close();
    });
    port1.on("close", () => link.close());
    port1.start();
    page.postMessage("room:link", null, [port2]);
  };
  /** Only an open room announces itself, and only if the host wants that. */
  const updateAnnouncement = () => {
    if (server && isFindable()) announcement ??= announceRoom(server, discovery);
    else {
      announcement?.stop();
      announcement = null;
    }
  };
  const close = async () => {
    closing = Promise.all([closing, server?.close()]);
    server = null;
    updateAnnouncement();
    await closing;
  };

  ipc.handle("room:host", async (): Promise<HostResult> => {
    const own = ++request;
    await close();
    if (own !== request) return { ok: false };
    try {
      const opened = await openRoomServer(handOver);
      if (own !== request) {
        await opened.close();
        return { ok: false };
      }
      server = { ...opened, name: randomName() };
      updateAnnouncement();
      return { ok: true, addresses: opened.addresses, port: opened.port, name: server.name };
    } catch {
      return { ok: false };
    }
  });
  ipc.handle("room:join", async (_event, typed: unknown): Promise<JoinResult> => {
    const own = ++request;
    await close();
    const address = typeof typed === "string" ? parseAddress(typed) : null;
    if (!address) return "badAddress";
    try {
      const link = await connectTo(address);
      if (own !== request) {
        link.close();
        return "cancelled";
      }
      handOver(link);
      return "connected";
    } catch {
      return own === request ? "unreachable" : "cancelled";
    }
  });
  ipc.handle("room:close", () => {
    request++;
    return close();
  });

  const stopSearch = () => {
    search?.stop();
    search = null;
  };
  ipc.handle("search:start", () => {
    stopSearch();
    search = searchRooms((rooms) => {
      if (!page.isDestroyed()) page.send("search:rooms", rooms);
    }, discovery);
  });
  ipc.handle("search:stop", stopSearch);
  return { settingsChanged: updateAnnouncement };
}
