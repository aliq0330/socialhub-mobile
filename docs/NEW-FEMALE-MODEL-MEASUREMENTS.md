# Yeni Meshy kadın modeli: ölçüler (2026-12-15)

> **2026-12-16 notu:** Bu ölçüler 2026-12-15'teki "Refined Character" modeline aittir. Uygulamanın kadın avatarı artık başka bir Meshy modeli ("Female Character 20k Poly", bölüm 10bd) ve ölçüm aracı (`tools/avatar-stylized/measure_body.py`) depodan kaldırıldı (git geçmişinde: `git show 901af18:tools/avatar-stylized/measure_body.py`). Belge, Meshy'de kıyafet üretmek için tarihsel ölçü kaynağı olarak duruyor.

Sahibin yüklediği "Meshy_AI_Refined_Character_20k_Poly_20261215_animate.glb" modelinin ölçüleri. **Model uygulamaya alınmadı**, depoda da yok (RULES.md M.3,
kaynak GLB'ler herkese açık depoya konmaz); karar ve iş listesi `PROJECT_PROGRESS.md` bölüm 10bc'de. Bu belge, kıyafeti uygulamanın dışında (ör. Meshy'de)
bu gövdeye göre üretmek için ölçü kaynağıdır.

- **Nasıl ölçüldü:** modelin kendi geometrisi (T-poz, tek mesh, 20.000 üçgen) yatay ve kol kesitleriyle, iskelet eklemleri dinlenme pozundan. Araç:
  `python3 tools/avatar-stylized/measure_body.py <model.glb>` (yalnız numpy; GLB'yi hiçbir yere yazmaz). Aşağıdaki bölüm 4'ten sonrası aracın çıktısıdır.
- **Eksenler:** Y yukarı, +Z ön, +X vücudun solu; birimler santimetre (ham dosya metre). Yükseklikler zeminden.
- **Çevre türleri:** *slice* = yüzeyi izleyen çevre (göğüs arası çukura girer); *tape* = aynı kesitin dışbükey zarfı, yani göğüs ve kalçanın üzerinden geçen mezura.
- **Gövdedeki sütyen ve külot** gövdenin parçası (tek mesh, tek malzeme): ölçüler bu katmanlarla birlikte, ayrıca çıkarılmadı.

## 1. Kıyafet için özet

### Üst
| Ölçü | Yerden yükseklik | Çevre | Not |
| --- | --- | --- | --- |
| Boyun, en ince | 148 | **24,5** | 7,3 × 8,1 |
| Boyun tabanı | 144 | **33,9** | 13,1 × 8,3 |
| Omuz ucundan omuz ucuna | ≈142 | ≈**33** (tahmin) | omuz çizgisi neredeyse düz; kol kesiti merkezden 16 cm'de başlıyor. Bu değer kesitten değil silüetten okunan **tahmin** |
| Büst, en dolgun (tape) | 131 | **83,8** | slice 88,5; 24,1 × 23,2 |
| Büst ucu | 129,3 | – | iki uç arası 11,1; en önde z = 14,0 |
| Büst altı | 124 | **59,1** | slice 61,0; 20,0 × 16,1 |
| Bel, en ince | 117,5 | **48,5** | 16,8 × 12,8 |
| Orta bel | 110 | 65,0 | 23,0 × 16,2 |
| Alçak bel | 102 | 88,3 | 30,5 × 22,0 |
| Kalça, en geniş (tape) | 93,5 | **97,6** | slice 107,4; 36,0 × 22,1 |

Dikey boylar: boyun tabanından bele 26,5; omuz ucundan bele ≈24,5; boyun tabanından büst ucuna 14,7; büst ucundan bele 11,8.

Kol (sol; sağ simetrik). Mesafe merkez çizgisinden yatay:

| Yer | Merkezden mesafe | Çevre |
| --- | --- | --- |
| Omuz ucu | ≈16 | 25,0 |
| Üst kol, en dolgun | 20 | 21,9 |
| Dirsek (eklem 28,7) | 28-32 | 19,1-19,7 |
| Ön kol | 36 | 16,8 |
| Bilek, en ince | 42-44 | **13,3** |
| Avuç, en geniş | 50 | 21,5 |
| Parmak ucu | 61,6 | – |

Kol boyları omuz ucundan (x = 16): kısa kol 9-10, dirseğe 14, 3/4 kol ≈20, **bileğe 27**. Merkezden (boyun arkası) bileğe 43.
Üst kol eklemden dirseğe 17,4, dirsekten ele (bilek eklemi) 16,0 (bölüm 7).

### Alt
| Ölçü | Yerden yükseklik | Çevre |
| --- | --- | --- |
| Kasık (iç boy = bu değer) | **92,5** | – |
| Dış boy (belden yere) | 117,5 | – |
| Oturak (belden kasığa) | 25,0 | – |
| Alçak belde oturak (102'den) | 9,5 | – |
| Üst uyluk, tek bacak | 90 | 58,7 |
| Orta uyluk | 78 | 52,5 |
| Diz | 54-58 | 32,2-33,6 |
| Baldır, en dolgun | 42 | **39,3** |
| Ayak bileği, en ince | 18-22 | **19,4-19,5** |
| Ayak | – | boy 22,5, genişlik 10,0 |

Etek için iki bacağı birlikte saran çevre (tape): 90 cm'de 96,5; 78'de 89,3; 70'te 77,4; 58'de 69,7 (diz hizası); 42'de 84,7 (baldır); 22'de 65,2 (bilek hizası).

## 2. Meshy'de kullanım notları
- **Poz:** T-poz. Kıyafeti T-pozda üret; kollar aşağıdaysa kolların çevreleri kayar.
- **Boşluk kuralı (RULES.md M.4):** sıkı oturan kıyafet bedenden 3-4 mm açıkta durur. Çevreye ≈ **+2 ila 2,5 cm** ekle (2π × 0,35 cm). Örnek: bel 48,5 → kıyafet beli ≈ 51. Bol parçalar (etek kabarıklığı, kargo cep) tasarım gereği daha açık olabilir.
- **Oranlar zor:** bel 48,5, kalça 97,6, büst 83,8: bel ile kalça farkı 49 cm. Meshy bunu kendiliğinden vermez; metne sayıları ve "very narrow waist, wide hips, fitted" yaz.
- **Gövde ve kıyafet birlikte:** kıyafet giydirildiğinde altındaki gövde üçgenleri gizlenir; bu yüzden kıyafet gövdeye **içeri girmeden** ve **delik bırakmadan** oturmalı.

## 3. Bu belgenin sınırları
- Ölçüler yalnız T-pozdaki geometriden; kol aşağıdaki pozda koltuk altı ve omuz çevreleri farklı olur.
- Omuz genişliği silüetten tahmindir (yukarıdaki tabloda işaretli).
- Bu model uygulamanın gövde hattına yüklenmedi; ölçüler uygulamadaki kadın gövdesininkilerden farklı (o 166 cm boyunda). İkisini karıştırma.
- Lisans: Meshy planı bu dosya için **Doğrulanması gerekiyor** (`PROJECT_PROGRESS.md` bölüm 10bc).

## 4. Tam ölçü tablosu (`measure_body.py` çıktısı)

### 4.1 General
- Triangles 20000, vertices 13870; height **171.0 cm** (floor to top of head); T-pose span (finger tip to finger tip) **123.2 cm**.
- Bounding box: x -61.6 … 61.6, y -0.0 … 171.0, z -14.0 … 14.0 (cm). +X is the body's left, +Z is the front.

### 4.2 Trunk, every 2 cm (cm; "front"/"back" = z of the surface, front positive)
| height | slice | tape | width | depth | front | back |
|---|---|---|---|---|---|---|
| 94 | 105.3 | 97.6 | 35.9 | 22.3 | 9.4 | -12.9 |
| 96 | 100.9 | 96.5 | 34.9 | 22.5 | 8.9 | -13.6 |
| 98 | 97.5 | 94.2 | 33.6 | 22.3 | 8.3 | -13.9 |
| 100 | 93.0 | 90.8 | 32.2 | 21.7 | 7.8 | -13.9 |
| 102 | 88.3 | 87.0 | 30.5 | 22.0 | 8.4 | -13.6 |
| 104 | 83.7 | 82.8 | 28.7 | 21.7 | 9.1 | -12.6 |
| 106 | 78.1 | 77.7 | 26.9 | 20.4 | 9.4 | -11.0 |
| 108 | 71.8 | 71.2 | 25.0 | 18.1 | 9.5 | -8.6 |
| 110 | 65.0 | 64.8 | 23.0 | 16.2 | 9.5 | -6.8 |
| 112 | 58.5 | 58.0 | 20.6 | 14.9 | 9.5 | -5.4 |
| 114 | 52.3 | 51.9 | 18.4 | 13.8 | 9.5 | -4.3 |
| 116 | 49.2 | 48.7 | 17.1 | 13.1 | 9.5 | -3.7 |
| 118 | 48.6 | 48.2 | 16.9 | 12.8 | 9.4 | -3.4 |
| 120 | 51.0 | 50.5 | 17.6 | 13.3 | 9.6 | -3.8 |
| 122 | 56.4 | 54.8 | 18.8 | 14.8 | 9.8 | -5.0 |
| 124 | 61.0 | 59.1 | 20.0 | 16.1 | 10.0 | -6.1 |
| 126 | 78.5 | 72.7 | 21.6 | 20.2 | 12.5 | -7.7 |
| 128 | 86.0 | 79.8 | 23.5 | 22.1 | 13.7 | -8.4 |
| 130 | 89.1 | 83.3 | 24.4 | 23.0 | 13.9 | -9.0 |
| 132 | 88.1 | 83.5 | 23.5 | 23.1 | 13.1 | -10.0 |
| 134 | 88.1 | 81.8 | 25.0 | 22.3 | 11.7 | -10.6 |

### 4.3 Landmarks
| landmark | height (cm) | circumference (cm) | note |
|---|---|---|---|
| Top of head | 171.0 | | |
| Crotch (legs join) | 92.5 | | inseam = this value |
| Hip, widest (tape) | 93.5 | 97.6 | slice 107.4; width 36.0, depth 22.1 |
| Waist, narrowest | 117.5 | 48.5 | width 16.8, depth 12.8 |
| Underbust (fixed 124) | 124.0 | 59.1 | slice 61.0 |
| Bust, fullest (tape) | 131.0 | 83.8 | slice 88.5; width 24.1, depth 23.2 |
| Bust apex (most forward point) | 129.3 | | x = ±5.6 (apex distance 11.1), z = 14.0 |

### 4.4 Neck and head, every 2 cm
| height | circumference | width | depth |
|---|---|---|---|
| 144 | 33.9 | 13.1 | 8.3 |
| 146 | 25.6 | 8.1 | 7.8 |
| 148 | 24.5 | 7.3 | 8.1 |
| 150 | 36.2 | 7.5 | 13.9 |
| 152 | 42.4 | 11.6 | 16.0 |
| 154 | 54.2 | 14.3 | 19.1 |
| 156 | 60.6 | 17.9 | 20.0 |
| 158 | 62.8 | 19.0 | 20.4 |
| 160 | 60.3 | 16.6 | 20.8 |
| 162 | 60.3 | 16.9 | 20.7 |
| 164 | 58.2 | 16.8 | 19.9 |
| 166 | 53.6 | 15.9 | 18.3 |
| 168 | 45.0 | 13.5 | 15.3 |
| 170 | 27.9 | 8.2 | 9.5 |

### 4.5 Left arm, every 2 cm out from the centre line (cross-section across the arm)
| x from centre | circumference | height range | depth range |
|---|---|---|---|
| 12 | 34.4 | 133.1 … 143.9 | -10.1 … 1.4 |
| 14 | 28.2 | 135.3 … 143.6 | -9.7 … 0.0 |
| 16 | 25.0 | 135.5 … 143.0 | -9.2 … -0.9 |
| 18 | 23.0 | 135.4 … 142.3 | -8.8 … -1.1 |
| 20 | 21.9 | 135.4 … 141.9 | -8.6 … -1.1 |
| 22 | 21.0 | 135.4 … 141.6 | -8.4 … -1.2 |
| 24 | 20.0 | 135.4 … 141.4 | -8.3 … -1.4 |
| 26 | 19.1 | 135.4 … 141.4 | -8.1 … -1.8 |
| 28 | 19.1 | 135.2 … 141.6 | -8.1 … -2.3 |
| 30 | 19.7 | 135.0 … 141.7 | -8.0 … -2.1 |
| 32 | 19.5 | 135.0 … 141.7 | -7.9 … -2.0 |
| 34 | 18.3 | 135.4 … 141.4 | -7.7 … -2.1 |
| 36 | 16.8 | 135.7 … 141.2 | -7.5 … -2.3 |
| 38 | 15.3 | 136.0 … 140.9 | -7.3 … -2.4 |
| 40 | 14.0 | 136.4 … 140.6 | -7.1 … -2.5 |
| 42 | 13.3 | 136.6 … 140.5 | -6.9 … -2.4 |
| 44 | 13.4 | 136.7 … 140.4 | -6.9 … -2.2 |
| 46 | 16.1 | 136.1 … 140.1 | -7.2 … -1.2 |
| 48 | 19.7 | 135.6 … 140.1 | -7.6 … 0.1 |
| 50 | 21.5 | 135.6 … 140.0 | -7.9 … 0.8 |
| 52 | 18.0 | 136.5 … 139.9 | -8.0 … -0.7 |
| 54 | 18.0 | 136.9 … 139.6 | -7.9 … -0.8 |
| 56 | 15.5 | 137.2 … 139.3 | -6.3 … -0.9 |

### 4.6 Left leg, every 4 cm (one leg) and both legs together (tape)
| height | one leg | width | depth | both legs (tape) |
|---|---|---|---|---|
| 2 | 37.7 | 10.0 | 11.8 | 80.1 |
| 6 | 29.2 | 8.1 | 10.5 | 74.8 |
| 10 | 36.4 | 7.1 | 14.6 | 80.1 |
| 14 | 26.3 | 7.0 | 10.0 | 70.6 |
| 18 | 19.5 | 5.6 | 6.8 | 64.6 |
| 22 | 19.4 | 5.9 | 6.5 | 65.2 |
| 26 | 22.2 | 6.8 | 7.4 | 68.5 |
| 30 | 26.0 | 7.9 | 8.7 | 72.5 |
| 34 | 31.1 | 9.2 | 10.7 | 77.3 |
| 38 | 36.5 | 11.0 | 12.5 | 82.3 |
| 42 | 39.3 | 11.9 | 13.4 | 84.7 |
| 46 | 38.7 | 11.5 | 13.4 | 83.7 |
| 50 | 35.3 | 10.1 | 12.5 | 78.6 |
| 54 | 32.2 | 9.5 | 11.5 | 71.7 |
| 58 | 33.6 | 10.4 | 11.6 | 69.7 |
| 62 | 35.3 | 10.8 | 12.0 | 69.9 |
| 66 | 38.2 | 11.3 | 13.2 | 72.1 |
| 70 | 42.4 | 12.1 | 15.0 | 77.4 |
| 74 | 47.9 | 13.3 | 17.1 | 84.2 |
| 78 | 52.5 | 15.1 | 18.6 | 89.3 |
| 82 | 56.3 | 16.9 | 19.4 | 93.2 |
| 86 | 58.4 | 18.2 | 19.5 | 95.7 |
| 90 | 58.7 | 18.3 | 19.4 | 96.5 |

Foot (left): length 22.5, width 10.0 (z -9.3 … 13.1).

### 4.7 Skeleton (rest pose, world position in cm and bone length to the parent)
| joint | x | y | z | length to parent |
|---|---|---|---|---|
| Hips | -0.0 | 105.5 | -2.0 |  |
| · Spine | -0.0 | 112.9 | -2.0 | 7.3 |
| · · Spine1 | -0.0 | 121.6 | -2.7 | 8.7 |
| · · · Spine2 | -0.0 | 131.6 | -3.3 | 10.0 |
| · · · · LeftShoulder | 4.0 | 141.6 | -4.7 | 10.9 |
| · · · · · LeftArm | 11.4 | 139.6 | -4.7 | 7.6 |
| · · · · · · LeftForeArm | 28.7 | 138.3 | -4.7 | 17.4 |
| · · · · · · · LeftHand | 44.8 | 138.3 | -4.7 | 16.0 |
| · · · · · · · · LeftHandIndex1 | 54.8 | 138.3 | -2.0 | 10.4 |
| · · · · · · · · · LeftHandIndex2 | 56.8 | 138.3 | -2.0 | 2.0 |
| · · · · · · · · · · LeftHandIndex3 | 58.8 | 138.3 | -2.0 | 2.0 |
| · · · · · · · · LeftHandMiddle1 | 54.1 | 138.3 | -4.0 | 9.4 |
| · · · · · · · · · LeftHandMiddle2 | 56.8 | 138.3 | -4.0 | 2.7 |
| · · · · · · · · · · LeftHandMiddle3 | 58.8 | 138.3 | -4.0 | 2.0 |
| · · · · · · · · LeftHandPinky1 | 52.8 | 137.6 | -6.7 | 8.3 |
| · · · · · · · · · LeftHandPinky2 | 54.8 | 137.6 | -6.7 | 2.0 |
| · · · · · · · · · · LeftHandPinky3 | 56.8 | 137.6 | -6.7 | 2.0 |
| · · · · · · · · LeftHandRing1 | 54.8 | 138.3 | -5.3 | 10.0 |
| · · · · · · · · · LeftHandRing2 | 56.8 | 138.3 | -5.3 | 2.0 |
| · · · · · · · · · · LeftHandRing3 | 58.8 | 138.3 | -5.3 | 2.0 |
| · · · · · · · · LeftHandThumb1 | 47.4 | 137.6 | -2.0 | 3.8 |
| · · · · · · · · · LeftHandThumb2 | 50.1 | 136.9 | -0.7 | 3.1 |
| · · · · · · · · · · LeftHandThumb3 | 52.8 | 136.3 | 0.7 | 3.1 |
| · · · · Neck | -0.0 | 142.9 | -4.7 | 11.4 |
| · · · · · Head | -0.0 | 150.3 | -3.3 | 7.5 |
| · · · · RightShoulder | -4.0 | 141.6 | -4.7 | 10.9 |
| · · · · · RightArm | -11.4 | 139.6 | -4.7 | 7.6 |
| · · · · · · RightForeArm | -28.7 | 138.3 | -4.7 | 17.4 |
| · · · · · · · RightHand | -44.8 | 138.3 | -4.7 | 16.0 |
| · · · · · · · · RightHandIndex1 | -54.8 | 138.3 | -2.0 | 10.4 |
| · · · · · · · · · RightHandIndex2 | -56.8 | 138.3 | -2.0 | 2.0 |
| · · · · · · · · · · RightHandIndex3 | -58.8 | 138.3 | -2.0 | 2.0 |
| · · · · · · · · RightHandMiddle1 | -54.1 | 138.3 | -4.0 | 9.4 |
| · · · · · · · · · RightHandMiddle2 | -56.8 | 138.3 | -4.0 | 2.7 |
| · · · · · · · · · · RightHandMiddle3 | -58.8 | 138.3 | -4.0 | 2.0 |
| · · · · · · · · RightHandPinky1 | -52.8 | 137.6 | -6.7 | 8.3 |
| · · · · · · · · · RightHandPinky2 | -54.8 | 137.6 | -6.7 | 2.0 |
| · · · · · · · · · · RightHandPinky3 | -56.8 | 137.6 | -6.7 | 2.0 |
| · · · · · · · · RightHandRing1 | -54.8 | 138.3 | -5.3 | 10.0 |
| · · · · · · · · · RightHandRing2 | -56.8 | 138.3 | -5.3 | 2.0 |
| · · · · · · · · · · RightHandRing3 | -58.8 | 138.3 | -5.3 | 2.0 |
| · · · · · · · · RightHandThumb1 | -47.4 | 137.6 | -2.0 | 3.8 |
| · · · · · · · · · RightHandThumb2 | -50.1 | 136.9 | -0.7 | 3.1 |
| · · · · · · · · · · RightHandThumb3 | -52.8 | 136.3 | 0.7 | 3.1 |
| · LeftUpLeg | 9.4 | 101.5 | -2.0 | 10.2 |
| · · LeftLeg | 9.4 | 56.8 | -2.7 | 44.8 |
| · · · LeftFoot | 11.4 | 14.0 | -3.3 | 42.8 |
| · · · · LeftToeBase | 9.4 | 1.3 | 6.7 | 16.3 |
| · RightUpLeg | -9.4 | 101.5 | -2.0 | 10.2 |
| · · RightLeg | -9.4 | 56.8 | -2.7 | 44.8 |
| · · · RightFoot | -11.4 | 14.0 | -3.3 | 42.8 |
| · · · · RightToeBase | -9.4 | 1.3 | 6.7 | 16.3 |

