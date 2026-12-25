/**
 * Oyun kodu portalları doğrudan tanımaz, yalnızca bu arayüzü çağırır.
 * Poki ya da CrazyGames'e çıkılacağında bu arayüzü uygulayan yeni bir sınıf
 * yazmak ve main.ts'de StandalonePlatform yerine onu vermek yeterlidir.
 */
export interface PlatformAdapter {
  init(): Promise<void>;
  gameplayStart(): void;
  gameplayStop(): void;
  /** Reklam arası. `mute` reklam boyunca oyunun sesini kapatmak için verilir. */
  commercialBreak(mute: (on: boolean) => void): Promise<void>;
}

export class StandalonePlatform implements PlatformAdapter {
  async init() {}
  gameplayStart() {}
  gameplayStop() {}
  async commercialBreak() {}
}
