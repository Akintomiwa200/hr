import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPlatformPermission } from "@/lib/platform-control";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";
import {
  INVOICE_STATUSES,
  isMoney,
  optionalText,
} from "@/lib/billing-ledger";

type Context = { params: Promise<{ id: string }> };

async function guardedSession() {
  const session = await getSession();
  if (!session || !hasPlatformPermission(session, "platform.billing.manage")) return null;
  return session;
}

export async function PATCH(request: NextRequest, { params }: Context) {
  const session = await guardedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  const { id } = await params;

  const existing = await prisma.invoice.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const data: Record<string, unknown> = {};

  if (body.amount !== undefined) {
    if (!isMoney(body.amount) || body.amount <= 0) {
      return NextResponse.json({ error: "A positive invoice amount is required" }, { status: 400 });
    }
    data.amount = body.amount;
  }
  if (body.currency !== undefined) data.currency = optionalText(body.currency, 8)?.toUpperCase() ?? existing.currency;
  if (body.status !== undefined) {
    if (!INVOICE_STATUSES.includes(body.status as never)) {
      return NextResponse.json({ error: "Invalid invoice status" }, { status: 400 });
    }
    data.status = body.status;
  }
  if (body.issuedAt !== undefined) {
    const issuedAt = new Date(String(body.issuedAt));
    if (Number.isNaN(issuedAt.getTime())) {
      return NextResponse.json({ error: "Invalid issue date" }, { status: 400 });
    }
    data.issuedAt = issuedAt;
  }
  if (body.dueAt !== undefined) {
    if (!body.dueAt) data.dueAt = null;
    else {
      const dueAt = new Date(String(body.dueAt));
      if (Number.isNaN(dueAt.getTime())) {
        return NextResponse.json({ error: "Invalid due date" }, { status: 400 });
      }
      data.dueAt = dueAt;
    }
  }
  if (body.reference !== undefined) data.reference = optionalText(body.reference, 120);
  if (body.description !== undefined) data.description = optionalText(body.description, 2000);
  if (body.billingEmail !== undefined) data.billingEmail = optionalText(body.billingEmail, 200);

  if (data.status !== undefined) {
    if (data.status === "PAID") data.paidAt = existing.paidAt ?? new Date();
    else if (existing.status === "PAID" && data.status !== "PAID") data.paidAt = null;
  }
  if (body.paidAt !== undefined) {
    data.paidAt = body.paidAt ? new Date(String(body.paidAt)) : null;
    if (data.paidAt && Number.isNaN(new Date(String(body.paidAt)).getTime())) {
      return NextResponse.json({ error: "Invalid paid date" }, { status: 400 });
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const invoice = await prisma.invoice.update({
    where: { id },
    data,
    include: { company: { select: { id: true, name: true, slug: true } } },
  });

  await audit({
    actor: session,
    module: "billing",
    action: data.status ? "SETTING" : "UPDATE",
    entityId: invoice.id,
    entityLabel: invoice.invoiceNumber,
    meta: { changedFields: Object.keys(data), amount: invoice.amount, status: invoice.status },
  });
  broadcastAppEvent("subscription_updated", { companyId: invoice.companyId, ledger: "invoice_updated" });
  broadcastAppEvent("audit_updated", { companyId: invoice.companyId, ledger: "invoice_updated" });

  return NextResponse.json({ invoice });
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  const session = await guardedSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  const { id } = await params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { _count: { select: { transactions: true } } },
  });
  if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (invoice._count.transactions > 0) {
    return NextResponse.json(
      { error: "Void this invoice instead. Linked transactions must remain for the audit trail." },
      { status: 409 }
    );
  }

  await prisma.invoice.delete({ where: { id } });
  await audit({
    actor: session,
    module: "billing",
    action: "DELETE",
    entityId: id,
    entityLabel: invoice.invoiceNumber,
    meta: { deletedInvoice: true },
  });
  broadcastAppEvent("subscription_updated", { companyId: invoice.companyId, ledger: "invoice_deleted" });
  broadcastAppEvent("audit_updated", { companyId: invoice.companyId, ledger: "invoice_deleted" });

  return NextResponse.json({ ok: true, id });
}
