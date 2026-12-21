"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Copy, MoreVertical, Plus, Search } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { useAppEvents } from "@/hooks/use-app-events";
import { notify, readApiError } from "@/lib/toast";
import { PUBLIC_PRICING_PLANS, formatNairaAmount } from "@/lib/subscription-plans";

type Company = { id: string; name: string };
type Promotion = { id: string; name: string; code: string; kind: string; valueType: string; value: number; planId: string | null; companyId: string | null; companyIds: string[]; maxUses: number | null; uses: number; active: boolean; createdAt: string; expiresAt: string | null };
type WalletRow = { companyId: string; balanceMinor: number };
type Entry = { id: string; companyId: string; amountMinor: number; reason: string; createdAt: string };
type Card = { id: string; companyId: string; brand: string; last4: string; expiryMonth: string | null; expiryYear: string | null };
type Pending = { reference: string; companyId: string; planId: string; baseMinor: number; discountMinor: number; creditMinor: number; payableMinor: number; status: string; createdAt: string };
type Mode = "COUPON" | "DISCOUNT" | "CREDIT" | "DEBIT";
type Selection = { type: "offer" | "wallet" | "entry" | "card" | "payment"; id: string };
export type CreditsSection = "offers" | "discounts" | "credits" | "cards" | "payments";
const money = (minor: number) => `₦${formatNairaAmount(minor / 100)}`;
const field = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-slate-600 focus:ring-2 focus:ring-slate-200";

