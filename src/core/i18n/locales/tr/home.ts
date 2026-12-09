export default {
  greeting: {
    goodAfternoon: 'İyi günler',
    goodEvening: 'İyi akşamlar',
    goodMorning: 'Günaydın',
    stillUp: 'Hâlâ uyanık mısınız',
  },
  homeScreen: {
    allContentModulesTurnedOff: 'Tüm içerik modülleri kapalı. Ayarlar\'dan bazılarını açın.',
    browseEvents: 'Etkinliklere göz at',
    joinRoom: 'Bir odaya katıl',
    nothingShow: 'Gösterilecek bir şey yok',
    playGame: 'Bir oyun oyna',
    welcome: 'Hoş geldiniz',
    whatDoFeelLikeDoing: 'Bu akşam ne yapmak istersiniz?',
  },
  moduleGate: {
    moduleUnavailable: 'Modül kullanılamıyor',
    needsModules: '{{name}} için önce şu modüller gerekli: {{modules}}.',
    notInstalled: '{{name}} modülü bu sürümde yüklü değil.',
    turnedOff: '{{name}} modülü kapalı. Ayarlar\'dan açabilirsiniz.',
  },
  notFoundScreen: {
    goHome: 'Ana sayfaya dön',
    linkDoesLeadAnywhereSocialHub: 'Bu bağlantı SocialHub içinde hiçbir yere çıkmıyor.',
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
} as const;
