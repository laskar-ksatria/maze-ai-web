/** Dunia Alcyone: rumah bertopi tidur di bawah gugus Pleiades. Memakai pemandangan landing, berhenti di jam tidur. */
import type { Kit } from "@/lib/kit/kit";
import { mkc } from "@/lib/farm/art";
import { Panorama } from "@/lib/scene/panorama";
import type { Tick, View, World } from "@/lib/scene/world";

export class AlcyoneWorld implements World {
  private cv = mkc(1, 1);
  private scene: Panorama;
  private size = [1, 1];
  private key = "";

  constructor(kit: Kit) {
    this.scene = new Panorama(this.cv.getContext("2d")!, kit);
    this.scene.snap("alcyone");
  }

  layout(w: number, h: number) {
    this.size = [w, h];
    this.cv.width = w;
    this.cv.height = h;
    this.key = "";
  }

  live() {}

  draw(c: CanvasRenderingContext2D, { fx, gy, calm }: View, { clock, pointer }: Tick) {
    const [w, h] = this.size;
    // tempat robotnya baru diketahui di sini; pemandangannya disusun ulang hanya bila bergeser
    const key = `${fx},${gy}`;
    if (key !== this.key) {
      this.key = key;
      this.scene.layout({ w, h, gy, spots: [fx, fx, fx, fx], upright: w < h });
    }
    this.scene.calm = calm ?? null;
    this.scene.draw(clock, pointer);
    c.drawImage(this.cv, 0, 0);
  }
}
