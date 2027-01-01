"use client";

/** Lompat ke isi halaman. Mencari <main> yang tampil: halaman yang disembunyikan Activity masih ada di DOM. */
export function SkipLink() {
  return (
    <a
      href="#main"
      onClick={(e) => {
        const main = Array.from(document.querySelectorAll("main")).find((m) => m.getClientRects().length > 0);
        if (!main) return;
        e.preventDefault();
        main.focus();
        main.scrollIntoView();
      }}
      className="sr-only z-50 bg-amber px-4 py-3 font-pixel text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      Skip to the demo
    </a>
  );
}
