import os from "node:os";

// Adapters of virtual machines, containers and tunnels, which no other device at home can reach.
const VIRTUAL_ADAPTER = /vethernet|wsl|docker|virtualbox|vmware|hyper-v|tailscale|zerotier|wireguard|^(?:br-|veth|virbr|tun|tap|utun)/i;
/** Home routers mostly hand out the first kind, companies and virtual machines the others. */
const PRIVATE_RANGES = [/^192\.168\./, /^10\./, /^172\.(?:1[6-9]|2\d|3[01])\./];

/** This computer's addresses in the home network, the likeliest first. Public addresses are left out on purpose. */
export function homeNetworkAddresses(): string[] {
  const addresses = Object.entries(os.networkInterfaces())
    .filter(([name]) => !VIRTUAL_ADAPTER.test(name))
    .flatMap(([, entries]) => entries ?? [])
    .filter(({ family, internal }) => family === "IPv4" && !internal)
    .map(({ address }) => address);
  return PRIVATE_RANGES.flatMap((range) => addresses.filter((address) => range.test(address)));
}
