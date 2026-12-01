# Aturan proyek

## Styling: Tailwind + shadcn/ui

- Semua styling pakai Tailwind CSS v4. Konfigurasinya CSS-first: token (warna, radius, font, spacing khusus) didefinisikan di `@theme` dalam `app/globals.css`. Tidak ada `tailwind.config.js`.
- Komponen UI dasar (button, input, dialog, sheet, drawer, dropdown, tabs, toast, form, dll.) pakai shadcn/ui. Tambahkan lewat `npx shadcn@latest add <nama>`, jangan menulis ulang komponen yang sudah disediakan shadcn. Ubah tampilannya di `components/ui/*` atau lewat varian `cva`, dan gabungkan class dengan `cn()`.
- Warna dan radius selalu lewat token tema (`bg-primary`, `text-muted-foreground`, `rounded-lg`), bukan hex mentah seperti `bg-[#1a1a1a]`. Nilai arbitrary hanya untuk kasus satu kali yang tidak layak jadi token.
- Vanilla CSS hanya jika Tailwind benar-benar tidak cukup: `@keyframes` yang kompleks, `@property`, pseudo-element View Transitions, scroll-driven animation, atau override library pihak ketiga. Letakkan di `app/globals.css` (di dalam `@layer`) atau CSS Module di samping komponennya, dengan komentar singkat kenapa Tailwind tidak cukup.
- `style={{}}` inline hanya untuk nilai dinamis dari JS (mis. mengisi CSS variable), bukan untuk styling statis.

## Performa

- Server Component secara default. `"use client"` hanya di komponen daun yang butuh state, efek, atau event handler, jangan di layout atau page.
- Library berat yang tidak dibutuhkan saat first paint (Three.js, chart, editor, efek di bawah fold) dimuat dengan `next/dynamic` atau import dinamis.
- Gambar selalu pakai `next/image` dengan `width`/`height` (atau `fill` di dalam parent yang berukuran) dan `sizes` yang benar. Untuk gambar LCP/hero pakai `loading="eager"` atau `fetchPriority="high"`. Prop `priority` sudah deprecated di Next 16.
- Font lewat `next/font`, jangan `<link>` ke Google Fonts.
- Animasi hanya `transform` dan `opacity` (`filter`/`clip-path` dengan hati-hati). Jangan animasikan `width`, `height`, `top`, `left`, atau `margin`. Hormati `prefers-reduced-motion` (`motion-safe:` / `motion-reduce:`).
- Hindari layout shift: sediakan ruang untuk gambar dan embed, dan buat skeleton berukuran sama dengan konten akhirnya.
- Target di HP kelas menengah dengan koneksi 4G: LCP < 2,5 dtk, INP < 200 ms, CLS < 0,1.

## UX dan detail

- Setiap elemen interaktif punya state lengkap: hover, `focus-visible`, active/pressed, dan disabled. Di Tailwind v4 `hover:` hanya aktif di perangkat yang mendukung hover, jadi feedback sentuh di mobile pakai `active:`.
- Setiap tampilan yang memuat data punya state loading (skeleton), kosong, dan error, bukan hanya happy path.
- Aksesibilitas: HTML semantik, bisa dioperasikan dengan keyboard, setiap input punya label, tombol ikon punya `aria-label`, kontras minimal WCAG AA.
- Uji dengan data ekstrem: teks panjang, kata tanpa spasi, list kosong, angka besar. Teks tidak boleh terpotong atau meluber kecuali sengaja dengan `truncate`/`line-clamp`.

## Mobile-first

Mobile view adalah desain utama, bukan versi desktop yang diperkecil.

- Tulis class untuk mobile dulu tanpa prefix, lalu tambah `sm:`/`md:`/`lg:` untuk layar yang lebih besar. Rancang di lebar 375–390 px dulu, lalu pastikan tidak rusak di 320 px dan tidak ada horizontal scroll.
- Target sentuh minimal 44×44 px (`min-h-11 min-w-11`), dengan jarak yang cukup antar target.
- Aksi utama berada dalam jangkauan jempol (bagian bawah layar), mis. sticky bottom bar atau tombol selebar layar.
- Di mobile, pakai shadcn `Drawer`/`Sheet` dari bawah sebagai ganti `Dialog` atau dropdown kecil bila lebih nyaman disentuh.
- Tinggi layar penuh pakai `min-h-dvh` atau `h-svh`, bukan `h-screen` (100vh salah ukuran di browser mobile).
- Input dan textarea minimal `text-base` (16 px) supaya iOS tidak zoom otomatis. Pakai `type`, `inputMode`, dan `autoComplete` yang sesuai agar keyboard yang muncul tepat.
- Elemen fixed/sticky menghormati safe area (notch, home indicator) dengan `env(safe-area-inset-*)`, mis. `pb-[env(safe-area-inset-bottom)]`. Atur `viewportFit: 'cover'` dan `themeColor` lewat export `viewport` di root layout.
- Teks body minimal 16 px dengan line-height yang nyaman. Jangan mengecilkan teks hanya supaya muat di layar kecil; ubah layoutnya.

## Sebelum menyatakan selesai

- Cek di browser pada lebar 375 px dan desktop: layout, tap, scroll, keyboard terbuka, dan tidak ada overflow horizontal.
- `npm run lint` dan `npm run build` lolos tanpa error.
