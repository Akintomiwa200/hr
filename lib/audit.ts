import { isIP } from "node:net";
import { headers } from "next/headers";
import type { Prisma } from "@prisma/client";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";
import { isLoopbackAddress } from "@/lib/ip-display";

const IP_HEADERS = [
  "cf-connecting-ip",
  "x-vercel-forwarded-for",
  "true-client-ip",
  "fly-client-ip",
  "x-real-ip",
  "x-client-ip",
  "x-forwarded-for",
] as const;

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim().replace(/^["']|["']$/g, "");
  if (!candidate || candidate.toLowerCase() === "unknown") return null;

  // Strip brackets and optional port on IPv6: [2001:db8::1]:443
  const bracketed = candidate.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketed) candidate = bracketed[1];

  // Strip optional port on IPv4: 203.0.113.10:54321
  const ipv4WithPort = candidate.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4WithPort) candidate = ipv4WithPort[1];

  // Unwrap IPv4-mapped IPv6 addresses: ::ffff:203.0.113.10
  const mappedIpv4 = candidate.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mappedIpv4) candidate = mappedIpv4[1];

  return isIP(candidate) ? candidate : null;
}

function extractIpFromHeaders(headerStore: Headers): string | null {
  let localIp: string | null = null;
  for (const name of IP_HEADERS) {
    const value = headerStore.get(name);
    if (!value) continue;
    for (const part of value.split(",")) {
      const ip = normalizeIp(part);
      if (ip && !isLoopbackAddress(ip)) return ip;
      if (ip) localIp ??= ip;
    }
  }

  const forwarded = headerStore.get("forwarded");
  if (forwarded) {
    const match = forwarded.match(/for=(?:"([^"]+)"|([^;,\s]+))/i);
    const ip = normalizeIp(match?.[1] ?? match?.[2]);
    if (ip && !isLoopbackAddress(ip)) return ip;
    if (ip) localIp ??= ip;
  }

  return localIp;
}

/** Reads the caller's client IP from the active Next.js request headers. */
export async function resolveRequestIp(): Promise<string | null> {
  try {
    const headerStore = await headers();
    return extractIpFromHeaders(headerStore);
  } catch {
    return null;
  }
}

export const auditModules = [
  "dashboard",
  "employees",
  "departments",
  "teams",
  "attendance",
  "leave",
  "payroll",
  "loans",
  "performance",
  "recruitment",
  "checklist",
  "letters",
  "announcements",
  "holidays",
  "documents",
  "notes",
  "notifications",
  "integrations",
  "subscription",
  "offboarding",
  "resignation",
  "reports",
  "bulk-messaging",
  "bonuses",
  "audit-trail",
] as const;

export type AuditModule = (typeof auditModules)[number];

export const auditActions = [
  "CREATE",
  "UPDATE",
  "DELETE",
  "APPROVE",
  "REJECT",
  "CANCEL",
  "SETTING",
  "RUN",
  "IMPORT",
  "SYNC",
  "OFFBOARD",
  "SUSPEND",
  "ARCHIVE",
  "REACTIVATE",
] as const;

export type AuditAction = (typeof auditActions)[number];

export type AuditActor = Pick<
  SessionUser,
  "id" | "email" | "firstName" | "lastName" | "role" | "companyId" | "platformContext"
>;

export type AuditEntry = {
  actor: AuditActor;
  module: string;
  action: string;
  entityId?: string;
  entityLabel?: string;
  meta?: Record<string, unknown>;
  ipAddress?: string;
};

export function actorDisplayName(actor: AuditActor): string {
  const name = [actor.firstName, actor.lastName].filter(Boolean).join(" ").trim();
  return name || actor.email || actor.id;
}

/** Fire-and-forget write; never throws into the calling route. */
export function audit(entry: AuditEntry) {
  const ipPromise = entry.ipAddress
    ? Promise.resolve(normalizeIp(entry.ipAddress) ?? entry.ipAddress.trim())
    : resolveRequestIp();
  const meta = {
    ...entry.meta,
    ...(entry.actor.platformContext ? { platformAdminContext: true } : {}),
  } as Prisma.InputJsonObject;
  return ipPromise
    .then((ipAddress) =>
      prisma.auditLog.create({
        data: {
          companyId: entry.actor.companyId ?? null,
          actorUserId: entry.actor.id,
          actorName: actorDisplayName(entry.actor),
          actorRole: entry.actor.role,
          action: entry.action,
          module: entry.module,
          entityId: entry.entityId ?? null,
          entityLabel: entry.entityLabel ?? null,
          meta,
          ipAddress,
        },
      })
    )
    .then((row) => {
      broadcastAppEvent("audit_updated", { companyId: row.companyId, id: row.id });
      return row;
    })
    .catch(() => null);
}

export type AuditFilter = {
  companyId?: string | null;
  module?: string;
  action?: string;
  search?: string;
  from?: Date;
  to?: Date;
  limit?: number;
};

function buildAuditWhere(filter: AuditFilter): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};
  if (filter.companyId) where.companyId = filter.companyId;
  if (filter.module) where.module = filter.module;
  if (filter.action) where.action = filter.action;
  if (filter.search) {
    const q = filter.search.toLowerCase();
    where.OR = [
      { actorName: { contains: q, mode: "insensitive" } },
      { entityLabel: { contains: q, mode: "insensitive" } },
      { action: { contains: q, mode: "insensitive" } },
      { module: { contains: q, mode: "insensitive" } },
    ];
  }
  if (filter.from || filter.to) {
    where.createdAt = {};
    if (filter.from) where.createdAt.gte = filter.from;
    if (filter.to) where.createdAt.lte = filter.to;
  }
  return where;
}

export async function listAuditLogs(filter: AuditFilter) {
  const take = Math.min(Math.max(filter.limit ?? 100, 1), 500);
  return prisma.auditLog.findMany({
    where: buildAuditWhere(filter),
    orderBy: { createdAt: "desc" },
    take,
  });
}

export async function countAuditLogs(filter: AuditFilter) {
  return prisma.auditLog.count({ where: buildAuditWhere(filter) });
}

export type AuditSummary = {
  total: number;
  last24h: number;
  uniqueActors: number;
  byModule: { module: string; count: number }[];
  byAction: { action: string; count: number }[];
};

export async function auditSummary(filter: AuditFilter): Promise<AuditSummary> {
  const where = buildAuditWhere(filter);
  const [total, last24h, uniqueActors, byModule, byAction] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.count({ where: { ...where, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
    prisma.auditLog.findMany({ where, select: { actorUserId: true }, distinct: ["actorUserId"] }),
    prisma.auditLog.groupBy({ by: ["module"], where, _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["action"], where, _count: { _all: true } }),
  ]);

  return {
    total,
    last24h,
    uniqueActors: uniqueActors.filter((r) => r.actorUserId).length,
    byModule: byModule
      .sort((a, b) => b._count._all - a._count._all)
      .map((r) => ({ module: r.module, count: r._count._all })),
    byAction: byAction
      .sort((a, b) => b._count._all - a._count._all)
      .map((r) => ({ action: r.action, count: r._count._all })),
  };
}
