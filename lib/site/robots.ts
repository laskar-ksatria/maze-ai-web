/** Keempat robot, halamannya, dan urutannya di garis tanah: dari tengah malam di kiri ke siang hari di kanan. */
export type Project = "maze" | "alcyone" | "mail" | "farm";

export type Robot = {
  href: `/${Project}`;
  name: string;
  /** kata pertama nama, untuk judul besar dan tab */
  word: string;
  line: string;
  enter: string;
};

export const ROBOTS: Record<Project, Robot> = {
  maze: {
    href: "/maze",
    name: "Maze AI",
    word: "Maze",
    line: "Finds its way out of a maze it can't see.",
    enter: "Enter the maze",
  },
  alcyone: {
    href: "/alcyone",
    name: "Alcyone 2.0",
    word: "Alcyone",
    line: "A baby language model, trained from zero.",
    enter: "Talk to Alcyone",
  },
  mail: {
    href: "/mail",
    name: "Mail AI",
    word: "Mail",
    line: "Reads every letter, day and night.",
    enter: "Open the mailroom",
  },
  farm: {
    href: "/farm",
    name: "Farm AI",
    word: "Farm",
    line: "Runs a whole farm on its own, then sleeps.",
    enter: "Visit the farm",
  },
};

export const ORDER: readonly Project[] = ["maze", "alcyone", "mail", "farm"];

export const nextRobot = (p: Project): Project => ORDER[(ORDER.indexOf(p) + 1) % ORDER.length];
export const projectAt = (pathname: string) => ORDER.find((p) => pathname === ROBOTS[p].href) ?? null;

/** Robot yang jamnya paling dekat dengan jam pengunjung. */
export const robotAt = (hour: number): Project => (hour < 5 ? "maze" : hour < 16 ? "farm" : hour < 19 ? "mail" : "alcyone");

/**
 * Arah sapuan garis dither saat pindah halaman (lihat components/site/page-wipe.tsx):
 * `dive` halaman baru naik dari bawah, `east`/`west` ke robot di kanan/kiri, `home` kembali ke landing.
 */
export type Wipe = "dive" | "east" | "west" | "home";
export const wipeBetween = (from: Project, to: Project): Wipe =>
  ORDER.indexOf(to) > ORDER.indexOf(from) ? "east" : "west";
