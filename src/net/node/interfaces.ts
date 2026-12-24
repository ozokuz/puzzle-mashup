import { networkInterfaces, type NetworkInterfaceInfo } from "node:os";

/** This computer's IPv4 addresses right now. The `internal` ones, such as loopback, reach only itself. */
export function ipv4Interfaces(): NetworkInterfaceInfo[] {
  return Object.values(networkInterfaces()).flatMap((infos) => infos ?? []).filter(({ family }) => family === "IPv4");
}
