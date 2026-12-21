import { networkInterfaces } from "node:os";
import { isLoopbackAddress } from "@/lib/ip-display";

/** Current server addresses are useful when inspecting local development requests. */
export function localServerAddressesForConnection(ip: string | null | undefined) {
  if (process.env.NODE_ENV !== "development" || !isLoopbackAddress(ip)) return [];
  return Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses ?? [])
      .filter((address) => address.family === "IPv4" && !address.internal && !address.address.startsWith("169.254."))
      .map((address) => ({ name, address: address.address }))
  );
}
