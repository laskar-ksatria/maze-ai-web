"use client";

import { cn } from "@/lib/utils";
import { useMail } from "@/lib/hooks";
import type { MailLink } from "@/lib/mail/store";

const LINK: Record<MailLink, { label: string; dot: string }> = {
  off: { label: "connecting…", dot: "bg-crease" },
  connecting: { label: "connecting…", dot: "bg-badge motion-safe:animate-pulse-px" },
  live: { label: "live", dot: "bg-mint motion-safe:animate-pulse-px" },
  reconnecting: { label: "reconnecting…", dot: "bg-ember motion-safe:animate-pulse-px" },
  down: { label: "offline", dot: "bg-stamp" },
};

/** Sambungan dan panjang antrian. HP: di samping judul; layar lebar: di bingkai monitor. */
export function MailStatus({ className }: { className?: string }) {
  const link = LINK[useMail((v) => v.link)];
  const ready = useMail((v) => v.ready && v.link !== "down");
  const line = useMail((v) => v.queue.length);
  return (
    <p className={cn("flex shrink-0 flex-wrap items-center gap-x-4 gap-y-0.5 text-sm tabular-nums", className)}>
      <span className="whitespace-nowrap">
        <i aria-hidden className={cn("mr-1.5 inline-block size-2.5 border-2 border-inkpad", link.dot)} />
        {link.label}
      </span>
      {ready && <span className="whitespace-nowrap">{line === 0 ? "no one in line" : `${line} in line`}</span>}
    </p>
  );
}
