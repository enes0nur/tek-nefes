/** Fare kilidi (Pointer Lock) ve klavye. */
export class Input {
  dx = 0;
  dy = 0;
  wheel = 0;
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** Fare kilidi reddedilirse oyun kilitsiz modda sürer. */
  unlockedMode = false;
  active = false;
  onLost: () => void = () => {};
  onUnlockedMode: () => void = () => {};

  constructor(private el: HTMLElement) {
    addEventListener('mousemove', (e) => {
      if (!this.active) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    addEventListener('mousedown', (e) => this.active && this.set(`M${e.button}`));
    addEventListener('mouseup', (e) => this.down.delete(`M${e.button}`));
    addEventListener('wheel', (e) => {
      if (this.active) this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape' && this.unlockedMode) return this.lose();
      if (!e.repeat) this.set(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== this.el && !this.unlockedMode) this.lose();
    });
    document.addEventListener('visibilitychange', () => document.hidden && this.lose());
    addEventListener('blur', () => this.lose());
  }

  private set(code: string) {
    this.down.add(code);
    this.pressed.add(code);
  }

  private lose() {
    if (!this.active) return;
    this.release();
    this.onLost();
  }

  /** ESC sonrası tarayıcı ~1 sn kilit vermeyebilir; bu yüzden bir kez daha denenir. */
  async capture() {
    this.clear();
    this.active = true;
    this.unlockedMode = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await this.el.requestPointerLock();
        await new Promise((r) => setTimeout(r, 60));
        if (document.pointerLockElement === this.el) return;
      } catch {
        /* soğuma süresi ya da kısıtlı çerçeve */
      }
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1300));
      if (!this.active) return;
    }
    this.unlockedMode = true;
    this.onUnlockedMode();
  }

  release() {
    this.active = false;
    this.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  clear() {
    this.down.clear();
    this.pressed.clear();
    this.dx = this.dy = this.wheel = 0;
  }

  held(...codes: string[]) {
    return codes.some((c) => this.down.has(c));
  }
  hit(...codes: string[]) {
    return codes.some((c) => this.pressed.has(c));
  }
  endFrame() {
    this.pressed.clear();
    this.dx = this.dy = this.wheel = 0;
  }
}
