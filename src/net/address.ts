/** Used unless something else has it. Then the address shows which port the room got. */
export const DEFAULT_PORT = 47600;

export interface Address {
  host: string;
  port: number;
}

/** "192.168.1.5", "my-pc:5000", "[::1]:5000" or a bare IPv6 address. Null if it can't be one. */
export function parseAddress(typed: string): Address | null {
  const text = typed.trim();
  const isBareIpv6 = (text.match(/:/g) ?? []).length > 1 && !text.startsWith("[");
  const match = isBareIpv6 ? [text, text, undefined] : /^(\[[0-9a-fA-F:.]+\]|[^\s:/?#@[\]]+)(?::(\d{1,5}))?$/.exec(text);
  if (!match || !/^[\w.:[\]-]+$/.test(match[1]!)) return null;
  const host = isBareIpv6 ? `[${text}]` : match[1]!;
  const port = match[2] === undefined ? DEFAULT_PORT : Number(match[2]);
  return port >= 1 && port <= 65535 ? { host, port } : null;
}

export function formatAddress({ host, port }: Address): string {
  return port === DEFAULT_PORT ? host : `${host}:${port}`;
}
