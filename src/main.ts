import '@fontsource/jersey-15/latin-400.css';
import '@fontsource/jersey-15/latin-ext-400.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/pixelify-sans/latin-ext-700.css';
import './ui/style.css';
import { Sfx } from './core/Audio';
import { Input } from './core/Input';
import { Loop } from './core/Loop';
import { loadSave, writeSave } from './core/Save';
import { Game, type Result } from './gameplay/Game';
import { LEVELS } from './levels';
import type { LevelDef } from './levels/types';
import { StandalonePlatform, type PlatformAdapter } from './platform/PlatformAdapter';
import { Pipeline } from './rendering/Pipeline';
import { Hud } from './ui/Hud';
import { Menus } from './ui/Menus';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const view = $<HTMLCanvasElement>('view');

function boot() {
  const save = loadSave();
  const platform: PlatformAdapter = new StandalonePlatform();
  const sfx = new Sfx();
  sfx.setVolume(save.settings.volume);
  const pipe = new Pipeline(view);
  const input = new Input(view);
  const hud = new Hud($('hud'), $<HTMLCanvasElement>('scope'));
  let paused = false;
  let restartHold = 0;

  const game = new Game(pipe, sfx, save, {
    hit: (part, kill, d, civil, what) => hud.hit(part, kill, d, civil, what),
    message: (t, tone = 'info') => hud.message(t, tone),
    end: (r) => finish(r),
  });

  const start = (def: LevelDef) => {
    game.load(def, 'play');
    if (!def.practice) save.stats.attempts[def.id] = (save.stats.attempts[def.id] ?? 0) + 1;
    writeSave(save);
    menus.hide();
    hud.show(true);
    hud.reset(game, def.id === 'depo' && !save.levels.depo);
    paused = false;
    restartHold = 0;
    platform.gameplayStart();
    void input.capture();
  };

  const toMenu = () => {
    hud.show(false);
    paused = false;
    platform.gameplayStop();
    writeSave(save);
    game.load(menus.selected, 'menu');
    menus.main();
  };

  const finish = (r: Result) => {
    input.release();
    platform.gameplayStop();
    const def = game.def;
    let earned = 0;
    if (r.win) {
      const old = save.levels[def.id];
      // Tekrar oynayınca rekoru aşan fark + %25 pay verilir
      earned = old ? Math.round(Math.max(0, r.score - old.best) + Math.min(r.score, old.best) * 0.25) : r.score;
      save.money += earned;
      save.levels[def.id] = { stars: Math.max(old?.stars ?? 0, r.stars), best: Math.max(old?.best ?? 0, r.score) };
      sfx.win();
    } else sfx.lose();
    save.stats.fps = Math.round(loop.fps);
    writeSave(save);
    hud.show(false);
    const next = LEVELS[LEVELS.indexOf(def) + 1] ?? null;
    void platform.commercialBreak((m) => sfx.setMuted(m)).then(() => menus.result(def, r, earned, next));
  };

  const menus = new Menus($('ui'), save, sfx, {
    preview: (def) => game.load(def, 'menu'),
    start,
    resume: () => {
      menus.hide();
      paused = false;
      platform.gameplayStart();
      void input.capture();
    },
    restart: () => start(game.def),
    quit: toMenu,
    settings: () => {
      sfx.setVolume(save.settings.volume);
      game.applySettings();
    },
  });

  input.onLost = () => {
    if (game.mode !== 'play') return;
    paused = true;
    platform.gameplayStop();
    menus.pause();
  };
  input.onUnlockedMode = () => hud.message('Fare kilitlenemedi. Pencereyi tam ekran yap', 'warn');
  addEventListener('resize', () => pipe.resize());
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyR' && !e.repeat && game.mode === 'over') { sfx.unlock(); start(game.def); }
  });
  view.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fail('Grafik bağlantısı koptu. Sayfayı yenile.');
  });

  const loop = new Loop(
    (dt) => { if (!paused) game.step(dt); },
    (dt) => {
      if (!paused) {
        game.control(input, dt);
        restartHold = game.mode === 'play' && input.held('KeyR') ? restartHold + dt / 0.8 : 0;
        if (restartHold >= 1) { start(game.def); }
      }
      input.endFrame();
      game.frame(paused ? 0 : dt, game.mode !== 'menu');
      if (!$('hud').hidden) hud.update(game, dt, restartHold);
      sfx.ambience(dt, game.def.wind.speed, game.holding && !paused, game.mode === 'play' && !paused);
    },
    () => game.timeScale,
  );

  game.load(menus.selected, 'menu');
  menus.main();
  if (import.meta.env.DEV) Object.assign(window, { __t: { game, save, loop, menus, hud, input, pipe, start } });
  if (!(import.meta.env.DEV && location.hash === '#test')) loop.start();
  void platform.init();
}

function fail(text: string) {
  const d = document.createElement('div');
  d.className = 'modal';
  const c = document.createElement('div');
  c.className = 'card';
  c.textContent = text;
  d.append(c);
  document.body.append(d);
}

try {
  boot();
} catch (e) {
  console.error(e);
  fail('Oyun açılamadı. Tarayıcının donanım hızlandırması (WebGL) açık olmalı.');
}
