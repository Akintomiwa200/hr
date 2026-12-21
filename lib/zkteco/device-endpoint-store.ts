import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DEFAULT_ZK_PORT, deviceInfoAddresses } from "@/lib/zkteco/device-ip";

export type DeviceEndpoint = {
  ipAddress: string | null;
  commPort: number;
  reportedIpAddress?: string | null;
  peerIpAddress?: string | null;
  reportedAddresses?: { label: string; address: string }[];
};

/** Raw SQL so a stale Prisma client (dev hot-reload) can still read the new columns. */
export async function loadDeviceEndpoints(ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, DeviceEndpoint>();
  if (unique.length === 0) return map;

  const rows = await prisma.$queryRaw<Array<{ id: string; ipAddress: string | null; commPort: number | null; reportedIpAddress: string | null; peerIpAddress: string | null; deviceInfo: string | null }>>(
    Prisma.sql`SELECT id, "ipAddress", "commPort", "reportedIpAddress", "peerIpAddress", "deviceInfo" FROM "AttendanceDevice" WHERE id IN (${Prisma.join(unique)})`
  );

  for (const row of rows) {
    map.set(row.id, {
      ipAddress: row.ipAddress,
      commPort: row.commPort ?? DEFAULT_ZK_PORT,
      reportedIpAddress: row.reportedIpAddress,
      peerIpAddress: row.peerIpAddress,
      reportedAddresses: deviceInfoAddresses(row.deviceInfo),
    });
  }
  return map;
}

export async function loadDeviceEndpoint(id: string): Promise<DeviceEndpoint> {
  const map = await loadDeviceEndpoints([id]);
  return map.get(id) ?? { ipAddress: null, commPort: DEFAULT_ZK_PORT };
}

export async function saveDeviceEndpoint(id: string, ip: string | null, port: number) {
  await prisma.$executeRaw(
    Prisma.sql`UPDATE "AttendanceDevice" SET "ipAddress" = ${ip}, "commPort" = ${port} WHERE id = ${id}`
  );
}

/** Keep the connection address separate from the configured hardware endpoint. */
export async function rememberDevicePeerIp(id: string, ip: string) {
  await prisma.$executeRaw(
    Prisma.sql`UPDATE "AttendanceDevice" SET "peerIpAddress" = ${ip} WHERE id = ${id} AND "peerIpAddress" IS DISTINCT FROM ${ip}`
  );
}

export async function rememberDeviceReportedIp(id: string, ip: string) {
  await prisma.$executeRaw(
    Prisma.sql`UPDATE "AttendanceDevice" SET "reportedIpAddress" = ${ip} WHERE id = ${id} AND "reportedIpAddress" IS DISTINCT FROM ${ip}`
  );
}

export function withDeviceEndpoint<T extends { id: string }>(
  device: T,
  endpoint: DeviceEndpoint | undefined
) {
  return {
    ...device,
    ipAddress: endpoint?.ipAddress ?? null,
    commPort: endpoint?.commPort ?? DEFAULT_ZK_PORT,
    reportedIpAddress: endpoint?.reportedIpAddress ?? null,
    peerIpAddress: endpoint?.peerIpAddress ?? null,
    reportedAddresses: endpoint?.reportedAddresses ?? [],
  };
}
