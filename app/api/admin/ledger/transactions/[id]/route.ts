import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPlatformPermission } from "@/lib/platform-control";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";
import {
  isMoney,
  optionalText,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from "@/lib/billing-ledger";

type Context = { params: Promise<{ id: string }> };

async function guard() {
  const session = await getSession();
  if (!session || !hasPlatformPermission(session, "platform.billing.manage")) return null;
  return session;
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const session = await guard();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  const { id } = await params;

  const existing = await prisma.transaction.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const data: Record<string, unknown> = {};

  if (body.amount !== undefined) {
    if (!isMoney(body.amount) || body.amount <= 0) {
      return NextResponse.json({ error: "A positive transaction amount is required" }, { status: 400 });
    }
    data.amount = body.amount;
  }
  if (body.currency !== undefined) data.currency = optionalText(body.currency, 8)?.toUpperCase() ?? existing.currency;
  if (body.type !== undefined) {
    if (!TRANSACTION_TYPES.includes(body.type as never)) {
      return NextResponse.json({ error: "Invalid transaction type" }, { status: 400 });
    }
    data.type = body.type;
  }
  if (body.status !== undefined) {
    if (!TRANSACTION_STATUSES.includes(body.status as never)) {
      return NextResponse.json({ error: "Invalid transaction status" }, { status: 400 });
    }
    data.status = body.status;
  }
  if (body.provider !== undefined) data.provider = optionalText(body.provider, 80) ?? "manual";
  if (body.method !== undefined) data.method = optionalText(body.method, 80);
  if (body.description !== undefined) data.description = optionalText(body.description, 2000);
  if (body.referenceNote !== undefined) data.referenceNote = optionalText(body.referenceNote, 500);
  if (body.reference !== undefined) {
    const reference = optionalText(body.reference, 120);
    if (!reference) return NextResponse.json({ error: "Reference is required" }, { status: 400 });
    data.reference = reference;
  }
  if (body.happenedAt !== undefined) {
    const happenedAt = new Date(String(body.happenedAt));
    if (Number.isNaN(happenedAt.getTime())) {
      return NextResponse.json({ error: "Invalid transaction date" }, { status: 400 });
    }
    data.happenedAt = happenedAt;
  }
  if (body.invoiceId !== undefined) {
    if (!body.invoiceId) data.invoiceId = null;
    else {
      const invoice = await prisma.invoice.findUnique({ where: { id: String(body.invoiceId) } });
      if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
      if (invoice.companyId !== existing.companyId) {
        return NextResponse.json({ error: "Invoice belongs to a different company" }, { status: 400 });
      }
      data.invoiceId = invoice.id;
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const transaction = await prisma.transaction.update({
    where: { id },
    data,
    include: {
      company: { select: { id: true, name: true, slug: true } },
      invoice: { select: { id: true, invoiceNumber: true, amount: true, status: true } },
    },
  });

  await audit({
    actor: session,
    module: "billing",
    action: data.status ? "SETTING" : "UPDATE",
    entityId: transaction.id,
    entityLabel: transaction.reference,
    meta: { changedFields: Object.keys(data), amount: transaction.amount, status: transaction.status },
  });
  broadcastAppEvent("subscription_updated", { companyId: transaction.companyId, ledger: "transaction_updated" });
  broadcastAppEvent("audit_updated", { companyId: transaction.companyId, ledger: "transaction_updated" });

  return NextResponse.json({ transaction });
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  const session = await guard();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  const { id } = await params;

  const transaction = await prisma.transaction.findUnique({ where: { id } });
  if (!transaction) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });

  await prisma.transaction.delete({ where: { id } });
  await audit({
    actor: session,
    module: "billing",
    action: "DELETE",
    entityId: id,
    entityLabel: transaction.reference,
    meta: { deletedTransaction: true },
  });
  broadcastAppEvent("subscription_updated", { companyId: transaction.companyId, ledger: "transaction_deleted" });
  broadcastAppEvent("audit_updated", { companyId: transaction.companyId, ledger: "transaction_deleted" });

  return NextResponse.json({ ok: true, id });
}
