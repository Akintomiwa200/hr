"use client";

import { FormEvent, useState } from "react";
import { notify, readApiError } from "@/lib/toast";

export function DemoRequestForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!value) {
      notify.error("Please enter your email address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value }),
      });
      if (!res.ok) {
        notify.error(await readApiError(res, "Could not send your demo request. Please try again."));
        return;
      }
      setEmail("");
      notify.success("Demo request sent successfully. Our team will contact you soon.");
    } catch {
      notify.error("Could not send your demo request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0 w-full max-w-xl mx-auto bg-white rounded-2xl shadow-[0_8px_40px_rgba(123,97,255,0.12)] border border-gray-100 p-2"
    >
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Enter your email address"
        aria-label="Work email address"
        className="flex-1 px-4 py-3.5 text-[14px] text-gray-900 placeholder:text-gray-400 bg-transparent focus:outline-none rounded-xl"
      />
      <button
        type="submit"
        disabled={submitting}
        className="px-6 py-3.5 text-[14px] font-semibold text-white bg-[#7B61FF] rounded-xl hover:bg-[#6b51ef] transition-colors whitespace-nowrap shadow-sm disabled:opacity-60 disabled:cursor-wait"
      >
        {submitting ? "Sending..." : "Request a Demo"}
      </button>
    </form>
  );
}
