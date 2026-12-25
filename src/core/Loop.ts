export const FIXED_DT = 1 / 120;

/**
 * Sabit zaman adımlı döngü. Fizik ekran yenileme hızından bağımsız çalışır;
 * sekme değişince oluşan büyük sıçramalar 0,05 sn ile sınırlanır.
 */
export class Loop {
  private last = 0;
  private acc = 0;
  fps = 60;

  constructor(
    private step: (dt: number) => void,
    private frame: (dt: number) => void,
    private timeScale: () => number,
  ) {}

  start() {
    const tick = (now: number) => {
      const raw = (now - this.last) / 1000;
      this.last = now;
      if (raw > 0 && raw < 0.5) this.fps += (1 / raw - this.fps) * 0.05;
      this.advance(raw);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame((now) => {
      this.last = now;
      requestAnimationFrame(tick);
    });
  }

  advance(raw: number) {
    const dt = Math.min(Math.max(raw, 0), 0.05);
    this.acc += dt * this.timeScale();
    while (this.acc >= FIXED_DT) {
      this.step(FIXED_DT);
      this.acc -= FIXED_DT;
    }
    this.frame(dt);
  }
}
