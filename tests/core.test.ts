import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { driftAngle, holdAngle, pierce, segmentAabb, stepBullet, zeroAngle, ZERO_RANGE } from '../src/gameplay/Ballistics';
import { freshSave, parseSave } from '../src/core/Save';

/** Nişan çizgisi yatayken merminin `distance` metredeki konumu. */
function fly(speed: number, pitch: number, distance: number, wind = new Vector3(), dt = 1 / 120) {
  const p = new Vector3();
  const v = new Vector3(0, Math.sin(pitch), -Math.cos(pitch)).multiplyScalar(speed);
  const prev = new Vector3();
  while (-p.z < distance) {
    prev.copy(p);
    stepBullet(p, v, wind, dt);
  }
  return prev.lerp(p, (distance + prev.z) / (prev.z - p.z));
}

describe('balistik', () => {
  it('sıfırlama mesafesinde nişan noktasını vurur', () => {
    expect(Math.abs(fly(300, zeroAngle(300), ZERO_RANGE).y)).toBeLessThan(0.02);
  });
  it.each([50, 150, 300])('%i m için dürbün çizgisiyle isabet eder', (d) => {
    const y = fly(300, zeroAngle(300) + holdAngle(d, 300), d).y;
    expect(Math.abs(y)).toBeLessThan(0.05);
  });
  it('rüzgâr sapması formülle uyuşur', () => {
    const x = fly(300, 0, 300, new Vector3(7, 0, 0)).x;
    expect(x).toBeCloseTo(Math.tan(driftAngle(300, 300, 7)) * 300, 1);
  });
  it('kare hızı sonucu değiştirmez', () => {
    expect(fly(300, 0, 200, undefined, 1 / 30).y).toBeCloseTo(fly(300, 0, 200, undefined, 1 / 240).y, 1);
  });
  it('hızlı mermi ince duvarın içinden geçmez', () => {
    const wall = { minX: -1, minY: -1, minZ: -5.05, maxX: 1, maxY: 1, maxZ: -5 };
    expect(segmentAabb(0, 0, -3, 0, 0, -7, wall)).toBeCloseTo(0.5, 2);
    expect(segmentAabb(2, 0, -3, 2, 0, -7, wall)).toBe(-1);
  });
});

describe('kayıt', () => {
  it('bozuk kayıtta varsayılana döner', () => {
    expect(parseSave('{bozuk')).toEqual(freshSave());
    expect(parseSave('null')).toEqual(freshSave());
  });
  it('eksik alanları tamamlar', () => {
    const s = parseSave(JSON.stringify({ version: 1, money: 50, upgrades: { scope: 2 } }));
    expect(s.money).toBe(50);
    expect(s.upgrades).toEqual({ ...freshSave().upgrades, scope: 2 });
    expect(s.settings).toEqual(freshSave().settings);
  });
});

describe('delinen yüzeyler', () => {
  const box = { minX: -1, minY: -1, minZ: -12, maxX: 1, maxY: 1, maxZ: -10 };
  it('ahşabın arkasından yavaşlayarak çıkar', () => {
    const p = new Vector3(0, 0, -10), v = new Vector3(0, 0, -300);
    expect(pierce(new Vector3(0, 0, -10), p, v, { ...box, loss: 0.28 })).toBe(true);
    expect(p.z).toBeCloseTo(-12.02, 2);
    expect(v.length()).toBeCloseTo(216);
  });
  it('betonda ve hız yetmeyince durur', () => {
    const v = new Vector3(0, 0, -300), at = new Vector3(0, 0, -10);
    expect(pierce(at, at.clone(), v, box)).toBe(false);
    expect(pierce(at, at.clone(), v.setLength(150), { ...box, loss: 0.28 })).toBe(false);
  });
});
