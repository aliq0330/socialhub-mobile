export default {
  homeScreen: {
    allContentModulesTurnedOff: 'Tüm içerik modülleri kapalı. Ayarlar\'dan bazılarını açın.',
    nothingShow: 'Gösterilecek bir şey yok',
  },
  moduleGate: {
    moduleUnavailable: 'Modül kullanılamıyor',
    needsModules: '{{name}} için önce şu modüller gerekli: {{modules}}.',
    notInstalled: '{{name}} modülü bu sürümde yüklü değil.',
    turnedOff: '{{name}} modülü kapalı. Ayarlar\'dan açabilirsiniz.',
  },
  notFoundScreen: {
    goHome: 'Ana sayfaya dön',
    linkDoesLeadAnywhereSocialHub: 'Bu bağlantı Catpa içinde hiçbir yere çıkmıyor.',
    pageFound: 'Sayfa bulunamadı',
  },
  registry: {
    coreModuleCannotDisabled: '"{{name}}" bir çekirdek modüldür ve devre dışı bırakılamaz.',
    dependencyCycle: 'Bağımlılık döngüsü: {{cycle}}.',
    missingRequiredModuleS: 'Gerekli modül(ler) eksik: {{value}}.',
    moduleRegistered: '"{{id}}" modülü kayıtlı değil.',
    requiredCoreModuleS: 'Çekirdek modül(ler) tarafından gerekli: {{value}}.',
    requiredDisableThoseFirst: '{{value}} tarafından gerekli. Önce onları devre dışı bırakın.',
    requiresEnabledFirst: 'Önce {{value}} etkinleştirilmeli.',
    requiresWhichRegistered: '"{{id}}" için "{{dep}}" gerekiyor ancak kayıtlı değil.',
  },
  hero: {
    enter: 'İçeri gir',
    oneFriend: '{{name}} {{spot}}',
    twoFriends: '{{first}} ve {{second}} {{spot}}',
    manyFriends: '{{name}} ve {{count}} arkadaşın {{spot}}',
    inside: '{{count}} kişi içeride',
    empty: 'Şu an kimse yok, ilk siz girin',
    next: 'Sonraki mekân',
    inviteFriends: 'Arkadaş çağır',
    roomName: '{{name}} · {{venue}}',
    somewhere: 'içeride',
  },
  header: {
    notifications: 'Bildirimler',
    notificationsUnread: 'Bildirimler, {{count}} okunmamış',
  },
  games: {
    invite: '{{name}} seni {{game}} oyununa çağırıyor',
    sit: 'Otur',
    title: 'Birlikte oyna',
  },
  links: {
    all: 'Tümü',
    calendar: 'Takvim',
    write: 'Yeni yaz',
  },
  events: {
    line_one: '{{day}} {{time}} · {{count}} katılıyor',
    line_other: '{{day}} {{time}} · {{count}} katılıyor',
  },
} as const;
