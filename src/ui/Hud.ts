import type { Game } from '../gameplay/Game';
import type { Part } from '../gameplay/Person';

const el = (cls: string, html = '') => {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  return d;
};
const nf = (n: number, d = 0) => n.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Oyun içi göstergeler ve dürbün katmanı. */
export class Hud {
  private g: CanvasRenderingContext2D;
  private tl = el('tl', '<div class="goal"></div><div class="targets"></div><div class="status"></div><div class="clock"></div>');
  private windBox = el('wind', '<canvas width="39" height="15"></canvas><span></span>');
  private br = el('br', '<div class="rounds"></div><span></span>');
  private bl = el('bl hp', '<span>Sağlık</span><div class="bar"><i></i></div>');
  private breath = el('breath', '<span></span><div class="bar"><i></i></div>');
  private dist = el('dist');
  private mark = el('mark');
  private pop = el('pop');
  private msg = el('msg');
  private hint = el('hint');
  private dot = el('dot');
  private hold = el('hold', 'Yeniden başlatılıyor<div class="bar"><i></i></div>');
  private popT = 0;
  private msgT = 0;
  private cache = new Map<HTMLElement, string>();
  private tutorial = 0;

  constructor(private root: HTMLElement, private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    root.append(this.tl, this.windBox, this.br, this.bl, this.breath, this.dist, this.dot, this.mark, this.pop, this.msg, this.hint, this.hold);
  }

