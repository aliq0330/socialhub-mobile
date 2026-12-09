# SocialHub_Avatar_Pack (Faz 0 mockup)
Blender (`bpy`) ile üretilen erkek/kadın proxy karakter paketi. **Dürüst durum: `Documentation/QUALITY_REPORT.md`.**
- `Characters/<Male|Female>/{Source,Model,Rig,Textures,BlendShapes,Animations}`: .blend, gövde GLB, iskelet JSON, göz dokusu, morph listesi, klip GLB.
- `Clothing/{Casual,Sport,Formal,Wedding,Special}`, `Hair/{Male,Female}`, `Accessories`: modüler parçalar (aynı iskelet, kemik adıyla bağlanır).
- `Exports/`: tam paket GLB. `BlenderScripts/`: üretim, QC ve doğrulama betikleri. `Documentation/QC/`: render ve test kanıtları.
- `SharedAnimations/`, `Materials/`, `LOD/`: henüz boş (ilgili fazlar başlamadı).
Görüntüleyici (Three.js): `../viewer`. Uygulama koduna (`src/`) bağlı **değildir**.
