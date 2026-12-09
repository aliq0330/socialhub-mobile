# SocialHub Avatar Pack: kalite raporu (Faz 0 mockup, 2026-12-09)

**Durum: MOCKUP / PROXY.** Bu paket gerçek bir üretim hattının ilk, çalışan dilimidir (Blender 5.3.1 `bpy` ile üretilir, GLB'ye aktarılır,
Three.js ile yüklenir). Referans paftadaki gibi heykel kalitesinde bir karakter **değildir**. Gövde, Skin-modifier + Catmull-Clark ile
prosedürel üretilmiş bir "manken"dir; yüz ve eller elle heykellenmemiştir.

Yeniden üretim: `python BlenderScripts/build_character.py male|female` (gerekli: `pip install bpy numpy pillow`), doğrulama:
`python BlenderScripts/validate_pack.py`, QC render: `python BlenderScripts/qc_render.py male|female [dressed|nude|head|hand|poses|joints|face]`.

## Faz durumu (gerçek)
| Faz | Durum | Ne var / ne yok |
| --- | --- | --- |
| 1 Base mesh | KISMİ (proxy) | Erkek 1.78 m, kadın 1.68 m (GLB sınırlarından ölçüldü). ~34K üçgen, %99 dörtgen, kapalı, mahrem detay yok. **Kusurlar:** el çok kaba (avuç içi yok, boğum yerlerinde yırtık yüzeyler, 5 parmak ayrı ama zayıf); yüz karikatürize, dudak/ağız yumuşak bulanık; ayak parmakları ayrı değil; heykel anatomisi yok. |
| 2 Topoloji ve UV | **BAŞLANMADI** | Gövdede **UV yok**. Yüz/eklem edge-loop akışı elle kurulmadı (prosedürel). |
| 3 İskelet ve skinning | KISMİ | 55 deform kemik (Root, Hips, Spine/1/2, Neck, Head, 2 göz, 2x Shoulder/Arm/ForeArm/Hand, 2x15 parmak (başparmak 3, diğerleri 3), 2x UpLeg/Leg/Foot/ToeBase) + 12 kontrol kemiği (IK el/ayak hedefi, pole, pelvis, göğüs, baş, göz hedefi). Hedef 80-100 kemiğin altında (omuz/önkol twist kemiği yok). Ağırlıklar algoritmik (mesafe + yumuşatma, max 4 etki) ve poz testlerinde makul; boyun/omuz/kasık bölgelerinde küçük yırtıklar var. **IK kısıtları tanımlı ama hareket ettirilerek doğrulanmadı**; IK/FK geçişi yalnızca özel özellik + driver. Kontrol kemikleri GLB'ye aktarılmaz. |
| 4 Yüz rig ve blendshape | KISMİ | 41 morph target (37'si ARKit adıyla, `cheekPuffLeft/Right` ARKit'te tek `cheekPuff`). **50+ hedefi ve ARKit 52 tamamlanmadı.** Eksik: eyeLook*, tongueOut, mouthClose, mouthRoll*, mouthPress dışı ince şekiller. Dişler/dil/ağız içi **yok** (çene açılınca ağız boşluğu görünmez). Göz kırpma: büyük ölçüde kapanıyor, köşelerde ince açıklık kalıyor. Göz bebeği/iris dokulu ayrı küre; göz yönü kemiği var, hareketi test edilmedi. |
| 5 Saç | KISMİ | Erkek: dalgalı (konsept), kısa. Kadın: topuz. Üçü de gövdeye oturtulmuş "kask" proxy; tek tek tel yok. İstenen uzun/kıvırcık/at kuyruğu/düz/dalgalı kadın saçı **yok**. |
| 6 Modüler kıyafet | KISMİ | Erkek: T-shirt, hoodie, deri ceket, blazer, kargo pantolon, jean, şort, spor ayakkabı, bot. Kadın: crop top, bluz, ceket, kargo pantolon, jean, pilili etek, gelinlik, spor ayakkabı, bot. Aksesuar: zincir, saat, kolye, küpe. **Eksik:** gömlek, sweatshirt, mont, klasik ayakkabı, kadın hoodie/günlük elbise/abiye/topuklu, gözlük, şapka, çanta, bileklik. Giysiler gövde yüzeyinden kesilen kabuklardır (dikiş/kıvrım/düğme/doku yok); yürüme karelerinde kasıkta küçük delik görülüyor. |
| 7 Animasyon | KISMİ | 9 FK klip: T_Pose, A_Pose, Idle, Walking, Running, Waving, Dancing, Celebrating, Sitting (prosedürel, mocap kalitesinde değil). Eksik: Standing Up, Greeting, Clapping, Laughing, Crying, Handshake, Phone, Talking, Pointing, Bowing. Root motion seçeneği ve ayak kayması ölçümü **yok**. |
| 8 Materyal/doku | **BAŞLANMADI** | Deri = vertex rengi, giysi = düz renk, yalnızca göz için albedo PNG. Normal/roughness/metallic/AO/2K/4K setleri **yok**. |
| 9 LOD ve optimizasyon | **BAŞLANMADI** | LOD0 gövde ~34K üçgen (hedef 45-65K altında), giysiler 0.8-6.6K (hedef 10-40K altında), saç 5.7-15.3K. LOD1-3, doku sıkıştırma, draw call birleştirme yok. |
| 10 Export ve entegrasyon | KISMİ | GLB: gövde (iskelet+skin+morph), animasyonlar (ayrı GLB), her giysi/saç/aksesuar ayrı GLB (25 parça), tam paket GLB. `.fbx` **yok**. `validate_pack.py`: 25 parçanın tamamı gövde iskeletiyle uyumlu. Three.js içe aktarma: masaüstü Chromium (yazılım GL) ile geçti. **Expo Go/expo-gl'de denenmedi; uygulamaya bağlanmadı.** Göz dokusu GLB'ye gömülü: RN `GLTFLoader` gömülü görüntüyü çözemez (bkz. PROJECT_PROGRESS #karar), telefonda ayrı doku gerekir. |

## 12 maddelik QC testi
| # | Test | Sonuç | Kanıt |
| --- | --- | --- | --- |
| 1 | T-Pose | Geçti (görsel) | `QC/<cinsiyet>/nude_tpose_*.png` |
| 2 | A-Pose | Geçti (görsel) | `pose_apose_*.png` |
| 3 | Eklem hareketi | Geçti (dirsek 90°, diz 90°, kalça 70°) | `joint_bend_*.png` |
| 4 | Parmak hareketi | Kısmen (kıvırma çalışıyor; eller kaba) | `joint_bend_*`, `hand_tpose_*` |
| 5 | Yüz ifadeleri | Kısmen (6 ifade görsel; ağız içi yok) | `face_*.png` |
| 6 | Göz kırpma | Kısmen (köşelerde açıklık) | `face_blink_front.png` |
| 7 | Kıyafet değiştirme | Geçti (görüntüleyicide) | `QC/threejs/*` |
| 8 | Oturma | Geçti (görsel) | `pose_sit_*.png` |
| 9 | Yürüme/koşma | Geçti (statik kareler; ayak kayması ölçülmedi) | `pose_walk_*`, `pose_run_*` |
| 10 | Blender -> GLB | Geçti | `validation.json` |
| 11 | Three.js içe aktarma | Geçti (masaüstü headless, yazılım GL) | `QC/threejs/*`, konsolda hata yok |
| 12 | Mobil performans | **YAPILMADI** | cihaz yok |
