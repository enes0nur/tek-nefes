export const UPGRADE_IDS = ['scope', 'breath', 'bolt', 'mag', 'barrel'] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];

export interface Settings {
  sensitivity: number;
  volume: number;
  pixel: 'ince' | 'orta' | 'iri';
  shadows: boolean;
  bulletCam: boolean;
  xray: boolean;
  /** Kan, et ve kopan uzuvlar. */
  gore: boolean;
  scopeToggle: boolean;
  invertY: boolean;
}

export interface SaveData {
  version: 1;
  money: number;
  upgrades: Record<UpgradeId, number>;
  rifle: 'saka' | 'kuzgun';
  ownsKuzgun: boolean;
  /** Bölüm kimliği -> kazanılan yıldız (1-3) ve en iyi puan. */
  levels: Record<string, { stars: number; best: number }>;
  settings: Settings;
  /** Yalnızca bu tarayıcıda tutulan istatistikler; hiçbir yere gönderilmez. */
  stats: { shots: number; hits: number; heads: number; longest: number; attempts: Record<string, number>; fps: number };
}

const KEY = 'tek-nefes-save';

export function freshSave(): SaveData {
  return {
    version: 1,
    money: 0,
    upgrades: { scope: 0, breath: 0, bolt: 0, mag: 0, barrel: 0 },
    rifle: 'saka',
    ownsKuzgun: false,
    levels: {},
    settings: { sensitivity: 1, volume: 0.7, pixel: 'orta', shadows: true, bulletCam: true, xray: true, gore: true, scopeToggle: false, invertY: false },
    stats: { shots: 0, hits: 0, heads: 0, longest: 0, attempts: {}, fps: 0 },
  };
}

/** Eksik ya da bozuk kayıtları varsayılanlarla tamamlar. */
export function parseSave(raw: string | null): SaveData {
  const base = freshSave();
  if (!raw) return base;
  try {
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (!d || typeof d !== 'object' || d.version !== 1) return base;
    return {
      ...base,
      ...d,
      upgrades: { ...base.upgrades, ...d.upgrades },
      levels: { ...d.levels },
      settings: { ...base.settings, ...d.settings },
      stats: { ...base.stats, ...d.stats, attempts: { ...d.stats?.attempts } },
    };
  } catch {
    return base;
  }
}

export function loadSave(): SaveData {
  try {
    return parseSave(localStorage.getItem(KEY));
  } catch {
    return freshSave();
  }
}

export function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* depolama kapalıysa oyun kayıtsız sürer */
  }
}
