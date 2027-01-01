"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Bar bawah khusus mobile: aksi utama halaman di jangkauan jempol. Meluncur pergi begitu ajakan ke
 * robot berikutnya ([data-bar-end]) masuk layar, supaya tidak menutupinya.
 */
export function ThumbBar({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(true);

  useEffect(() => {
    const end = ref.current?.parentElement?.querySelector("[data-bar-end]");
    if (!end) return;
    const io = new IntersectionObserver(([e]) => setShown(!e.isIntersecting && e.boundingClientRect.top > 0), {
      rootMargin: "0px 0px -72px 0px",
    });
    io.observe(end);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      inert={!shown}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t-2 border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[translate] duration-300 ease-out-expo motion-reduce:transition-none md:hidden",
        className,
        !shown && "translate-y-full",
      )}
    >
      {children}
    </div>
  );
}
