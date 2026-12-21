import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPlatformPermission } from "@/lib/platform-control";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";
import {
  isMoney,
  makeTransactionReference,
  optionalText,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from "@/lib/billing-ledger";

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || !hasPlatformPermission(session, "platform.billing.manage")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const companyId = typeof body.companyId === "string" ? body.companyId : "";
  if (!companyId) return NextResponse.json({ error: "Company is required" }, { status: 400 });
  if (!isMoney(body.amount) || body.amount <= 0) {
    return NextResponse.json({ error: "A positive transaction amount is required" }, { status: 400 });
  }

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const type = TRANSACTION_TYPES.includes(body.type as never)
    ? (body.type as (typeof TRANSACTION_TYPES)[number])
    : "PAYMENT";
  const status = TRANSACTION_STATUSES.includes(body.status as never)
    ? (body.status as (typeof TRANSACTION_STATUSES)[number])
    : "COMPLETED";

  let invoiceId: string | null = null;
  if (typeof body.invoiceId === "string" && body.invoiceId) {
    const invoice = await prisma.invoice.findUnique({ where: { id: body.invoiceId } });
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    if (invoice.companyId !== companyId) {
      return NextResponse.json({ error: "Invoice belongs to a different company" }, { status: 400 });
    }
    invoiceId = invoice.id;
  }

  const happenedAt = body.happenedAt ? new Date(String(body.happenedAt)) : new Date();
  if (Number.isNaN(happenedAt.getTime())) {
    return NextResponse.json({ error: "Invalid transaction date" }, { status: 400 });
  }

  const prefix = type === "REFUND" ? "RFD" : type === "ADJUSTMENT" ? "ADJ" : "PAY";
  let reference = optionalText(body.reference, 120);
  if (!reference) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = makeTransactionReference(prefix);
      const exists = await prisma.transaction.findUnique({ where: { reference: candidate } });
      if (!exists) {
        reference = candidate;
        break;
      }
    }
  }
  if (!reference) return NextResponse.json({ error: "Could not generate a reference" }, { status: 500 });

  const transaction = await prisma.transaction.create({
    data: {
      reference,
      companyId,
      invoiceId,
      amount: body.amount,
      currency: optionalText(body.currency, 8)?.toUpperCase() ?? "NGN",
      type,
      status,
      provider: optionalText(body.provider, 80) ?? "manual",
      method: optionalText(body.method, 80),
      happenedAt,
      description: optionalText(body.description, 2000),
      referenceNote: optionalText(body.referenceNote, 500),
    },
    include: {
      company: { select: { id: true, name: true, slug: true } },
      invoice: { select: { id: true, invoiceNumber: true, amount: true, status: true } },
    },
  });

  await audit({
    actor: session,
    module: "billing",
    action: "CREATE",
    entityId: transaction.id,
    entityLabel: transaction.reference,
    meta: { companyId, invoiceId, amount: transaction.amount, type, status },
  });
  broadcastAppEvent("subscription_updated", { companyId, ledger: "transaction_created" });
  broadcastAppEvent("audit_updated", { companyId, ledger: "transaction_created" });

  return NextResponse.json({ transaction }, { status: 201 });
}