  show(on: boolean) {
    this.root.hidden = !on;
    if (!on) this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  reset(game: Game, teach: boolean) {
    this.popT = this.msgT = 0;
    this.pop.classList.remove('on');
    this.msg.classList.remove('on');
    this.tutorial = teach ? 1 : 0;
    this.tl.children[0].textContent = game.def.goal;
  }

  private set(node: HTMLElement, key: string, apply: () => void) {
    if (this.cache.get(node) === key) return;
    this.cache.set(node, key);
    apply();
  }

  hit(part: Part, kill: boolean, distance: number, civil: boolean, what: string) {
    this.mark.style.color = civil ? '#c9b8ff' : part === 'head' ? '#ff5a3c' : kill ? '#ffd23f' : '#ffffff';
    this.mark.classList.remove('on');
    void this.mark.offsetWidth;
    this.mark.classList.add('on');
    this.pop.textContent = `${what}, ${nf(distance)} m`;
    this.pop.style.color = part === 'head' && !civil ? '#ffb08a' : '';
    this.pop.classList.add('on');
    this.popT = 2.2;
  }

  message(text: string, tone: string) {
    this.msg.textContent = text;
    this.msg.dataset.t = tone;
    this.msg.classList.add('on');
    this.msgT = 2.6;
  }

  update(game: Game, dt: number, restartHold: number) {
    this.root.classList.toggle('cine', !!game.cine);
    if (!game.xray.active) this.popT -= dt;
    this.msgT -= dt;
    this.pop.hidden = game.xray.active;
    if (this.popT <= 0) this.pop.classList.remove('on');
    if (this.msgT <= 0) this.msg.classList.remove('on');

    const alive = game.targetsLeft, total = game.targetsTotal;
    const targets = this.tl.children[1] as HTMLElement;
    this.set(targets, `${alive}/${total}`, () => { targets.innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < alive ? '' : 'off'}"></i>`).join(''); });
    const st = this.tl.children[2] as HTMLElement;
    const duel = !!game.def.duel, practice = !!game.def.practice;
    this.set(st, game.status + game.def.id, () => {
      st.dataset.s = duel ? '' : game.status;
      st.textContent = practice || duel ? '' : { gizli: 'Fark edilmedin', suphe: 'Şüphelendiler', alarm: 'Alarm verildi' }[game.status];
    });

    const left = game.timeLeft, clock = this.tl.children[3] as HTMLElement;
    const time = left === null ? '' : `Tahliyeye ${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}`;
    this.set(clock, time, () => { clock.textContent = time; clock.classList.toggle('late', left !== null && left <= 30); });

    const cw = Math.round(game.crossWind * 10) / 10;
    this.set(this.windBox, String(cw), () => {
      this.windBox.lastElementChild!.textContent = Math.abs(cw) < 0.1 ? 'Rüzgâr yok' : `${nf(Math.abs(cw), 1)} m/sn`;
      this.drawWind(cw);
    });

    const rounds = this.br.children[0] as HTMLElement;
    this.set(rounds, `${game.ammo}/${game.stats.mag}`, () => { rounds.innerHTML = Array.from({ length: game.stats.mag }, (_, i) => `<i class="${i < game.ammo ? '' : 'off'}"></i>`).join(''); });
    const rs = this.br.children[1] as HTMLElement;
    const label = game.reload > 0 ? 'Dolduruluyor' : Number.isFinite(game.reserve) ? `Yedek ${game.reserve}` : 'Sınırsız';
    this.set(rs, label, () => { rs.textContent = label; });

    const hp = Math.max(0, Math.round(game.hp));
    this.set(this.bl, `${hp}|${game.crouch > 0.5}`, () => {
      (this.bl.querySelector('i') as HTMLElement).style.width = `${hp}%`;
      this.bl.children[0].textContent = game.crouch > 0.5 ? 'Siperdesin' : 'Sağlık';
    });

    const scoped = game.scopeT > 0.75 && !game.cine;
    this.root.classList.toggle('scoped', scoped);
    this.breath.hidden = this.dist.hidden = !scoped;
    this.dot.hidden = game.scopeT > 0.1 || game.crouch > 0.5;
    if (scoped) {
      this.breath.classList.toggle('tired', game.exhausted > 0);
      (this.breath.querySelector('i') as HTMLElement).style.width = `${Math.round(game.breath * 100)}%`;
      this.breath.children[0].textContent = game.exhausted > 0 ? 'Nefes toparlanıyor' : game.holding ? 'Nefes tutuluyor' : 'Shift: nefes tut';
      this.dist.innerHTML = game.range ? `${nf(game.range)} m${game.propLabel || game.soft ? `<small>${game.propLabel || 'Mermi deler'}</small>` : ''}` : '– m';
    }
    this.hold.hidden = restartHold <= 0.15;
    (this.hold.querySelector('i') as HTMLElement).style.width = `${Math.min(100, restartHold * 100)}%`;
    this.teach(game);
    this.drawScope(game);
  }

  /** İlk görevde sırayla gösterilen ipuçları; her biri uygulanınca kapanır. */
  private teach(game: Game) {
    let text = '';
    if (this.tutorial === 1) { text = 'Dürbüne bakmak için sağ tuşu basılı tut'; if (game.scopeT > 0.9) this.tutorial = 2; }
    else if (this.tutorial === 2) { text = 'Shift ile nefesini tut, nişangâh dursun'; if (game.holding && game.breath < 0.85) this.tutorial = 3; }
    else if (this.tutorial === 3) { text = 'Mesafeyi oku. 100 metrede ortayı, 200 metrede “2” çizgisini hedefe koy ve sol tıkla'; if (game.shots > 0) this.tutorial = 4; }
    else if (this.tutorial === 4) { text = 'Ateş altında kalırsan Boşluk ile sipere gir'; if (game.crouch > 0.8 || game.shots > 2) this.tutorial = 0; }
    this.set(this.hint, text, () => { this.hint.textContent = text; });
  }

  private drawWind(cw: number) {
    const g = (this.windBox.firstElementChild as HTMLCanvasElement).getContext('2d')!;
    g.clearRect(0, 0, 39, 15);
    const n = Math.round(Math.min(1, Math.abs(cw) / 9) * 13), dir = Math.sign(cw);
    const arrow = (color: string, grow: number) => {
      g.fillStyle = color;
      if (!n) { g.fillRect(18 - grow, 6 - grow, 3 + grow * 2, 3 + grow * 2); return; }
      g.fillRect(19 - n - grow, 6 - grow, n * 2 + 1 + grow * 2, 3 + grow * 2);
      for (let i = 0; i < 6; i++) g.fillRect(19 + dir * (n + 5 - i) - grow, 7 - i - grow, 1 + grow * 2, i * 2 + 1 + grow * 2);
    };
    arrow('#15303a', 1);
    arrow('#fff7e0', 0);
  }

  /** X-ray raporu: hasar gören her dokudan listeye bir çizgi çekilir. */
  private drawLabels(game: Game, w: number, h: number) {
    const g = this.g, cam = game.camera, x = Math.round(w * 0.72);
    g.font = "17px 'Jersey 15', sans-serif";
    g.textBaseline = 'middle';
    game.xray.labels.filter((l) => l.shown).forEach((l, i) => {
      const p = l.at.clone().project(cam);
      const px = Math.round((p.x * 0.5 + 0.5) * w), py = Math.round((0.5 - p.y * 0.5) * h), y = Math.round(h * 0.24) + i * 24;
      const organ = /delindi|parçalandı|damar/.test(l.text);
      g.fillStyle = organ ? '#ff7a6b' : '#fff7e0';
      // Piksel çizgi: önce çapraz, sonra yatay
      const n = Math.max(Math.abs(x - 14 - px), Math.abs(y - py));
      for (let k = 0; k <= n; k += 2) g.fillRect(Math.round(px + ((x - 14 - px) * k) / n), Math.round(py + ((y - py) * k) / n), 1, 1);
      g.fillRect(x - 14, y, 9, 1);
      g.fillRect(px - 2, py - 2, 5, 5);
      g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#0c1a20';
      g.strokeText(l.text, x, y);
      g.fillText(l.text, x, y);
    });
  }

  private drawScope(game: Game) {
    const W = innerWidth, H = innerHeight;
    const px = Math.max(1, Math.round(H / 440));
    const w = Math.ceil(W / px), h = Math.ceil(H / px);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    const g = this.g;
    g.clearRect(0, 0, w, h);
    if (game.cine) {
      g.fillStyle = '#0c1a20';
      const bar = Math.round(h * 0.09);
      g.fillRect(0, 0, w, bar);
      g.fillRect(0, h - bar, w, bar);
      if (game.xray.active) this.drawLabels(game, w, h);
      return;
    }
    if (game.scopeT < 0.7) return;
    const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    const R = Math.floor(h * 0.47);
    // Piksel basamaklı daire maskesi
    g.fillStyle = '#0c1a20';
    for (let y = 0; y < h; y++) {
      const dy = y - cy;
      const half = Math.abs(dy) >= R ? 0 : Math.floor(Math.sqrt(R * R - dy * dy));
      if (!half) g.fillRect(0, y, w, 1);
      else { g.fillRect(0, y, cx - half, 1); g.fillRect(cx + half + 1, y, w - cx - half, 1); }
    }
    const ring = (r: number, t: number, color: string) => {
      g.fillStyle = color;
      for (let y = -r; y <= r; y++) {
        const o = Math.floor(Math.sqrt(r * r - y * y)), inner = r - t, i = Math.abs(y) >= inner ? 0 : Math.floor(Math.sqrt(inner * inner - y * y));
        g.fillRect(cx - o, cy + y, o - i || 1, 1);
        g.fillRect(cx + (i || 0), cy + y, o - i || 1, 1);
        if (!i) g.fillRect(cx - o, cy + y, o * 2, 1);
      }
    };
    ring(R + 5, 5, '#28454f');
    ring(R, 2, '#0c1a20');

    const k = h / 2 / Math.tan((game.fov * Math.PI) / 360);
    const at = (angle: number) => Math.round(Math.tan(angle) * k);
    const ink = '#101418';
    g.fillStyle = ink;
    // Artı: kalın kollar, ince merkez
    const gap = 5, thin = Math.floor(R * 0.55);
    g.fillRect(cx - thin, cy, thin - gap, 1); g.fillRect(cx + gap + 1, cy, thin - gap, 1);
    g.fillRect(cx, cy - thin, 1, thin - gap); g.fillRect(cx, cy + gap + 1, 1, Math.floor(R * 0.8));
    g.fillRect(cx - R, cy - 1, R - thin, 3); g.fillRect(cx + thin + 1, cy - 1, R - thin, 3); g.fillRect(cx - 1, cy - R, 3, R - thin);
    // Rüzgâr çizgileri: her biri 2 miliradyan (300 m'de 60 cm)
    for (let m = 1; m <= 8; m++) for (const s of [-1, 1]) {
      const x = at(m / 500);
      if (x > thin) break;
      const big = m % 4 === 0;
      if (x > gap) g.fillRect(cx + s * x, cy - (big ? 5 : 2), 1, big ? 11 : 5);
    }
    // Mesafe çizgileri: tüfeğin mermi hızına göre hesaplanır
    g.font = "13px 'Jersey 15', sans-serif";
    g.textBaseline = 'middle';
    let lastY = 0;
    for (let d = 150; d <= 400; d += 50) {
      const y = at(game.holdFor(d));
      if (y > R * 0.85 || y - lastY < 3) continue;
      const big = d % 100 === 0;
      g.fillStyle = ink;
      g.fillRect(cx - (big ? 11 : 5), cy + y, big ? 23 : 11, 1);
      if (big && y > 8) {
        const n = String(d / 100);
        g.lineWidth = 3; g.strokeStyle = '#ffffffcc';
        g.strokeText(n, cx - 21, cy + y + 1);
        g.fillText(n, cx - 21, cy + y + 1);
      }
      lastY = y;
    }
    g.fillStyle = '#e8321c';
    g.fillRect(cx, cy, 1, 1);
    g.fillRect(cx - 1, cy, 3, 1);
    g.fillRect(cx, cy - 1, 1, 3);
    g.fillStyle = '#8fb0b4';
    g.font = "16px 'Jersey 15', sans-serif";
    g.fillText(`${nf(game.zoom, game.zoom % 1 ? 1 : 0)}×`, cx + Math.floor(R * 0.78) + 24, cy + Math.floor(R * 0.78));
  }
}
