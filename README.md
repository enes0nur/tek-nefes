# Tek Nefes

Tarayıcıda çalışan 3D pixel art keskin nişancı oyunu. Vite, TypeScript ve Three.js ile yazıldı.

## Oynamak

Bilgisayardaki `OYNA.html` (ya da `docs/index.html`) dosyasına çift tıkla. İnternet ve kurulum gerekmez.

| Tuş | İş |
| --- | --- |
| Fare / sağ tuş / tekerlek | Nişan al / dürbün / yakınlaştır |
| Shift | Nefes tut (dürbünde) |
| Sol tuş | Ateş |
| Boşluk | Sipere gir; ağır çekimde: geç |
| R | Doldur; basılı tutunca baştan başlar |
| Esc | Duraklat |

## Geliştirmek

[Node.js](https://nodejs.org) 22 veya üstü gerekir.

```
npm install
npm run dev      # geliştirme sunucusu
npm test         # balistik, anatomi ve kayıt testleri
npm run build    # dist/index.html (tek dosya)
npm run pages    # derler ve GitHub Pages'in yayınladığı docs/ klasörünü günceller
```

Yayınlamak için `dist/index.html` dosyasını zip'leyip itch.io'ya "HTML" projesi olarak yükle.

## Nerede ne var

- `src/levels/index.ts`: görevler (harita, düşman yolları, rüzgâr, metinler). Yeni görev buraya eklenir.
- `src/levels/chapter2.ts`: Gemini 4 Neon ile tasarlanan son dört görev (sönen lambalar, yakıt varilleri, konvoy, geri sayım)
- `src/gameplay/Convoy.ts`: hareketli araçlar
- `src/levels/LevelBuilder.ts`: bina, kasa, ağaç gibi harita parçaları; kurşun geçiren malzemeler (`SOFT`)
- `src/gameplay/Ballistics.ts`: yerçekimi, rüzgâr, sıfırlama mesafesi
- `src/gameplay/Anatomy.ts`: kemik, eklem ve organların yeri; hangi yaranın ne yaptığı
- `src/rendering/XRay.ts`: X-ray isabet animasyonu
- `src/gameplay/EnemyAI.ts`: devriye, şüphe, siper, karşı ateş, kaçış
- `src/gameplay/Upgrades.ts`: geliştirme fiyatları ve değerleri
- `src/rendering/`: piksel çizim hattı, dokular, tüfek, gökyüzü
- `src/ui/`: göstergeler, dürbün, menüler
- `src/platform/PlatformAdapter.ts`: Poki / CrazyGames için bağlantı noktası (henüz bağlı değil)

Modeller, dokular ve sesler kodda üretilir; dışarıdan varlık dosyası yoktur.
Yazı tipleri: Pixelify Sans ve Jersey 15 (SIL Open Font License).
