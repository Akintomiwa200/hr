"use client";

import { useRouter } from "next/navigation";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

type ClickableAuditRowProps = {
  href: string;
  className?: string;
  children: ReactNode;
};

function isInteractiveTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("a, button, input, select, textarea"));
}

export function ClickableAuditRow({
  href,
  className,
  children,
}: ClickableAuditRowProps) {
  const router = useRouter();

  function handleClick(event: MouseEvent<HTMLTableRowElement>) {
    if (event.defaultPrevented || isInteractiveTarget(event.target)) return;
    if (window.getSelection()?.toString()) return;
    router.push(href);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTableRowElement>) {
    if (isInteractiveTarget(event.target)) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      router.push(href);
    }
  }

  return (
    <tr
      role="link"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        "cursor-pointer transition-colors hover:bg-violet-50/40 focus-visible:bg-violet-50/50 focus-visible:outline-none",
        className
      )}
    >
      {children}
    </tr>
  );
}
