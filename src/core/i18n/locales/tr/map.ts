// Texts of the world map (src/features/map)
export default {
  surface: {
    label: 'Dünya haritası. Sürükleyerek gez, iki parmakla yaklaş, bir yere dokun.',
    loading: 'Dünya hazırlanıyor',
    failed: 'Harita bu telefonda açılamadı, liste gösteriliyor. ({{reason}})',
  },
  bar: {
    list: 'Liste olarak göster',
    venues: 'Mekânlar',
    closer: 'Yaklaş',
    farther: 'Uzaklaş',
    whole: 'Tüm haritayı göster',
  },
  zones: {
    centre: 'Şehir merkezi',
    stadium: 'Stadyum bölgesi',
    parks: 'Parklar',
    coast: 'Sahil',
  },
  islands: {
    n1: 'Ana Ada',
    n2: 'Gün Doğumu Adası',
    n3: 'Gün Batımı Adası',
    n4: 'Martı Adası',
    n5: 'Yelken Adası',
    n6: 'Kuzey Yıldızı Adası',
    n7: 'Çam Adası',
    n8: 'Mercan Adası',
    n9: 'Fener Adası',
    more: '{{n}}. Ada',
  },
  areas: {
    cinar: 'Çınar Mahallesi',
    tepe: 'Tepe Evleri',
    sahil: 'Sahil Evleri',
    west: 'Batı Mahallesi',
    east: 'Doğu Mahallesi',
    shore: 'Kıyı Evleri',
  },
  area: {
    soon: 'Araziler yakında',
  },
  island: {
    soon: 'Yakında açılıyor',
  },
  venue: {
    go: 'Mekâna git',
    resume: 'Odana dön',
  },
} as const;
