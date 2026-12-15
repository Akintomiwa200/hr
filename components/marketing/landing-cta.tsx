"use client";

import { FormEvent, useState } from "react";
import { notify, readApiError } from "@/lib/toast";

export function LandingCta({ transparentBackground = false }: { transparentBackground?: boolean } = {}) {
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
    <section className={`py-16 lg:py-20 px-4 sm:px-6 ${transparentBackground ? "bg-transparent" : "bg-white"}`}>
      <div className="max-w-5xl mx-auto">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-r from-[#ddd6fe] via-[#ede9fe] to-[#ddd6fe] px-6 py-14 sm:px-12 sm:py-16 lg:py-20 text-center">
          {/* Concentric circle pattern */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {[320, 420, 520, 620].map((size) => (
              <div
                key={size}
                className="absolute rounded-full border border-gray-400/15"
                style={{ width: size, height: size }}
              />
            ))}
          </div>

          <div className="relative z-10 max-w-2xl mx-auto">
            <h2 className="text-[clamp(1.5rem,4vw,2.25rem)] font-bold text-gray-900 leading-tight tracking-tight">
              See Smart HR in action
            </h2>
            <p className="mt-4 text-[15px] sm:text-base text-gray-600 leading-relaxed">
              Request a personalized demo and we&apos;ll show you how Smart HR can streamline
              your people operations.
            </p>

            <form
              onSubmit={handleSubmit}
              className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0 w-full max-w-lg mx-auto bg-white rounded-full shadow-[0_8px_32px_rgba(123,97,255,0.12)] border border-white p-2"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                aria-label="Work email address"
                className="flex-1 px-5 py-3.5 text-[14px] text-gray-900 placeholder:text-gray-400 bg-transparent focus:outline-none rounded-full min-w-0"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3.5 text-[14px] font-semibold text-white bg-[#7B61FF] rounded-full hover:bg-[#6b51ef] transition-colors whitespace-nowrap shadow-sm disabled:opacity-60 disabled:cursor-wait"
              >
                {submitting ? "Sending..." : "Request a Demo"}
              </button>
            </form>
            <p className="mt-4 text-[12px] text-gray-500">
              No commitment required. Our team will follow up by email.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
