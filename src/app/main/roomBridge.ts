import { MessageChannelMain, type IpcMain, type WebContents } from "electron";
import { parseAddress } from "../../net/address";
import type { Link } from "../../net/link";
import { connectTo, openRoomServer, type RoomServer } from "../../net/node/sockets";
import type { HostResult, JoinResult, PortClosed } from "../shared/bridge";

/** A try that began while the network was down can hang for long after it is back. */
const RETURN_TIMEOUT_MS = 1500;

/**
 * Sockets live here, and rooms live in the page's worker. Every connection gets its own port to the page.
 * On a port, text is a message. A `PortClosed` or null means that the link is closed.
 *
 * Call what it returns before the game quits. Then the others hear that this computer has left, instead of waiting
 * for it to come back.
 */
export function serveRooms(ipc: IpcMain, page: WebContents): () => void {
  const links = new Set<Link>();
  let server: RoomServer | null = null;
  /** A new room waits for the old one, or the usual port would still be taken. */
  let closing: Promise<unknown> = Promise.resolve();
  /** Counts what the page asked for, so an answer that comes too late is dropped. */
  let request = 0;

  const handOver = (link: Link) => {
    const { port1, port2 } = new MessageChannelMain();
    links.add(link);
    const hangUp = () => {
      links.delete(link);
      link.close();
    };
    link.onMessage = (text) => port1.postMessage(text);
    link.onClose = (lost) => {
      links.delete(link);
      port1.postMessage({ lost } satisfies PortClosed);
    };
    port1.on("message", ({ data }) => {
      if (typeof data === "string") link.send(data);
      else hangUp();
    });
    port1.on("close", hangUp);
    port1.start();
    page.postMessage("room:link", null, [port2]);
  };
  const close = async () => {
    closing = Promise.all([closing, server?.close()]);
    server = null;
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
      server = opened;
      return { ok: true, addresses: opened.addresses, port: opened.port };
    } catch {
      return { ok: false };
    }
  });
  ipc.handle("room:join", async (_event, typed: unknown, isReturn: unknown): Promise<JoinResult> => {
    const own = ++request;
    await close();
    const address = typeof typed === "string" ? parseAddress(typed) : null;
    if (!address) return "badAddress";
    try {
      const link = await connectTo(address, isReturn === true ? RETURN_TIMEOUT_MS : undefined);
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
  return () => {
    for (const link of links) link.close();
  };
}
