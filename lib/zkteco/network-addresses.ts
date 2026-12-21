import { isIP } from "node:net";
import type { NextRequest } from "next/server";
import { parsePeerIpv4 } from "@/lib/zkteco/device-ip";

export function deviceNetworkAddresses(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const reportedIp = parsePeerIpv4(params.get("IP")) || parsePeerIpv4(params.get("ip")) ||
    parsePeerIpv4(params.get("IPADDR")) || parsePeerIpv4(params.get("IPAddress"));
  const rawPeer = (request.headers.get("x-forwarded-for")?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "").trim();
  const normalizedPeer = rawPeer.replace(/^::ffff:/i, "");
  return { reportedIp, peerIp: isIP(normalizedPeer) ? normalizedPeer : null };
}
