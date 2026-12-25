import type { Sfx } from '../core/Audio';
import { writeSave, type SaveData, type Settings } from '../core/Save';
import type { Result } from '../gameplay/Game';
import { KUZGUN, UPGRADES } from '../gameplay/Upgrades';
import { LEVELS, RANGE } from '../levels';
import type { LevelDef } from '../levels/types';

type Panel = 'gorev' | 'atolye' | 'ayarlar' | 'kayitlar';

export interface MenuActions {
  preview(def: LevelDef): void;
  start(def: LevelDef): void;
  resume(): void;
  restart(): void;
  quit(): void;
  settings(): void;
}

const num = (n: number) => Math.round(n).toLocaleString('tr-TR');
const stars = (n: number) => `<span class="stars" role="img" aria-label="${n} yıldız">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
const KEYS = `<div class="keys"><kbd>Fare</kbd><span>Nişan al</span><kbd>Sağ tuş</kbd><span>Dürbün</span><kbd>Tekerlek</kbd><span>Yakınlaştır</span><kbd>Shift</kbd><span>Nefes tut (dürbünde)</span><kbd>Sol tuş</kbd><span>Ateş</span><kbd>Boşluk</kbd><span>Sipere gir</span><kbd>R</kbd><span>Doldur; basılı tut: baştan başla</span><kbd>Boşluk</kbd><span>Ağır çekimi geç</span><kbd>Esc</kbd><span>Duraklat</span></div>`;

export class Menus {
  selected: LevelDef;
  private panel: Panel = 'gorev';

  constructor(private root: HTMLElement, private save: SaveData, private sfx: Sfx, private act: MenuActions) {
    this.selected = LEVELS.find((l) => !save.levels[l.id]) ?? LEVELS[0];
    root.addEventListener('click', (e) => this.click(e));
    root.addEventListener('input', (e) => this.input(e));
  }

  unlocked(i: number) {
    return i === 0 || !!this.save.levels[LEVELS[i - 1].id];
  }

  hide() {
    this.root.innerHTML = '';
  }

  main() {
    const s = this.save;
    const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
    this.root.innerHTML = `
      <div class="menu">
        <h1>Tek <br>Nefes</h1>
        <div class="card missions">
          ${LEVELS.map((l, i) => {
            const open = this.unlocked(i);
            return `<button class="mission" data-level="${l.id}" aria-current="${l === this.selected}" ${open ? '' : 'disabled'}>
              <span class="m">${l.range[1]}</span><span><b>${l.name}</b><small>${open ? l.place : 'Önceki görevi tamamla'}</small></span>${open ? stars(s.levels[l.id]?.stars ?? 0) : ''}</button>`;
          }).join('')}
          <button class="mission" data-level="poligon" aria-current="${this.selected === RANGE}"><span class="m">∞</span><span><b>Poligon</b><small>Serbest atış</small></span></button>
        </div>
        <div class="side">
          <div class="card scrollcard" id="panel">${this.panelHtml(touch)}</div>
          <div class="row nav">
            <span class="money">${num(s.money)} puan</span>
            ${([['gorev', 'Görev'], ['atolye', 'Atölye'], ['ayarlar', 'Ayarlar'], ['kayitlar', 'Kayıtlar']] as const).map(([id, n]) => `<button class="btn" data-panel="${id}" aria-pressed="${this.panel === id}">${n}</button>`).join('')}
          </div>
        </div>
      </div>`;
    // Kısa ekranda liste kayar; seçili görev görünür kalsın
    this.root.querySelector('.mission[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  }

  private panelHtml(touch: boolean): string {
    const s = this.save, l = this.selected;
    if (this.panel === 'atolye') {
      return `<h2>Atölye</h2><div class="list">${UPGRADES.map((u) => {
        const lv = s.upgrades[u.id], max = lv >= u.costs.length;
        return `<div class="up"><span>${u.name}<span class="pips">${u.costs.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span><small>${u.what}: ${u.show(u.values[lv])}${max ? '' : `, sonraki ${u.show(u.values[lv + 1])}`}</small></span>
          <button class="btn" data-buy="${u.id}" ${max || s.money < u.costs[lv] ? 'disabled' : ''}>${max ? 'Tamam' : num(u.costs[lv])}</button></div>`;
      }).join('')}
        <div class="up"><span>Kuzgun tüfeği<small>Zırhı deler, mermisi ${KUZGUN.speedBonus} m/sn daha hızlıdır</small></span>
          ${s.ownsKuzgun ? `<button class="btn" data-rifle>${s.rifle === 'kuzgun' ? 'Bırak' : 'Kuşan'}</button>` : `<button class="btn" data-buy="kuzgun" ${s.money < KUZGUN.cost ? 'disabled' : ''}>${num(KUZGUN.cost)}</button>`}</div>
      </div>`;
    }
    if (this.panel === 'ayarlar') return `<h2>Ayarlar</h2>${this.settingsHtml()}${KEYS}`;
    if (this.panel === 'kayitlar') {
      const t = s.stats, tries = Object.values(t.attempts).reduce((a, b) => a + b, 0);
      return `<h2>Kayıtlar</h2><dl class="facts"><dt>Atış</dt><dd>${num(t.shots)}</dd><dt>İsabet</dt><dd>${t.shots ? `%${Math.round((t.hits / t.shots) * 100)}` : 'Henüz atış yok'}</dd><dt>Kafa vuruşu</dt><dd>${num(t.heads)}</dd><dt>En uzun</dt><dd>${num(t.longest)} m</dd><dt>Deneme</dt><dd>${num(tries)}</dd>${t.fps ? `<dt>Kare hızı</dt><dd>${num(t.fps)} FPS</dd>` : ''}</dl><p class="note">Bu bilgiler yalnızca bu tarayıcıda durur.</p>`;
    }
    const best = s.levels[l.id]?.best;
    const w = l.wind.speed ? `${l.wind.speed} m/sn, ${l.wind.deg === 90 ? 'sağa' : 'sola'} esiyor` : 'Yok';
    return `<h2>${l.name}</h2><p>${l.brief}</p>
      <dl class="facts"><dt>Hedef</dt><dd>${l.goal}</dd><dt>Menzil</dt><dd>${l.range[0]}–${l.range[1]} m</dd><dt>Rüzgâr</dt><dd>${w}</dd><dt>İpucu</dt><dd>${l.tip}</dd>${best ? `<dt>En iyi</dt><dd>${num(best)} puan</dd>` : ''}</dl>
      ${touch ? '<p class="note">Oyun fare ve klavye ister. Bilgisayarda aç.</p>' : `<button class="btn go" data-do="start">${l.practice ? 'Atışa başla' : 'Görevi başlat'}</button>`}`;
  }

  private settingsHtml() {
    const c = this.save.settings;
    const check = (k: keyof Settings, n: string) => `<label for="s-${k}">${n}</label><input type="checkbox" id="s-${k}" data-set="${k}" ${c[k] ? 'checked' : ''}>`;
    return `<div class="set">
      <label for="s-sens">Fare hassasiyeti</label><input type="range" id="s-sens" data-set="sensitivity" min="0.2" max="3" step="0.05" value="${c.sensitivity}">
      <label for="s-vol">Ses</label><input type="range" id="s-vol" data-set="volume" min="0" max="1" step="0.05" value="${c.volume}">
      <span>Piksel boyutu</span><span class="seg">${(['ince', 'orta', 'iri'] as const).map((p) => `<button data-pixel="${p}" aria-pressed="${c.pixel === p}">${p[0].toLocaleUpperCase('tr') + p.slice(1)}</button>`).join('')}</span>
      ${check('scopeToggle', 'Dürbün tek tıkla açılsın')}${check('bulletCam', 'Mermi kamerası')}${check('xray', 'X-ray isabet kamerası')}${check('gore', 'Kan ve kopan uzuvlar')}${check('shadows', 'Gölgeler')}${check('invertY', 'Dikey ekseni ters çevir')}
    </div>`;
  }

  pause(note = '') {
    this.root.innerHTML = `<div class="modal"><div class="card scrollcard" style="max-height:92vh" role="dialog" aria-label="Duraklatıldı"><h2>Duraklatıldı</h2>${note ? `<p>${note}</p>` : ''}
      <div class="row"><button class="btn go" data-do="resume">Devam et</button><button class="btn" data-do="restart">Baştan başla</button><button class="btn pale" data-do="quit">Menüye dön</button></div>
      <div style="height:18px"></div>${this.settingsHtml()}${KEYS}</div></div>`;
    (this.root.querySelector('[data-do=resume]') as HTMLElement).focus();
  }

  result(def: LevelDef, r: Result, earned: number, next: LevelDef | null) {
    const acc = r.shots ? Math.round((r.hits / r.shots) * 100) : 0;
    const missing = [acc < 70 ? 'isabet oranı en az %70 olsun' : '', r.quiet ? '' : def.duel ? 'sağlığın 60’ın üstünde kalsın' : 'alarm çalmasın'].filter(Boolean);
    this.root.innerHTML = `<div class="modal"><div class="card" role="dialog" aria-label="Görev sonucu">
      <h2>${r.win ? 'Görev tamam' : 'Görev başarısız'}</h2>
      ${r.win ? stars(r.stars) : `<p>${r.reason}</p>`}
      ${r.win ? `<div class="score">${r.lines.map(([a, b]) => `<span>${a}</span><span>${num(b)}</span>`).join('')}<span class="sum">Kazanılan puan</span><span class="sum">${num(earned)}</span></div>` : ''}
      <p class="note">${r.shots} atış, %${acc} isabet${r.longest ? `, en uzun ${num(r.longest)} m` : ''}.${earned < r.score ? ' Tekrar oynanan görevde yalnızca rekorunu aştığın kadar ve küçük bir pay kazanırsın.' : ''}${r.win && missing.length ? ` Eksik yıldız için ${missing.join(' ve ')}.` : ''}</p>
      <div class="row">${r.win && next ? '<button class="btn go" data-do="next">Sonraki görev</button>' : ''}<button class="btn ${r.win ? '' : 'go'}" data-do="restart">${r.win ? 'Tekrar oyna' : 'Yeniden dene'}</button><button class="btn pale" data-do="quit">Menüye dön</button></div>
      ${r.win && !next ? '<p class="note">Bütün görevleri bitirdin. Eksik yıldızlar için geri dönebilirsin.</p>' : ''}
    </div></div>`;
    this.nextLevel = next;
    (this.root.querySelector('.btn.go, .btn') as HTMLElement).focus();
  }
  private nextLevel: LevelDef | null = null;
  private click(e: Event) {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || b.disabled) return;
    this.sfx.unlock();
    this.sfx.click();
    const d = b.dataset, s = this.save;
    if (d.level) {
      this.selected = d.level === 'poligon' ? RANGE : LEVELS.find((l) => l.id === d.level)!;
      this.panel = 'gorev';
      this.act.preview(this.selected);
      this.main();
      (this.root.querySelector(`[data-level=${d.level}]`) as HTMLElement).focus();
    } else if (d.panel) {
      this.panel = d.panel as Panel;
      this.main();
    } else if (d.buy) {
      if (d.buy === 'kuzgun') { s.money -= KUZGUN.cost; s.ownsKuzgun = true; s.rifle = 'kuzgun'; } else {
        const u = UPGRADES.find((x) => x.id === d.buy)!;
        s.money -= u.costs[s.upgrades[u.id]];
        s.upgrades[u.id]++;
      }
      this.sfx.buy();
      this.changed();
      this.main();
    } else if (d.rifle !== undefined) {
      s.rifle = s.rifle === 'kuzgun' ? 'saka' : 'kuzgun';
      this.changed();
      this.main();
    } else if (d.pixel) {
      s.settings.pixel = d.pixel as Settings['pixel'];
      b.parentElement!.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      this.changed();
    } else if (d.do === 'start') this.act.start(this.selected);
    else if (d.do === 'next' && this.nextLevel) { this.selected = this.nextLevel; this.panel = 'gorev'; this.act.quit(); }
    else if (d.do === 'resume') this.act.resume();
    else if (d.do === 'restart') this.act.restart();
    else if (d.do === 'quit') this.act.quit();
  }

  private input(e: Event) {
    const t = e.target as HTMLInputElement, k = t.dataset.set as keyof Settings | undefined;
    if (!k) return;
    Object.assign(this.save.settings, { [k]: t.type === 'checkbox' ? t.checked : Number(t.value) });
    this.changed();
  }

  private changed() {
    writeSave(this.save);
    this.act.settings();
  }
}
