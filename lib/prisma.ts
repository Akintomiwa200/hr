import type { PrismaClient } from "@prisma/client";
import { getPrismaClient } from "@/lib/prisma-client";

export { getPrismaClient } from "@/lib/prisma-client";
export { reconnectPrisma, withPrismaRetry } from "@/lib/prisma-retry";

/** Always resolves through getPrismaClient() so hot-reload picks up new models. */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = Reflect.get(client as object, prop, client);
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(client) : value;
  },
});

function hasDelegate(client: PrismaClient, key: string, method: "findMany" | "count" | "create") {
  const delegate = (client as unknown as Record<string, { findMany?: unknown; count?: unknown; create?: unknown } | undefined>)[key];
  return typeof delegate?.[method] === "function";
}

export function isNotificationModelReady() {
  return hasDelegate(getPrismaClient(), "notification", "findMany");
}

export function isNotificationReadModelReady() {
  return hasDelegate(getPrismaClient(), "notificationRead", "findMany");
}

export function isRecruitmentModelsReady() {
  const client = getPrismaClient();
  return (
    hasDelegate(client, "recruitmentStage", "count") &&
    hasDelegate(client, "recruitmentTag", "count") &&
    hasDelegate(client, "recruitmentSource", "count") &&
    hasDelegate(client, "recruitmentEmailTemplate", "count")
  );
}

export function isApplicationActivityReady() {
  return hasDelegate(getPrismaClient(), "applicationActivity", "create");
}

export function isDocumentFolderModelReady() {
  return hasDelegate(getPrismaClient(), "documentFolder", "findMany");
}

export function isDocumentUploadLinkModelReady() {
  const client = getPrismaClient();
  return (
    hasDelegate(client, "documentUploadLink", "findMany") &&
    hasDelegate(client, "documentFolder", "findMany")
  );
}

export function isChecklistModelsReady() {
  const client = getPrismaClient();
  return (
    hasDelegate(client, "checklistTemplate", "findMany") &&
    hasDelegate(client, "checklistInstance", "findMany") &&
    hasDelegate(client, "checklistTask", "findMany") &&
    hasDelegate(client, "checklistTaskComment", "create")
  );
}

export function isChecklistTaskFileReady() {
  return hasDelegate(getPrismaClient(), "checklistTaskFile", "findMany");
}

export function isPortalTemplateModelReady() {
  const client = getPrismaClient();
  return (
    hasDelegate(client, "portalTemplate", "findMany") &&
    hasDelegate(client, "portalDocument", "findMany")
  );
}

export function isBranchModelsReady() {
  return hasDelegate(getPrismaClient(), "branch", "findMany");
}

export function isNoteModelReady() {
  return hasDelegate(getPrismaClient(), "note", "findMany");
}

export function isCalendarEventModelReady() {
  return hasDelegate(getPrismaClient(), "calendarEvent", "findMany");
}

export function isBirthdayWishModelReady() {
  return hasDelegate(getPrismaClient(), "birthdayWish", "findMany");
}

export function isShiftAssignmentModelReady() {
  return hasDelegate(getPrismaClient(), "shiftAssignment", "findMany");
}

export function isDailyReportModelReady() {
  return hasDelegate(getPrismaClient(), "dailyReport", "findMany");
}

export function isSupportModelReady() {
  const client = getPrismaClient();
  return (
    hasDelegate(client, "supportTicket", "findMany") &&
    hasDelegate(client, "supportMessage", "create")
  );
}

export function isChatModelReady() {
  const client = getPrismaClient();
  return (
    hasDelegate(client, "chatConversation", "findMany") &&
    hasDelegate(client, "chatParticipant", "findMany") &&
    hasDelegate(client, "chatMessage", "create")
  );
}

export function isDemoRequestModelReady() {
  return hasDelegate(getPrismaClient(), "demoRequest", "findMany");
}
