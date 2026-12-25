import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { judge, traceWound, type FrameId } from '../src/gameplay/Anatomy';

// Önden bakan, dik duran beden: kollar ve bacaklar aşağı sarkar
const frames = [[0, 0.78, 0], [-0.32, 1.36, 0], [0.32, 1.36, 0], [-0.13, 0.78, 0], [0.13, 0.78, 0]].map(([x, y, z]) => new Matrix4().makeTranslation(x, y, z));
const whole = [9, 9, 9, 9, 9];
/** Önden arkaya (−z) düz atış; x, y gövde uzayında dünya konumudur. */
const shoot = (x: number, y: number, frame: FrameId, severed = whole) => judge(traceWound(frames, severed, new Vector3(x, y, 0.17), new Vector3(0, 0, -1), frame));
const texts = (r: ReturnType<typeof shoot>) => r.lines.map((l) => l.text);

describe('isabet bölgesi', () => {
  it('göğsün soluna gelen mermi kalbi parçalar ve anında öldürür', () => {
    const r = shoot(0.035, 0.78 + 0.4, 0);
    expect(texts(r)).toContain('Kalp parçalandı');
    expect(r.death).toBe(0);
  });
  it('sağ göğüste kalp değil sağ akciğer hasar görür', () => {
    const r = shoot(-0.11, 0.78 + 0.45, 0);
    expect(texts(r)).toContain('Sağ akciğer delindi');
    expect(texts(r)).not.toContain('Kalp parçalandı');
    expect(r.death).toBeGreaterThan(0);
  });
  it('karnın sağında karaciğer hasar görür', () => {
    expect(texts(shoot(-0.12, 0.78 + 0.262, 0))).toContain('Karaciğer parçalandı');
  });
  it('baş vuruşu kafatası ve beyni etkiler', () => {
    const r = shoot(0.03, 0.78 + 0.93, 0);
    expect(r.head).toBe(true);
    expect(texts(r)).toEqual(expect.arrayContaining(['Kafatası kırıldı', 'Beyin parçalandı']));
  });
  it('diz eklemi koparır', () => {
    expect(texts(shoot(0.13, 0.4, 4))).toEqual(['Sol diz koptu']);
  });
  it('kemiğe gelen mermi koparmaz, kırar', () => {
    const r = shoot(-0.32, 1.36 - 0.11, 1);
    expect(texts(r)).toEqual(['Sağ üst kol kemiği kırıldı']);
    expect(r.brokenLimbs).toEqual([1]);
    expect(r.death).toBeNull();
  });
  it('kemiği sıyıran mermi yalnızca et koparır', () => {
    const r = shoot(0.13 + 0.09, 0.78 - 0.2, 4);
    expect(r.flesh).toBe(true);
    expect(r.death).toBeNull();
  });
  it('kopmuş uzuv yeniden hasar almaz', () => {
    expect(texts(shoot(0.13, 0.4, 4, [9, 9, 9, 9, 1]))).toEqual(['Et koptu']);
  });
});
