import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPlatformPermission } from "@/lib/platform-control";
import { prisma } from "@/lib/prisma";
import { audit } from "@/lib/audit";
import { broadcastAppEvent } from "@/lib/realtime-broadcast";
import {
  INVOICE_STATUSES,
  isMoney,
  makeInvoiceNumber,
  optionalText,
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
    return NextResponse.json({ error: "A positive invoice amount is required" }, { status: 400 });
  }
  const status = INVOICE_STATUSES.includes(body.status as never)
    ? (body.status as (typeof INVOICE_STATUSES)[number])
    : "DRAFT";
  const issuedAt = body.issuedAt ? new Date(String(body.issuedAt)) : new Date();
  if (Number.isNaN(issuedAt.getTime())) {
    return NextResponse.json({ error: "Invalid issue date" }, { status: 400 });
  }
  let dueAt: Date | null = null;
  if (body.dueAt) {
    dueAt = new Date(String(body.dueAt));
    if (Number.isNaN(dueAt.getTime())) {
      return NextResponse.json({ error: "Invalid due date" }, { status: 400 });
    }
  }

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const now = new Date();
  let invoiceNumber = "";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const sequence = (await prisma.invoice.count()) + attempt + 1;
    const candidate = makeInvoiceNumber(sequence, now);
    const exists = await prisma.invoice.findUnique({ where: { invoiceNumber: candidate } });
    if (!exists) {
      invoiceNumber = candidate;
      break;
    }
  }
  if (!invoiceNumber) {
    return NextResponse.json({ error: "Could not generate an invoice number" }, { status: 500 });
  }

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      companyId,
      amount: body.amount,
      currency: optionalText(body.currency, 8)?.toUpperCase() ?? "NGN",
      status,
      issuedAt,
      dueAt,
      paidAt: status === "PAID" ? now : null,
      reference: optionalText(body.reference, 120),
      description: optionalText(body.description, 2000),
      billingEmail: optionalText(body.billingEmail, 200) ?? company.billingEmail ?? company.email,
    },
    include: { company: { select: { id: true, name: true, slug: true } } },
  });

  await audit({
    actor: session,
    module: "billing",
    action: "CREATE",
    entityId: invoice.id,
    entityLabel: invoice.invoiceNumber,
    meta: { companyId, amount: invoice.amount, status: invoice.status },
  });
  broadcastAppEvent("subscription_updated", { companyId, ledger: "invoice_created" });
  broadcastAppEvent("audit_updated", { companyId, ledger: "invoice_created" });

  return NextResponse.json({ invoice }, { status: 201 });
}