export function CreditsManager({ section, companies, promotions, wallets, entries, cards, pending, cardReady, storageError }: {
  section: CreditsSection;
  companies: Company[]; promotions: Promotion[]; wallets: WalletRow[]; entries: Entry[]; cards: Card[]; pending: Pending[]; cardReady: boolean;
  storageError?: "migration" | "connection";
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [editingOffer, setEditingOffer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", code: "", valueType: "PERCENT", value: "", companyId: "", companyIds: [] as string[], planId: "", maxUses: "", expiresAt: "", amount: "", reason: "", reference: "" });
  useAppEvents({ types: ["subscription_updated"], onEvent: () => router.refresh() });
  useEffect(() => {
    setSearch("");
    setSelected(null);
    setMode(null);
    setMenuId(null);
  }, [section]);
  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("click", close);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("click", close); window.removeEventListener("keydown", onKey); };
  }, [menuId]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 15000);
    return () => window.clearInterval(timer);
  }, [router]);
  const companyName = (id: string | null) => id ? companies.find(c => c.id === id)?.name ?? "Unknown company" : "All companies";
  const assignedNames = (ids: string[]) => ids.length ? ids.map(companyName).join(", ") : "All companies";
  async function copyCode(code: string) {
    try { await navigator.clipboard.writeText(code); notify.success("Coupon code copied."); }
    catch { notify.error("Could not copy the code. Select it to copy manually."); }
  }
  function open(next: Mode) {
    setEditingOffer(null);
    setSelected(null);
    setDraft({ name: "", code: "", valueType: "PERCENT", value: "", companyId: "", companyIds: [], planId: "", maxUses: "", expiresAt: "", amount: "", reason: "", reference: crypto.randomUUID() });
    setMode(next);
  }
  function editOffer(p: Promotion) {
    setSelected(null);
    setEditingOffer(p.id);
    const expiry = p.expiresAt ? new Date(p.expiresAt) : null;
    const localExpiry = expiry ? new Date(expiry.getTime() - expiry.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
    setDraft({ name: p.name, code: p.code, valueType: p.valueType, value: String(p.valueType === "FIXED" ? p.value / 100 : p.value),
      companyId: "", companyIds: p.companyIds, planId: p.planId ?? "", maxUses: p.maxUses?.toString() ?? "", expiresAt: localExpiry,
      amount: "", reason: "", reference: crypto.randomUUID() });
    setMode(p.kind === "COUPON" ? "COUPON" : "DISCOUNT");
  }
  function adjustCredit(companyId: string, debit: boolean) {
    open(debit ? "DEBIT" : "CREDIT");
    setDraft({ name: "", code: "", valueType: "PERCENT", value: "", companyId, companyIds: [], planId: "", maxUses: "", expiresAt: "", amount: "", reason: "", reference: crypto.randomUUID() });
  }
  async function send(body: object) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/credits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) { notify.error(await readApiError(res)); return false; }
      router.refresh();
      return true;
    } catch { notify.error("Could not save the billing change."); return false; }
    finally { setBusy(false); }
  }
  async function generateCoupon() {
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "generateCoupon" }),
      });
      if (!res.ok) { notify.error(await readApiError(res, "Could not generate a coupon code.")); return; }
      const data = await res.json() as { code: string };
      setDraft(current => ({ ...current, code: data.code }));
    } catch { notify.error("Could not generate a coupon code."); }
    finally { setGenerating(false); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const ok = mode === "CREDIT" || mode === "DEBIT"
      ? await send({ action: mode === "DEBIT" ? "debit" : "grant", companyId: draft.companyId, amount: Number(draft.amount), reason: draft.reason, reference: draft.reference })
      : await send({ action: editingOffer ? "update" : "create", id: editingOffer, kind: mode, name: draft.name, code: draft.code, valueType: draft.valueType,
        value: draft.valueType === "FIXED" ? Math.round(Number(draft.value) * 100) : Number(draft.value),
        companyIds: draft.companyIds, planId: draft.planId, maxUses: draft.maxUses, expiresAt: draft.expiresAt ? new Date(draft.expiresAt).toISOString() : "" });
    if (ok) { notify.success(mode === "CREDIT" || mode === "DEBIT" ? "Company credit updated." : "Promotion saved."); setMode(null); setEditingOffer(null); }
  }
  const offer = selected?.type === "offer" ? promotions.find(p => p.id === selected.id) : undefined;
  const wallet = selected?.type === "wallet" ? wallets.find(w => w.companyId === selected.id) : undefined;
  const entry = selected?.type === "entry" ? entries.find(e => e.id === selected.id) : undefined;
  const card = selected?.type === "card" ? cards.find(c => c.id === selected.id) : undefined;
  const payment = selected?.type === "payment" ? pending.find(p => p.reference === selected.id) : undefined;
  const rowClass = "cursor-pointer text-left transition hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500";
  const sections: { id: CreditsSection; label: string; href: string }[] = [
    { id: "offers", label: "Coupons", href: "/admin/control/credits" },
    { id: "discounts", label: "Discounts", href: "/admin/control/credits/discounts" },
    { id: "credits", label: "Company credits", href: "/admin/control/credits/balances" },
    { id: "cards", label: "Cards", href: "/admin/control/credits/cards" },
    { id: "payments", label: "Payments", href: "/admin/control/credits/payments" },
  ];
  const matches = (...values: (string | null | undefined)[]) => values.join(" ").toLowerCase().includes(search.trim().toLowerCase());
  const visibleOffers = promotions.filter(p => matches(p.name, p.code, p.kind, assignedNames(p.companyIds)));
  const visibleWallets = wallets.filter(w => matches(companyName(w.companyId)));
  const visibleCards = cards.filter(c => matches(companyName(c.companyId), c.brand, c.last4));
  const visiblePayments = pending.filter(p => matches(companyName(p.companyId), p.reference, p.planId, p.status));
  const titles = { offers: "Coupons", discounts: "Discounts", credits: "Company credits", cards: "Payment cards", payments: "Payments" };
  const descriptions = {
    offers: "Create and manage coupon codes for subscription checkout.",
    discounts: "Manage automatic discounts for subscription plans.",
    credits: "Review company balances and issue credit adjustments.",
    cards: "Review cards verified through company payments.",
    payments: "Review checkout records and check pending payments with Paystack.",
  };
  const empty = (title: string, text: string) => <div className="px-6 py-14 text-center">
    <p className="text-sm font-semibold text-slate-800">{title}</p>
    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{text}</p>
  </div>;
  const columnHeader = "hidden border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:grid";
  const row = rowClass + " grid w-full items-center gap-2 border-b border-slate-100 px-5 py-4 text-sm last:border-b-0";
  const date = (value: string | null) => value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "No expiry";
  const offerStatus = (p: Promotion) => !p.active ? "Disabled" : p.expiresAt && new Date(p.expiresAt) <= new Date() ? "Expired" : p.maxUses != null && p.uses >= p.maxUses ? "Limit reached" : "Active";
  function offerActions(p: Promotion) {
    return <div className="relative flex justify-end">
      <button type="button" aria-label={"Actions for " + p.name} aria-expanded={menuId === p.id}
        onClick={e => { e.stopPropagation(); setMenuId(menuId === p.id ? null : p.id); }}
        className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><MoreVertical className="h-4 w-4" /></button>
      {menuId === p.id && <div className="absolute right-0 top-full z-30 mt-1 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
        <button onClick={() => { setSelected({ type: "offer", id: p.id }); setMenuId(null); }} className="w-full rounded px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">View details</button>
        <button onClick={() => { editOffer(p); setMenuId(null); }} className="w-full rounded px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">Edit</button>
        <button disabled={busy} onClick={async () => { setMenuId(null); if (await send({ action: "toggle", id: p.id, active: !p.active })) notify.success("Offer updated."); }}
          className="w-full rounded px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">{p.active ? "Disable" : "Enable"}</button>
      </div>}
    </div>;
  }
  return <div className="mx-auto w-full max-w-7xl space-y-6">
    <header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{section === "offers" ? "Coupon management" : section === "discounts" ? "Discount management" : titles[section]}</h1>
        {!storageError && (section === "offers" || section === "discounts") && <button onClick={() => open(section === "offers" ? "COUPON" : "DISCOUNT")}
          className="inline-flex items-center gap-2 rounded-lg bg-[#c9364c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#ad2b40]">
          <Plus className="h-4 w-4" /> {section === "offers" ? "Add new coupon" : "Add discount"}
        </button>}
        {!storageError && section === "credits" && <button onClick={() => open("CREDIT")} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"><Plus className="h-4 w-4" /> Issue credit</button>}
      </div>
      <nav aria-label="Billing management" className="mt-5 flex gap-6 overflow-x-auto border-b border-slate-200">
        {sections.map(s => <Link key={s.id} href={s.href} aria-current={section === s.id ? "page" : undefined}
          className={"shrink-0 border-b-2 pb-3 text-sm font-medium " + (section === s.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900")}>{s.label}</Link>)}
      </nav>
    </header>
    {storageError ? <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Billing storage is unavailable</p>
      <p className="mt-1">{storageError === "migration" ? "Apply the database migrations to enable billing management." : "Check the database connection and refresh this page."}</p>
      {storageError === "migration" && <p className="mt-2"><code>pnpm db:migrate:deploy</code></p>}
    </div> : <section className="space-y-4">
      <p className="text-sm text-slate-500">{descriptions[section]}</p>
      {section === "cards" && !cardReady && <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">Paystack is not configured. Verified cards will appear here once card payments are enabled.</p>}
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 sm:max-w-sm">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input aria-label={"Search " + titles[section].toLowerCase()} placeholder={"Search " + titles[section].toLowerCase()} value={search}
          onChange={e => setSearch(e.target.value)} className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
      </div>
      <div className={(section === "offers" || section === "discounts" ? "" : "overflow-hidden ") + "rounded-xl border border-slate-200 bg-white"}>
        {(section === "offers" || section === "discounts") && <>
          <table className="hidden w-full border-collapse text-left text-sm xl:table">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>{["Name", ...(section === "offers" ? ["Code"] : []), "Value", "Created", "Expires", "Limit", "Used", ""].map((label, i) =>
                <th key={i} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleOffers.map(p => <tr key={p.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-4"><button onClick={() => setSelected({ type: "offer", id: p.id })} className="text-left font-semibold text-slate-900 hover:underline">{p.name}</button>
                  {offerStatus(p) !== "Active" && <span className="mt-1 block text-xs text-slate-500">{offerStatus(p)}</span>}</td>
                {section === "offers" && <td className="px-4 py-4"><button onClick={() => void copyCode(p.code)} aria-label={"Copy coupon " + p.code}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-xs font-semibold text-emerald-800">{p.code}<Copy className="h-3 w-3" /></button></td>}
                <td className="px-4 py-4 text-slate-700">{p.valueType === "PERCENT" ? p.value + "%" : money(p.value)}</td>
                <td className="whitespace-nowrap px-4 py-4 text-slate-600">{date(p.createdAt)}</td>
                <td className="whitespace-nowrap px-4 py-4 text-slate-600">{date(p.expiresAt)}</td>
                <td className="px-4 py-4 text-slate-600">{p.maxUses ?? "Unlimited"}</td>
                <td className="px-4 py-4 text-slate-600">{p.uses}</td>
                <td className="px-2 py-3">{offerActions(p)}</td>
              </tr>)}
            </tbody>
          </table>
          <div className="divide-y divide-slate-100 xl:hidden">
            {visibleOffers.map(p => <div key={p.id} className="flex items-start gap-3 p-4">
              <div className="min-w-16 rounded-lg bg-slate-100 px-3 py-2 text-center text-lg font-bold text-slate-800">{p.valueType === "PERCENT" ? p.value + "%" : money(p.value)}<span className="block text-xs font-medium text-slate-500">off</span></div>
              <div className="min-w-0 flex-1"><button onClick={() => setSelected({ type: "offer", id: p.id })} className="text-left text-sm font-semibold text-slate-900">{p.name}</button>
                {section === "offers" && <button onClick={() => void copyCode(p.code)} className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">{p.code} <Copy className="h-3 w-3" /></button>}
                <p className="mt-1 text-xs text-slate-500">{offerStatus(p)} · {p.expiresAt ? "Expires " + date(p.expiresAt) : "No expiry"}</p>
              </div>{offerActions(p)}
            </div>)}
          </div>
          {!visibleOffers.length && empty(search ? "No matching results" : section === "offers" ? "No coupons yet" : "No discounts yet", search ? "Try another search." : section === "offers" ? "Add a coupon to make a code available at checkout." : "Add an automatic discount for eligible plans.")}
        </>}
        {section === "credits" && <>
          <div className={columnHeader + " grid-cols-[2fr_1fr_20px]"}><span>Company</span><span>Available credit</span><span /></div>
          {visibleWallets.map(w => <button key={w.companyId} onClick={() => setSelected({ type: "wallet", id: w.companyId })} className={row + " md:grid-cols-[2fr_1fr_20px]"}>
            <span className="font-semibold text-slate-900">{companyName(w.companyId)}</span><span className="text-slate-700">{money(w.balanceMinor)}</span><ChevronRight className="hidden h-4 w-4 text-slate-400 md:block" />
          </button>)}
          {!visibleWallets.length && empty(search ? "No matching balances" : "No company credits yet", search ? "Try another search." : "Issue credit to a company to create its balance.")}
        </>}
        {section === "cards" && <>
          <div className={columnHeader + " grid-cols-[2fr_1fr_1fr_20px]"}><span>Company</span><span>Card</span><span>Expiry</span><span /></div>
          {visibleCards.map(c => <button key={c.id} onClick={() => setSelected({ type: "card", id: c.id })} className={row + " md:grid-cols-[2fr_1fr_1fr_20px]"}>
            <span className="font-semibold text-slate-900">{companyName(c.companyId)}</span><span>{c.brand} ···· {c.last4}</span><span>{c.expiryMonth ? c.expiryMonth + "/" + c.expiryYear : "—"}</span><ChevronRight className="hidden h-4 w-4 text-slate-400 md:block" />
          </button>)}
          {!visibleCards.length && empty(search ? "No matching cards" : "No verified cards yet", search ? "Try another search." : "Cards appear after a company completes a verified card payment.")}
        </>}
        {section === "payments" && <>
          <div className={columnHeader + " grid-cols-[2fr_1fr_1fr_20px]"}><span>Company</span><span>Amount</span><span>Status</span><span /></div>
          {visiblePayments.map(p => <button key={p.reference} onClick={() => setSelected({ type: "payment", id: p.reference })} className={row + " md:grid-cols-[2fr_1fr_1fr_20px]"}>
            <span><span className="block font-semibold text-slate-900">{companyName(p.companyId)}</span><span className="mt-0.5 block text-xs text-slate-500">{new Date(p.createdAt).toLocaleString()}</span></span>
            <span>{money(p.payableMinor)}</span><span className="text-slate-600">{p.status.toLowerCase()}</span><ChevronRight className="hidden h-4 w-4 text-slate-400 md:block" />
          </button>)}
          {!visiblePayments.length && empty(search ? "No matching payments" : "No payments yet", search ? "Try another search." : "Subscription checkouts will appear here.")}
        </>}
      </div>
      {section === "credits" && entries.length > 0 && <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-800">Recent credit activity</h3>
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {entries.filter(e => matches(companyName(e.companyId), e.reason)).map(e => <button key={e.id} onClick={() => setSelected({ type: "entry", id: e.id })} className={row + " md:grid-cols-[2fr_1fr_20px]"}>
            <span><span className="block font-medium text-slate-900">{companyName(e.companyId)} · {e.reason}</span><span className="block text-xs text-slate-500">{new Date(e.createdAt).toLocaleString()}</span></span><span>{money(e.amountMinor)}</span><ChevronRight className="hidden h-4 w-4 text-slate-400 md:block" />
          </button>)}
        </div>
      </div>}
    </section>}
    <Sheet open={!!selected} onClose={() => { if (!busy) setSelected(null); }} title={
      offer ? offer.name : wallet ? companyName(wallet.companyId) : entry ? "Credit activity" : card ? "Payment card" : "Payment details"
    } description={offer ? (offer.kind === "COUPON" ? "Coupon code" : "Automatic discount") : wallet ? "Company credit balance" : undefined}>
      <div className="space-y-5 p-6">
        <dl className="space-y-3 text-sm">
          {(offer ? [
            ["Name", offer.name], ["Type", offer.kind], ["Code", offer.kind === "COUPON" ? offer.code : "Automatic"],
            ["Discount", offer.valueType === "PERCENT" ? `${offer.value}%` : money(offer.value)],
            ["Assigned to", assignedNames(offer.companyIds)], ["Plan", offer.planId ?? "All paid plans"],
            ["Uses", `${offer.uses} / ${offer.maxUses ?? "Unlimited"}`],
            ["Expiry", offer.expiresAt ? new Date(offer.expiresAt).toLocaleString() : "No expiry"], ["Status", offer.active ? "Enabled" : "Disabled"],
          ] : wallet ? [
            ["Company", companyName(wallet.companyId)], ["Available balance", money(wallet.balanceMinor)],
          ] : entry ? [
            ["Company", companyName(entry.companyId)], ["Amount", money(entry.amountMinor)], ["Reason", entry.reason],
            ["Recorded", new Date(entry.createdAt).toLocaleString()],
          ] : card ? [
            ["Company", companyName(card.companyId)], ["Card", `${card.brand} ···· ${card.last4}`],
            ["Expiry", card.expiryMonth && card.expiryYear ? `${card.expiryMonth}/${card.expiryYear}` : "Unavailable"],
            ["Source", "Verified Paystack payment"],
          ] : payment ? [
            ["Company", companyName(payment.companyId)], ["Reference", payment.reference], ["Plan", payment.planId],
            ["Base price", money(payment.baseMinor)], ["Discount", money(payment.discountMinor)],
            ["Credit reserved", money(payment.creditMinor)], ["Amount due", money(payment.payableMinor)],
            ["Created", new Date(payment.createdAt).toLocaleString()], ["Status", payment.status],
          ] : []).map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 pb-2">
            <dt className="text-gray-500">{label}</dt><dd className="break-all font-medium text-gray-900">{value}</dd>
          </div>)}
        </dl>
        {offer && <div className="flex flex-wrap gap-2">
          <button onClick={() => editOffer(offer)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Edit offer</button>
          <button disabled={busy} onClick={async () => { if (await send({ action: "toggle", id: offer.id, active: !offer.active })) notify.success("Offer updated."); }}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold">{offer.active ? "Disable" : "Enable"}</button>
        </div>}
        {wallet && <div className="space-y-3"><div className="flex flex-wrap gap-2">
          <button onClick={() => adjustCredit(wallet.companyId, false)} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Add credit</button>
          <button onClick={() => adjustCredit(wallet.companyId, true)} disabled={!wallet.balanceMinor} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold disabled:opacity-50">Remove credit</button>
        </div><h3 className="text-sm font-semibold text-gray-900">Recent activity</h3>
          {entries.filter(e => e.companyId === wallet.companyId).map(e => <button key={e.id} onClick={() => setSelected({ type: "entry", id: e.id })}
            className={`${rowClass} flex w-full justify-between gap-2 rounded-lg border border-gray-100 p-3 text-sm`}><span>{e.reason}<small className="block text-gray-500">{new Date(e.createdAt).toLocaleString()}</small></span><strong>{money(e.amountMinor)}</strong></button>)}
        </div>}
        {card && <div className="space-y-3">
          <p className="text-sm text-gray-500">Cards are attached to the paying company after verification. Card numbers cannot be entered or reassigned here.</p>
          <button disabled={busy} onClick={async () => {
            if (window.confirm("Remove this card record from Smart HR? This does not cancel a payment at Paystack.")) {
              if (await send({ action: "removeCard", id: card.id })) { setSelected(null); notify.success("Card record removed."); }
            }
          }} className="rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700">Remove card record</button>
        </div>}
        {payment?.status === "PENDING" && <button disabled={busy} onClick={async () => {
          if (await send({ action: "reconcile", reference: payment.reference })) { setSelected(null); notify.success("Payment reconciled."); }
        }} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Check with Paystack</button>}
        {entry && <p className="text-sm text-gray-500">Credit activity is retained as a billing record. Adjust the company balance to make a correction.</p>}
      </div>
    </Sheet>
    <Sheet open={!!mode} onClose={() => { if (!busy && !generating) { setMode(null); setEditingOffer(null); } }} title={mode === "CREDIT" ? "Issue credit" : mode === "DEBIT" ? "Remove credit" : editingOffer ? "Edit offer" : mode === "COUPON" ? "Create coupon" : "Create discount"}
      description={mode === "CREDIT" || mode === "DEBIT" ? "Adjust a company’s billing balance." : undefined}>
      <form onSubmit={submit} className="space-y-5 p-6">
        {(mode === "CREDIT" || mode === "DEBIT") && <label className="block text-sm font-semibold text-slate-700">Company<select required className={field} value={draft.companyId} onChange={e => setDraft({ ...draft, companyId: e.target.value })}><option value="">Select company</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
        {mode === "CREDIT" || mode === "DEBIT" ? <>
          <label className="block text-xs font-semibold">Amount (₦)<input required type="number" min="0.01" step="0.01" className={field} value={draft.amount} onChange={e => setDraft({ ...draft, amount: e.target.value })} /></label>
          <label className="block text-xs font-semibold">Reason<input required className={field} value={draft.reason} onChange={e => setDraft({ ...draft, reason: e.target.value })} /></label>
        </> : <>
          <label className="block text-xs font-semibold">Offer name<input required className={field} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value, ...(mode === "DISCOUNT" && !editingOffer ? { code: "AUTO-" + draft.reference.slice(0, 8) } : {}) })} /></label>
          {mode === "COUPON" && <div>
            <label htmlFor="coupon-code" className="block text-sm font-semibold text-slate-700">Coupon code</label>
            <div className="mt-2 flex gap-2">
              <input id="coupon-code" required className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-600" value={draft.code} placeholder="Enter or generate a code" onChange={e => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
              <button type="button" disabled={generating} onClick={() => void generateCoupon()} className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{generating ? "Generating…" : "Generate coupon"}</button>
            </div>
          </div>}
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold">Value type<select className={field} value={draft.valueType} onChange={e => setDraft({ ...draft, valueType: e.target.value })}><option value="PERCENT">Percentage</option><option value="FIXED">Fixed amount</option></select></label>
            <label className="block text-xs font-semibold">{draft.valueType === "PERCENT" ? "Percent" : "Amount (₦)"}<input required type="number" min={draft.valueType === "PERCENT" ? "1" : "0.01"} max={draft.valueType === "PERCENT" ? "100" : undefined} step={draft.valueType === "PERCENT" ? "1" : "0.01"} className={field} value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })} /></label>
          </div>
          <label className="block text-xs font-semibold">Plan<select className={field} value={draft.planId} onChange={e => setDraft({ ...draft, planId: e.target.value })}><option value="">All paid plans</option>{PUBLIC_PRICING_PLANS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <details className="space-y-3 rounded-lg border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">Usage and expiry</summary>
            <label className="block text-sm font-medium text-slate-700">Maximum uses<input type="number" min="1" step="1" placeholder="Unlimited" className={field} value={draft.maxUses} onChange={e => setDraft({ ...draft, maxUses: e.target.value })} /></label>
            <label className="block text-sm font-medium text-slate-700">Expiry<input type="datetime-local" className={field} value={draft.expiresAt} onChange={e => setDraft({ ...draft, expiresAt: e.target.value })} /></label>
          </details>
          <details className="rounded-lg border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">Company access · {draft.companyIds.length ? draft.companyIds.length + " selected" : "All companies"}</summary>
            <p className="mt-2 text-xs text-slate-500">Select companies to restrict this offer. Leave empty for all companies.</p>
            <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
              {companies.map(c => <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm text-gray-700">
                <input type="checkbox" checked={draft.companyIds.includes(c.id)} onChange={e => setDraft({ ...draft, companyIds: e.target.checked ? [...draft.companyIds, c.id] : draft.companyIds.filter(id => id !== c.id) })} />{c.name}
              </label>)}
            </div>
          </details>
        </>}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <button type="button" disabled={busy || generating} onClick={() => { setMode(null); setEditingOffer(null); }} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button>
          <button disabled={busy || generating} className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : mode === "CREDIT" ? "Issue credit" : mode === "DEBIT" ? "Remove credit" : editingOffer ? "Save changes" : "Create offer"}</button>
        </div>
      </form>
    </Sheet>
  </div>;
}
