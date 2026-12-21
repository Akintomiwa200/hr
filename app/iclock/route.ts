import { NextRequest } from "next/server";
import { iclockOk } from "@/lib/zkteco/protocol";
import { heartbeatBySerial, ingestAttLog, rememberDeviceNetworkAddresses } from "@/lib/zkteco/service";
import { looksLikeAttLog } from "@/lib/zkteco/protocol";
import { deviceNetworkAddresses } from "@/lib/zkteco/network-addresses";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function readBody(request: NextRequest) {
  try {
    return await request.text();
  } catch {
    return "";
  }
}

/** Some firmware probes /iclock before /iclock/cdata. */
export async function GET(request: NextRequest) {
  const sn = request.nextUrl.searchParams.get("SN")?.trim();
  if (sn) {
    await heartbeatBySerial(sn).catch(() => undefined);
    await rememberDeviceNetworkAddresses(sn, deviceNetworkAddresses(request)).catch(() => undefined);
  }
  return iclockOk();
}

export async function POST(request: NextRequest) {
  const sn = request.nextUrl.searchParams.get("SN")?.trim();
  const peerIp = deviceNetworkAddresses(request).peerIp;
  if (sn) await rememberDeviceNetworkAddresses(sn, deviceNetworkAddresses(request)).catch(() => undefined);
  const body = await readBody(request);
  const table = (request.nextUrl.searchParams.get("table") ?? "").toUpperCase();
  const stamp = request.nextUrl.searchParams.get("Stamp") ?? undefined;

  if (sn && (table === "ATTLOG" || looksLikeAttLog(body))) {
    await ingestAttLog(sn, body, stamp, peerIp);
    return iclockOk();
  }

  if (sn) void heartbeatBySerial(sn, peerIp).catch(() => undefined);
  return iclockOk();
}
