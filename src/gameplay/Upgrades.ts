import type { SaveData, UpgradeId } from '../core/Save';

export interface UpgradeDef { id: UpgradeId; name: string; what: string; costs: number[]; values: number[]; show(v: number): string }

export const UPGRADES: UpgradeDef[] = [
  { id: 'scope', name: 'Dürbün', what: 'En yüksek yakınlaştırma', costs: [500, 1100, 2000], values: [6, 8, 11, 15], show: (v) => `${v}×` },
  { id: 'breath', name: 'Nefes', what: 'Nefes tutma süresi', costs: [400, 900, 1600], values: [3.5, 4.5, 6, 8], show: (v) => `${v.toLocaleString('tr-TR')} sn` },
  { id: 'bolt', name: 'Sürgü', what: 'İki atış arası süre', costs: [450, 1000, 1700], values: [1.5, 1.25, 1.02, 0.82], show: (v) => `${v.toLocaleString('tr-TR')} sn` },
  { id: 'mag', name: 'Şarjör', what: 'Şarjördeki mermi', costs: [350, 900], values: [5, 7, 10], show: (v) => `${v} mermi` },
  { id: 'barrel', name: 'Namlu', what: 'Mermi hızı; düşüşü ve sapmayı azaltır', costs: [600, 1300, 2200], values: [300, 340, 390, 450], show: (v) => `${v} m/sn` },
];

export const KUZGUN = { cost: 3200, speedBonus: 60 };

export interface RifleStats { zoomMax: number; breath: number; boltTime: number; mag: number; speed: number; pierce: boolean }

export function rifleStats(s: SaveData): RifleStats {
  const v = (id: UpgradeId) => {
    const d = UPGRADES.find((u) => u.id === id)!;
    return d.values[Math.min(s.upgrades[id], d.values.length - 1)];
  };
  const k = s.rifle === 'kuzgun';
  return { zoomMax: v('scope'), breath: v('breath'), boltTime: v('bolt'), mag: v('mag'), speed: v('barrel') + (k ? KUZGUN.speedBonus : 0), pierce: k };
}
