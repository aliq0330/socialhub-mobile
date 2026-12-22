export default {
  availabilityBadge: {
    available: 'Müsait',
    busy: 'Yoğun',
    roomsFull: 'Odalar dolu',
  },
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} zaten sınırına ulaştı.',
    cannotAssignRoles: '{{label}} rol atayamaz.',
    cannotChangeOwnRole: 'Kendi rolünüzü değiştiremezsiniz.',
    cannotGrantRoleAboveOwn: 'Kendi rolünüzden üst bir rol veremezsiniz.',
    doesOutrank: '{{label}} rolü {{label2}} rolünden üst düzeyde değil.',
    hostRoleOnlyTransferred: 'Oda sahibi rolü yalnızca devredilebilir.',
    participantUnknownRole: 'Katılımcının bilinmeyen bir rolü var.',
    role: '{{name}} için "{{newRoleId}}" adlı bir rol yok.',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'Tüm odalar dolu veya kilitli',
  },
  config: {
    longerThanCharacters: '"{{key}}", {{maxLength}} karakterden uzun.',
    mustBetween: '"{{key}}", {{min}} ile {{max}} arasında olmalı.',
    mustNumber: '"{{key}}" bir sayı olmalı.',
    mustOne: '"{{key}}" şunlardan biri olmalı: {{value}}.',
    mustText: '"{{key}}" metin olmalı.',
    mustTrueFalse: '"{{key}}" doğru veya yanlış olmalı.',
  },
  createCustomVenue: {
    mainArea: 'Ana alan',
  },
  createRoomForm: {
    capacity: 'Kapasite',
    createRoom: 'Oda oluştur',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Katılan herkes.',
        label: 'Konuk',
      },
      host: {
        description: 'Odayı yönetir.',
        label: 'Oda sahibi',
      },
    },
  },
  describeEvent: {
    roomClosed: 'Oda kapandı',
  },
  evaluatePermission: {
    beenMuted: 'Susturuldunuz.',
    onlyDoDuringPhase: 'Bu aşamada bunu yalnızca {{roles}} yapabilir.',
    roleCannotDo: '{{role}} rolü bunu yapamaz.',
    yourRoleCannotDo: 'Rolünüz bunu yapamaz.',
  },
  eventFeed: {
    nothingHappenedYet: 'Henüz hiçbir şey olmadı.',
    roomActivity: 'Oda etkinliği',
    someone: 'Biri',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'Bu oda artık mevcut değil.',
    unknownVenue: 'Bilinmeyen mekan "{{venueTypeId}}".',
    venueUnavailable: 'Bu mekan kullanılamıyor.',
  },
  index: {
    chatModuleAvailable: 'Sohbet modülü kullanılamıyor.',
  },
  interactionPanel: {
    nothingDoWhereTryMoving: 'Bulunduğunuz yerde yapılacak bir şey yok. Başka bir alana geçmeyi deneyin.',
  },
  mediaRequirement: {
    none: 'yok',
    optional: 'isteğe bağlı',
    required: 'gerekli',
  },
  participantList: {
    ban: 'Yasakla',
    make: '{{label}} yap',
    mute: 'Sustur',
    tapSomeoneRankedBelowChange: 'Rolünü değiştirmek veya moderasyon uygulamak için sizden düşük rütbeli birine dokunun.',
    unmute: 'Susturmayı kaldır',
    you: '{{displayName}} (siz)',
  },
  phasePanel: {
    currentState: 'Mevcut durum',
    finalState: 'Bu son durumdur.',
    go: 'Şuraya geç: {{label}}',
  },
  registry: {
    installed: 'Yüklü değil',
    needsModule: '{{value}} modülü gerekli',
    turnedOff: 'Kapalı',
    venueAlreadyRegistered: '"{{id}}" mekanı zaten kayıtlı.',
    venueRegistered: '"{{id}}" mekanı kayıtlı değil.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: '{{name}} için kapasite {{min}} ile {{max}} arasında bir tam sayı olmalı.',
    roomTitleMust1Characters: 'Oda başlığı 1-{{MAX_TITLE_LENGTH}} karakter olmalı.',
    setting: '{{name}} için "{{key}}" adlı bir ayar yok.',
    unknownVisibility: 'Bilinmeyen görünürlük: "{{visibility}}".',
  },
  room: {
    alreadyItsLimit: '{{label}} zaten sınırına ulaştı.',
    alreadyRoom: 'Bu odadasınız zaten.',
    assignedSomeoneRoom: '{{label}} rolü odadaki biri tarafından atanmalı.',
    cannotGo: '"{{phaseValue}}" aşamasından "{{phaseId}}" aşamasına geçilemez.',
    cannotModerateYourself: 'Kendinize moderasyon uygulayamazsınız.',
    chooseSomeoneElseRoom: 'Odadaki başka birini seçin.',
    full: '{{label}} dolu.',
    hostRole: '{{name}} için "{{hostRole}}" adlı bir oda sahibi rolü yok.',
    needsLeast: '{{label}} için en az {{min}} {{label2}} gerekli.',
    onlyHostCloseRoom: 'Odayı yalnızca oda sahibi kapatabilir.',
    onlyHostTransferHostRole: 'Oda sahibi rolünü yalnızca oda sahibi devredebilir.',
    onlyModeratePeopleRankedBelow: 'Yalnızca sizden düşük rütbeli kişilere moderasyon uygulayabilirsiniz.',
    personBanned: 'Bu kişi yasaklı değil.',
    personRoom: 'Bu kişi bu odada değil.',
    phases: '{{name}} için aşama yok.',
    role: '{{name}} için "{{roleId}}" adlı bir rol yok.',
    roleCannotEnter: 'Rolünüz {{label}} alanına giremez.',
    roomAlreadyClosed: 'Bu oda zaten kapalı.',
    roomFull: 'Bu oda dolu.',
    roomLocked: 'Bu oda kilitli.',
    unknownPhase: 'Bilinmeyen aşama "{{phaseId}}".',
    zone: '{{name}} için "{{requested}}" adlı bir alan yok.',
  },
  roomHeader: {
    hosted: ' · oda sahibi {{displayName}}',
    simulatedRealUsers: 'Simüle · {{participantCount}} kişiden {{simulatedCount}} tanesi gerçek kullanıcı değil',
  },
  roomListItem: {
    here: 'Buradasınız',
    of: '{{title}}, {{participantCount}}/{{capacity}} kişi',
    simulated: ' (simüle)',
  },
  types: {
    beach: {
      description: 'Kum, bir kıyı şeridi ve bir plaj barı.',
      interactions: {
        cheer: 'Tezahürat yap',
        wave: 'El salla',
      },
      name: 'Plaj',
      roles: {
        organizer: {
          description: 'Plaj gününü düzenler.',
          label: 'Organizatör',
        },
        visitor: {
          description: 'Güneşin tadını çıkarır.',
          label: 'Ziyaretçi',
        },
      },
      tagline: 'Ayaklar kumda',
      zones: {
        'beach-bar': 'Plaj barı',
        sand: 'Kum',
        shore: 'Kıyı şeridi',
      },
      here: 'Plajda',
      spot: 'kumsalda',
    },
    cafe: {
      description: 'Sohbet için rahat bir yer: tezgâh, masalar ve bir teras.',
      interactions: {
        cheers: 'Şerefe',
        wave: 'El salla',
      },
      name: 'Kafe',
      roles: {
        owner: {
          description: 'Kafeye göz kulak olur.',
          label: 'Sahip',
        },
        regular: {
          description: 'Sohbet etmeye gelir.',
          label: 'Müdavim',
        },
      },
      settings: {
        ambience: 'Ortam',
        topic: 'Masa konusu',
      },
      tagline: 'Bir yer bulun, biraz oyalanın',
      zones: {
        counter: 'Tezgâh',
        tables: 'Masalar',
        terrace: 'Teras',
      },
      here: 'Kafede',
      spot: 'masada',
    },
    'cinema-hall': {
      description: 'Birlikte izleyin: koltuklar, bir perde, bir projeksiyon kabini ve grup sohbeti.',
      interactions: {
        clap: 'Alkışla',
        laugh: 'Gül',
        'pass-popcorn': 'Patlamış mısır uzat',
      },
      name: 'Sinema',
      phases: {
        ended: 'Jenerik',
        intermission: 'Ara',
        lobby: 'Fuaye',
        paused: 'Duraklatıldı',
        playing: 'Gösterimde',
        previews: 'Fragmanlar',
      },
      roles: {
        operator: {
          description: 'Gösterimi yönetir.',
          label: 'Operatör',
        },
        viewer: {
          description: 'Bir koltuğa oturup izler.',
          label: 'İzleyici',
        },
      },
      settings: {
        allowChatDuringMovie: 'Film sırasında sohbete izin ver',
        movieTitle: 'Film adı',
      },
      tagline: 'Birlikte film gecesi',
      zones: {
        booth: 'Projeksiyon kabini',
        'front-row': 'Ön sıra',
        seats: 'Koltuklar',
      },
      here: 'Sinemada',
      spot: 'salonda',
    },
    'concert-arena': {
      description: 'Sahne, DJ\'ler, VIP alanı ve dans pistiyle büyük bir canlı müzik mekanı.',
      interactions: {
        cheer: 'Tezahürat yap',
        dance: 'Dans et',
        'drop-beat': 'Ritmi patlat',
        wave: 'El salla',
      },
      name: 'Konser Arenası',
      phases: {
        'doors-open': 'Kapılar açık',
        ended: 'Gösteri sona erdi',
        intermission: 'Ara',
        live: 'Canlı',
      },
      roles: {
        audience: {
          description: 'Şovun keyfini çıkarır.',
          label: 'Seyirci',
        },
        dj: {
          description: 'Sahnede performans sergiler.',
          label: 'DJ',
        },
        organizer: {
          description: 'Şovu yönetir.',
          label: 'Organizatör',
        },
        vip: {
          description: 'VIP alanına erişimi vardır.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Tür',
        vipAreaOpen: 'VIP alanı açık',
      },
      tagline: 'Binlerce kişiyle birlikte baslarını hissedin',
      zones: {
        'dance-floor': 'Dans pisti',
        stage: 'Sahne',
        'vip-area': 'VIP alanı',
      },
      here: 'Konser Arenasında',
      spot: 'sahne önünde',
    },
    courtroom: {
      description: 'Hâkim, avukatlar, katılımcılar ve halk galerisiyle bir sanal duruşma salonu.',
      interactions: {
        gavel: 'Tokmak',
        objection: 'İtiraz ediyorum!',
        'raise-hand': 'Elini kaldır',
      },
      name: 'Mahkeme Salonu',
      phases: {
        adjourned: 'Ertelendi',
        'in-session': 'Oturumda',
        'pre-session': 'Oturumdan önce',
        recess: 'Ara',
        verdict: 'Karar',
      },
      roles: {
        audience: {
          description: 'Galeriden izler.',
          label: 'Dinleyici',
        },
        judge: {
          description: 'Oturuma başkanlık eder.',
          label: 'Hâkim',
        },
        lawyer: {
          description: 'Bir tarafı savunur.',
          label: 'Avukat',
        },
        participant: {
          description: 'Sanık, davacı veya tanık.',
          label: 'Katılımcı',
        },
      },
      settings: {
        caseTitle: 'Dava başlığı',
        publicGallery: 'Halk galerisini aç',
      },
      tagline: 'Mahkeme heyeti',
      zones: {
        bench: 'Hâkim kürsüsü',
        'counsel-tables': 'Avukat masaları',
        gallery: 'Halk galerisi',
        'participant-area': 'Katılımcı alanı',
      },
      here: 'Mahkeme Salonunda',
      spot: 'duruşma salonunda',
    },
    festival: {
      description: 'Ana sahne, yemek araçları ve dinlenme çimenliği.',
      interactions: {
        cheer: 'Tezahürat yap',
        wave: 'El salla',
      },
      name: 'Festival',
      roles: {
        attendee: {
          description: 'Kalabalığın içinde.',
          label: 'Katılımcı',
        },
        organizer: {
          description: 'Festivali yönetir.',
          label: 'Organizatör',
        },
      },
      tagline: 'Üç sahne, tek kalabalık',
      zones: {
        'chill-lawn': 'Dinlenme çimenliği',
        crowd: 'Kalabalık',
        'food-trucks': 'Yemek araçları',
        'main-stage': 'Ana sahne',
      },
      here: 'Festivalde',
      spot: 'festival alanında',
    },
    'game-arcade': {
      description: 'Oyun makineleri, bir ödül tezgâhı ve bir turnuva alanı.',
      interactions: {
        cheer: 'Tezahürat yap',
        wave: 'El salla',
      },
      name: 'Oyun Salonu',
      roles: {
        organizer: {
          description: 'Oyun gecesini yönetir.',
          label: 'Organizatör',
        },
        player: {
          description: 'Oynamaya gelir.',
          label: 'Oyuncu',
        },
      },
      tagline: 'Jetonu at, rakibini bul',
      zones: {
        cabinets: 'Oyun makineleri',
        lounge: 'Dinlenme köşesi',
        tournament: 'Turnuva alanı',
      },
      here: 'Oyun Salonunda',
      spot: 'oyun makinelerinde',
    },
    home: {
      description: 'Kendi yaşam alanınız: bir salon, bir mutfak ve bir balkon.',
      interactions: {
        cheer: 'Tezahürat yap',
        wave: 'El salla',
      },
      name: 'Ev',
      roles: {
        guest: {
          description: 'Eve davet edilir.',
          label: 'Konuk',
        },
        owner: {
          description: 'Burada yaşar.',
          label: 'Ev sahibi',
        },
      },
      tagline: 'İnsanları evinize davet edin',
      zones: {
        balcony: 'Balkon',
        kitchen: 'Mutfak',
        'living-room': 'Oturma odası',
      },
      here: 'Evde',
      spot: 'salonda',
    },
    'hotel-lobby': {
      description: 'Bir lobi, bir dinlenme salonu ve bir çatı terası.',
      interactions: {
        cheer: 'Tezahürat yap',
        wave: 'El salla',
      },
      name: 'Otel',
      roles: {
        concierge: {
          description: 'Otele göz kulak olur.',
          label: 'Konsiyerj',
        },
        guest: {
          description: 'Bir süre kalır.',
          label: 'Konuk',
        },
      },
      tagline: 'Arkadaşlarla check-in yapın',
      zones: {
        lobby: 'Lobi',
        lounge: 'Dinlenme salonu',
        rooftop: 'Çatı terası',
      },
      here: 'Otelde',
      spot: 'lobide',
    },
    nightclub: {
      description: 'Dans pisti, DJ kabini, bar ve VIP salonu; güvenlik görevlileri ortamı keyifli tutar.',
      interactions: {
        dance: 'Dans et',
        toast: 'Kadeh kaldır',
        wave: 'El salla',
      },
      name: 'Gece Kulübü',
      roles: {
        bouncer: {
          description: 'Mekânı güvende tutar.',
          label: 'Güvenlik',
        },
        dj: {
          description: 'Müzik çalar.',
          label: 'DJ',
        },
        guest: {
          description: 'Geceye çıkmıştır.',
          label: 'Konuk',
        },
        owner: {
          description: 'Kulübü yönetir.',
          label: 'Sahip',
        },
        vip: {
          description: 'Salona erişimi vardır.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Kıyafet kuralı',
        musicStyle: 'Müzik tarzı',
      },
      tagline: 'Gece daha çok genç',
      zones: {
        bar: 'Bar',
        'dance-floor': 'Dans pisti',
        'dj-booth': 'DJ kabini',
        'vip-lounge': 'VIP salonu',
      },
      here: 'Gece Kulübünde',
      spot: 'dans pistinde',
    },
    park: {
      description: 'Açık havada buluşma noktası: bir çimenlik, bir gölet ve bir köşk.',
      interactions: {
        cheer: 'Tezahürat yap',
        'high-five': 'Çak',
        wave: 'El salla',
      },
      name: 'Park',
      roles: {
        organizer: {
          description: 'Buluşmayı düzenler.',
          label: 'Organizatör',
        },
        visitor: {
          description: 'Yürüyüşe çıkmıştır.',
          label: 'Ziyaretçi',
        },
      },
      settings: {
        weather: 'Hava durumu',
      },
      tagline: 'Temiz hava, güzel arkadaşlık',
      zones: {
        lawn: 'Çimenlik',
        pavilion: 'Köşk',
        pond: 'Gölet',
      },
      here: 'Parkta',
      spot: 'çimlerde',
    },
    restaurant: {
      description: 'Birlikte yemek yiyin: bir yemek salonu, bir bar ve özel bir oda.',
      interactions: {
        'raise-glass': 'Kadeh kaldır',
        wave: 'El salla',
      },
      name: 'Restoran',
      roles: {
        guest: {
          description: 'Yemek yemeye ve sohbet etmeye gelir.',
          label: 'Konuk',
        },
        host: {
          description: 'Konukları yerleştirir ve ilgilenir.',
          label: 'Salon şefi',
        },
        waiter: {
          description: 'Masalara servis yapar.',
          label: 'Garson',
        },
      },
      settings: {
        cuisine: 'Mutfak',
      },
      tagline: 'Herkese bir masa',
      zones: {
        bar: 'Bar',
        'dining-hall': 'Yemek salonu',
        'private-room': 'Özel oda',
      },
      here: 'Restoranda',
      spot: 'masada',
    },
    'shopping-mall': {
      description: 'Mağazaları, yemek katı ve bankları olan aydınlık bir atriyum.',
      interactions: {
        cheer: 'Tezahürat yap',
        wave: 'El salla',
      },
      name: 'Alışveriş Merkezi',
      roles: {
        host: {
          description: 'Buluşmayı yönetir.',
          label: 'Oda sahibi',
        },
        shopper: {
          description: 'Sadece bakıyor.',
          label: 'Alışverişçi',
        },
      },
      tagline: 'Dolaşın, vitrinlere bakın, buluşun',
      zones: {
        atrium: 'Atriyum',
        benches: 'Banklar',
        'food-court': 'Yemek katı',
      },
      here: 'Alışveriş Merkezinde',
      spot: 'vitrinlerde',
    },
    stadium: {
      description: 'Tribünler, bir VIP locası ve bir spikerle maç günü atmosferi.',
      interactions: {
        chant: 'Tezahürat şarkısı söyle',
        cheer: 'Tezahürat yap',
        wave: 'El salla',
      },
      name: 'Stadyum',
      phases: {
        'first-half': 'İlk yarı',
        'full-time': 'Maç sonu',
        'half-time': 'Devre arası',
        'pre-match': 'Maç öncesi',
        'second-half': 'İkinci yarı',
      },
      roles: {
        announcer: {
          description: 'Maçı anlatır ve maç odasını yönetir.',
          label: 'Spiker',
        },
        fan: {
          description: 'Takımı destekler.',
          label: 'Taraftar',
        },
        steward: {
          description: 'Tribünlerde düzeni sağlar.',
          label: 'Tribün görevlisi',
        },
        vip: {
          description: 'Loca koltukları.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Deplasman takımı',
        homeTeam: 'Ev sahibi takım',
      },
      tagline: 'Kalabalıkla birlikte haykırın',
      zones: {
        'pitch-side': 'Saha kenarı',
        stands: 'Tribünler',
        'vip-box': 'VIP locası',
      },
      here: 'Stadyumda',
      spot: 'tribünde',
    },
    'wedding-registry-office': {
      description: 'Bir evlendirme memuru, bir çift, şahitler ve misafirlerle tören alanı.',
      interactions: {
        applaud: 'Alkışla',
        'exchange-rings': 'Yüzük değiştir',
        pronounce: 'İlan et',
        'throw-confetti': 'Konfeti at',
        wave: 'El salla',
      },
      name: 'Nikâh Salonu',
      phases: {
        celebration: 'Kutlama',
        ceremony: 'Tören',
        ended: 'Sona erdi',
        signing: 'Defter imzalanıyor',
        vows: 'Yeminler',
        waiting: 'Misafirler bekleniyor',
      },
      roles: {
        guest: {
          description: 'İzler ve kutlar.',
          label: 'Misafir',
        },
        partner: {
          description: 'Evlenen iki kişiden biri.',
          label: 'Eş',
        },
        registrar: {
          description: 'Törene başkanlık eder ve odayı yönetir.',
          label: 'Evlendirme memuru',
        },
        witness: {
          description: 'Nikâh defterini imzalar.',
          label: 'Şahit',
        },
      },
      settings: {
        ceremonyStyle: 'Tören tarzı',
        coupleNames: 'Çiftin isimleri',
      },
      tagline: 'Herkesin önünde “Evet” deyin',
      zones: {
        'ceremony-table': 'Tören masası',
        'guest-seating': 'Misafir oturma alanı',
      },
      here: 'Nikâh Salonunda',
      spot: 'nikâh salonunda',
    },
  },
  utils: {
    banned: '{{actor}}, {{target}} kişisini yasakladı',
    ceremony: 'Tören',
    civic: 'Kamusal',
    custom: 'Özel',
    dining: 'Yeme içme',
    entertainment: 'Eğlence',
    joined: '{{actor}} katıldı',
    left: '{{actor}} ayrıldı',
    lockedRoom: '{{actor}} odayı kilitledi',
    moved: '{{actor}} yer değiştirdi',
    muted: '{{actor}}, {{target}} kişisini susturdu',
    newHost: '{{target}} yeni oda sahibi',
    now: '{{target}} artık {{value}}',
    openedRoom: '{{actor}} odayı açtı',
    outdoor: 'Açık hava',
    removed: '{{actor}}, {{target}} kişisini odadan çıkardı',
    social: 'Sosyal',
    sports: 'Spor',
    unbanned: '{{actor}}, {{target}} kişisinin yasağını kaldırdı',
    unlockedRoom: '{{actor}} oda kilidini açtı',
    unmuted: '{{actor}}, {{target}} kişisinin susturmasını kaldırdı',
  },
  validateInteraction: {
    cannotTargetYourself: 'Kendinizi hedefleyemezsiniz.',
    cooldown: '{{label}} bekleme süresinde.',
    interaction: '{{name}} için "{{interactionId}}" adlı bir etkileşim yok.',
    needsTarget: '{{label}} için bir hedef gerekli.',
    onlyAvailable: '{{label}} yalnızca şu alanlarda kullanılabilir: {{zones}}.',
  },
  venueAbout: {
    areas: 'Alanlar',
    assigned: 'Atanır',
    max: 'En fazla {{maxCount}}',
    open: 'Açık',
    roles: 'Roller',
    sessionStates: 'Oturum durumları',
    stepsHostMovesRoomThrough: 'Oda sahibinin odayı ilerlettiği adımlar',
    whoRoom: 'Odada kimler bulunabilir',
  },
  venueCard: {
    inRooms: '{{formatted}} kişi odalarda',
    roomsOpen: '{{openRooms}} odanın {{joinableRooms}} tanesi açık',
    simulated: 'Simüle',
  },
  venueDetailScreen: {
    firstOpenOneBelow: 'Aşağıdan bir tane açan ilk kişi olun.',
    openNow: '{{joinableRooms}} tanesi şu an açık',
    people: '{{min}}-{{max}} kişi',
    placeInstalledBuild: 'Bu mekan bu sürümde yüklü değil.',
    quickJoin: 'Hızlı katıl',
    rooms: 'Odalar',
    roomsTheirParticipantsSimulatedBuild: 'Bu sürümde odalar ve katılımcıları simüle edilir. Ses, görüntü ve 3D sahneler henüz hazır değil.',
    settingsSpecificVenue: 'Ayarlar bu mekana özeldir',
    textChat: 'Yazılı sohbet',
    venueFound: 'Mekan bulunamadı',
    voice: 'Ses',
    walkAroundLiveBeta: 'Canlı dolaş (beta)',
  },
  venueRoomScreen: {
    audioVideo3D: 'Ses, görüntü ve 3D',
    browsePlaces: 'Mekanlara göz at',
    closeRoom: 'Odayı kapat',
    hereCount: '{{count}} kişi burada',
    joinAppearAvatarTakePart: 'Avatarınızla görünmek ve katılmak için odaya katılın.',
    linkedChannel: 'Sohbet modülündeki bir kanala bağlı ({{channel}}). Mesaj gönderme ve okuma henüz hazır değil.',
    liveAudioVideo3DScene: 'Canlı ses/görüntü ve 3D sahne planlanıyor; bu sürümün parçası değil.',
    lockRoom: 'Odayı kilitle',
    mayEndedWereRemoved: 'Sona ermiş olabilir veya odadan çıkarılmış olabilirsiniz.',
    mediaSupport: 'Ses: {{voice}}. Video: {{video}}.',
    move: 'Şuraya git',
    room: 'Bu odada değilsiniz',
    room2: 'Odada',
    roomClosed: 'Bu oda kapalı',
    somethingWentWrong: 'Bir şeyler ters gitti.',
    textChatUnavailableBecauseChat: 'Sohbet modülü kapalı olduğu için yazılı sohbet kullanılamıyor.',
    unlockRoom: 'Oda kilidini aç',
    youAre: 'Rolünüz: {{label}}',
  },
  virtualPlacesScreen: {
    enterAvatar: 'Avatarınızla girin',
    featuredPlaces: 'Öne çıkan mekanlar',
    morePlaces: 'Daha fazla mekan',
    simulatedRoomsParticipantCountsMultipl: 'Simüle edilmiş odalar ve katılımcı sayıları. Gerçek insanlarla çok oyunculu deneyim, henüz bağlı olmayan gerçek zamanlı sunucuyu gerektirir.',
    venueTypesInstalled: 'Yüklü mekan türü yok.',
    virtualPlaces: 'Sanal mekan yok',
  },
  virtualPlacesSection: {
  },
  zoneTile: {
    people: '{{label}}: {{count}} kişi',
  },
  category: {
    ceremony: 'Tören',
    civic: 'Kamusal',
    entertainment: 'Eğlence',
    dining: 'Yeme-içme',
    social: 'Sosyal',
    outdoor: 'Açık hava',
    sports: 'Spor',
    custom: 'Özel',
  },
} as const;
