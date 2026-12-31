export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} sudah mencapai batas.',
    cannotAssignRoles: '{{label}} tidak bisa memberi peran.',
    cannotChangeOwnRole: 'Kamu tidak bisa mengubah peranmu sendiri.',
    cannotGrantRoleAboveOwn: 'Kamu tidak bisa memberi peran di atas peranmu.',
    doesOutrank: '{{label}} tidak lebih tinggi dari {{label2}}.',
    hostRoleOnlyTransferred: 'Peran tuan rumah hanya bisa dialihkan.',
    participantUnknownRole: 'Peserta memiliki peran yang tidak dikenal.',
    role: '{{name}} tidak punya peran "{{newRoleId}}".',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'Semua ruangan penuh atau terkunci',
  },
  config: {
    longerThanCharacters: '"{{key}}" lebih dari {{maxLength}} karakter.',
    mustBetween: '"{{key}}" harus antara {{min}} dan {{max}}.',
    mustNumber: '"{{key}}" harus berupa angka.',
    mustOne: '"{{key}}" harus salah satu dari: {{value}}.',
    mustText: '"{{key}}" harus berupa teks.',
    mustTrueFalse: '"{{key}}" harus benar atau salah.',
  },
  createCustomVenue: {
    mainArea: 'Area utama',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Siapa pun yang bergabung.',
        label: 'Tamu',
      },
      host: {
        description: 'Mengelola ruangan.',
        label: 'Tuan rumah',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'Kamu dibisukan.',
    onlyDoDuringPhase: 'Hanya {{roles}} yang bisa melakukannya di tahap ini.',
    roleCannotDo: '{{role}} tidak bisa melakukannya.',
    yourRoleCannotDo: 'Peranmu tidak bisa melakukannya.',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'Ruangan itu sudah tidak ada.',
    unknownVenue: 'Tempat tidak dikenal "{{venueTypeId}}".',
    venueUnavailable: 'Tempat ini tidak tersedia.',
  },
  registry: {
    installed: 'Tidak terpasang',
    needsModule: 'Memerlukan modul {{value}}',
    turnedOff: 'Dimatikan',
    venueAlreadyRegistered: 'Tempat "{{id}}" sudah terdaftar.',
    venueRegistered: 'Tempat "{{id}}" tidak terdaftar.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'Kapasitas {{name}} harus bilangan bulat dari {{min}} sampai {{max}}.',
    roomTitleMust1Characters: 'Judul ruangan harus 1-{{MAX_TITLE_LENGTH}} karakter.',
    setting: '{{name}} tidak punya pengaturan "{{key}}".',
    unknownVisibility: 'Visibilitas tidak dikenal "{{visibility}}".',
  },
  room: {
    alreadyItsLimit: '{{label}} sudah mencapai batas.',
    alreadyRoom: 'Kamu sudah ada di ruangan ini.',
    assignedSomeoneRoom: '{{label}} harus diberikan oleh seseorang di ruangan.',
    cannotGo: 'Tidak bisa pindah dari "{{phaseValue}}" ke "{{phaseId}}".',
    cannotModerateYourself: 'Kamu tidak bisa memoderasi dirimu sendiri.',
    chooseSomeoneElseRoom: 'Pilih orang lain di ruangan.',
    full: '{{label}} penuh.',
    hostRole: '{{name}} tidak punya peran tuan rumah "{{hostRole}}".',
    needsLeast: '{{label}} memerlukan minimal {{min}} {{label2}}.',
    onlyHostCloseRoom: 'Hanya tuan rumah yang bisa menutup ruangan.',
    onlyHostTransferHostRole: 'Hanya tuan rumah yang bisa mengalihkan perannya.',
    onlyModeratePeopleRankedBelow: 'Kamu hanya bisa memoderasi orang di bawah peringkatmu.',
    personBanned: 'Orang itu tidak dilarang.',
    personRoom: 'Orang itu tidak ada di ruangan ini.',
    phases: '{{name}} tidak punya tahap.',
    role: '{{name}} tidak punya peran "{{roleId}}".',
    roleCannotEnter: 'Peranmu tidak bisa masuk {{label}}.',
    roomAlreadyClosed: 'Ruangan ini sudah ditutup.',
    roomFull: 'Ruangan ini penuh.',
    roomLocked: 'Ruangan ini terkunci.',
    unknownPhase: 'Tahap tidak dikenal "{{phaseId}}".',
    zone: '{{name}} tidak punya zona "{{requested}}".',
  },
  types: {
    beach: {
      description: 'Pasir, tepi pantai, dan bar pantai.',
      interactions: {
        cheer: 'Bersorak',
        wave: 'Melambai',
      },
      name: 'Pantai',
      roles: {
        organizer: {
          description: 'Memandu hari di pantai.',
          label: 'Penyelenggara',
        },
        visitor: {
          description: 'Berjemur.',
          label: 'Pengunjung',
        },
      },
      tagline: 'Kaki di pasir',
      zones: {
        'beach-bar': 'Bar pantai',
        sand: 'Pasir',
        shore: 'Tepi pantai',
      },
      here: 'di pantai',
      spot: 'di atas pasir',
    },
    cafe: {
      description: 'Tempat nyaman untuk mengobrol: konter, meja, dan teras.',
      interactions: {
        cheers: 'Bersulang',
        wave: 'Melambai',
      },
      name: 'Kafe',
      roles: {
        owner: {
          description: 'Mengurus kafe.',
          label: 'Pemilik',
        },
        regular: {
          description: 'Datang untuk mengobrol.',
          label: 'Pelanggan tetap',
        },
      },
      settings: {
        ambience: 'Suasana',
        topic: 'Topik meja',
      },
      tagline: 'Duduk dan bersantailah',
      zones: {
        counter: 'Konter',
        tables: 'Meja',
        terrace: 'Teras',
      },
      here: 'di kafe',
      spot: 'di sebuah meja',
    },
    'cinema-hall': {
      description: 'Nonton bersama: kursi, layar, ruang proyeksi, dan obrolan grup.',
      interactions: {
        clap: 'Tepuk',
        laugh: 'Tertawa',
        'pass-popcorn': 'Oper popcorn',
      },
      name: 'Bioskop',
      phases: {
        ended: 'Kredit',
        intermission: 'Jeda',
        lobby: 'Lobi',
        paused: 'Dijeda',
        playing: 'Sedang diputar',
        previews: 'Cuplikan',
      },
      roles: {
        operator: {
          description: 'Mengendalikan pemutaran.',
          label: 'Operator proyektor',
        },
        viewer: {
          description: 'Duduk dan menonton.',
          label: 'Penonton',
        },
      },
      settings: {
        allowChatDuringMovie: 'Izinkan obrolan selama film',
        movieTitle: 'Judul film',
      },
      tagline: 'Malam film, bersama',
      zones: {
        booth: 'Ruang proyeksi',
        'front-row': 'Baris depan',
        seats: 'Kursi',
      },
      here: 'di bioskop',
      spot: 'di ruang pemutaran',
    },
    'concert-arena': {
      description: 'Arena musik langsung yang besar dengan panggung, DJ, area VIP, dan lantai dansa.',
      interactions: {
        cheer: 'Bersorak',
        dance: 'Menari',
        'drop-beat': 'Hentakkan musik',
        wave: 'Melambai',
      },
      name: 'Arena Konser',
      phases: {
        'doors-open': 'Pintu dibuka',
        ended: 'Pertunjukan selesai',
        intermission: 'Jeda',
        live: 'Langsung',
      },
      roles: {
        audience: {
          description: 'Menikmati pertunjukan.',
          label: 'Penonton',
        },
        dj: {
          description: 'Tampil di panggung.',
          label: 'DJ',
        },
        organizer: {
          description: 'Mengatur pertunjukan.',
          label: 'Penyelenggara',
        },
        vip: {
          description: 'Akses ke area VIP.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Genre',
        vipAreaOpen: 'Area VIP dibuka',
      },
      tagline: 'Rasakan dentuman bersama ribuan orang',
      zones: {
        'dance-floor': 'Lantai dansa',
        stage: 'Panggung',
        'vip-area': 'Area VIP',
      },
      here: 'di arena konser',
      spot: 'di dekat panggung',
    },
    courtroom: {
      description: 'Ruang sidang simulasi dengan hakim, pengacara, peserta, dan galeri publik.',
      interactions: {
        gavel: 'Palu',
        objection: 'Keberatan!',
        'raise-hand': 'Angkat tangan',
      },
      name: 'Ruang Sidang',
      phases: {
        adjourned: 'Ditunda',
        'in-session': 'Sidang berlangsung',
        'pre-session': 'Sebelum sidang',
        recess: 'Reses',
        verdict: 'Putusan',
      },
      roles: {
        audience: {
          description: 'Menonton dari galeri.',
          label: 'Hadirin',
        },
        judge: {
          description: 'Memimpin sidang.',
          label: 'Hakim',
        },
        lawyer: {
          description: 'Membela satu pihak.',
          label: 'Pengacara',
        },
        participant: {
          description: 'Terdakwa, penggugat, atau saksi.',
          label: 'Peserta',
        },
      },
      settings: {
        caseTitle: 'Judul kasus',
        publicGallery: 'Buka galeri publik',
      },
      tagline: 'Tertib di ruang sidang',
      zones: {
        bench: 'Meja hakim',
        'counsel-tables': 'Meja pengacara',
        gallery: 'Galeri publik',
        'participant-area': 'Area peserta',
      },
      here: 'di ruang sidang',
      spot: 'di ruang sidang',
    },
    festival: {
      description: 'Panggung utama, food truck, dan rumput untuk bersantai.',
      interactions: {
        cheer: 'Bersorak',
        wave: 'Melambai',
      },
      name: 'Area Festival',
      roles: {
        attendee: {
          description: 'Di tengah kerumunan.',
          label: 'Pengunjung',
        },
        organizer: {
          description: 'Mengatur festival.',
          label: 'Penyelenggara',
        },
      },
      tagline: 'Tiga panggung, satu kerumunan',
      zones: {
        'chill-lawn': 'Rumput santai',
        crowd: 'Kerumunan',
        'food-trucks': 'Food truck',
        'main-stage': 'Panggung utama',
      },
      here: 'di festival',
      spot: 'di area festival',
    },
    'game-arcade': {
      description: 'Mesin game, konter hadiah, dan arena turnamen.',
      interactions: {
        cheer: 'Bersorak',
        wave: 'Melambai',
      },
      name: 'Arkade',
      roles: {
        organizer: {
          description: 'Mengatur malam arkade.',
          label: 'Penyelenggara',
        },
        player: {
          description: 'Datang untuk bermain.',
          label: 'Pemain',
        },
      },
      tagline: 'Masukkan koin, cari lawan',
      zones: {
        cabinets: 'Mesin game',
        lounge: 'Ruang santai',
        tournament: 'Arena turnamen',
      },
      here: 'di arkade',
      spot: 'di mesin arkade',
    },
    home: {
      description: 'Ruang tinggalmu sendiri: ruang santai, dapur, dan balkon.',
      interactions: {
        cheer: 'Bersorak',
        wave: 'Melambai',
      },
      name: 'Rumah',
      roles: {
        guest: {
          description: 'Tamu undangan.',
          label: 'Tamu',
        },
        owner: {
          description: 'Tinggal di sini.',
          label: 'Pemilik',
        },
      },
      tagline: 'Undang orang ke rumah',
      zones: {
        balcony: 'Balkon',
        kitchen: 'Dapur',
        'living-room': 'Ruang tamu',
      },
      here: 'di rumah',
      spot: 'di ruang tamu',
    },
    'hotel-lobby': {
      description: 'Lobi, ruang santai, dan teras atap.',
      interactions: {
        cheer: 'Bersorak',
        wave: 'Melambai',
      },
      name: 'Hotel',
      roles: {
        concierge: {
          description: 'Mengurus hotel.',
          label: 'Concierge',
        },
        guest: {
          description: 'Menginap sebentar.',
          label: 'Tamu',
        },
      },
      tagline: 'Menginap bersama teman',
      zones: {
        lobby: 'Lobi',
        lounge: 'Ruang santai',
        rooftop: 'Atap',
      },
      here: 'di hotel',
      spot: 'di lobi',
    },
    nightclub: {
      description: 'Lantai dansa, bilik DJ, bar, dan lounge VIP, dengan penjaga yang menjaga suasana.',
      interactions: {
        dance: 'Menari',
        toast: 'Bersulang',
        wave: 'Melambai',
      },
      name: 'Klub Malam',
      roles: {
        bouncer: {
          description: 'Menjaga keamanan tempat.',
          label: 'Penjaga',
        },
        dj: {
          description: 'Memutar musik.',
          label: 'DJ',
        },
        guest: {
          description: 'Menikmati malam.',
          label: 'Tamu',
        },
        owner: {
          description: 'Mengelola klub.',
          label: 'Pemilik',
        },
        vip: {
          description: 'Akses lounge.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Aturan busana',
        musicStyle: 'Gaya musik',
      },
      tagline: 'Malam masih panjang',
      zones: {
        bar: 'Bar',
        'dance-floor': 'Lantai dansa',
        'dj-booth': 'Bilik DJ',
        'vip-lounge': 'Lounge VIP',
      },
      here: 'di klub malam',
      spot: 'di lantai dansa',
    },
    park: {
      description: 'Tempat nongkrong terbuka: rumput, kolam, dan paviliun.',
      interactions: {
        cheer: 'Bersorak',
        'high-five': 'Tos',
        wave: 'Melambai',
      },
      name: 'Taman',
      roles: {
        organizer: {
          description: 'Memandu pertemuan.',
          label: 'Penyelenggara',
        },
        visitor: {
          description: 'Jalan-jalan santai.',
          label: 'Pengunjung',
        },
      },
      settings: {
        weather: 'Cuaca',
      },
      tagline: 'Udara segar, teman asyik',
      zones: {
        lawn: 'Rumput',
        pavilion: 'Paviliun',
        pond: 'Kolam',
      },
      here: 'di taman',
      spot: 'di atas rumput',
    },
    restaurant: {
      description: 'Makan bersama: ruang makan, bar, dan ruang privat.',
      interactions: {
        'raise-glass': 'Angkat gelas',
        wave: 'Melambai',
      },
      name: 'Restoran',
      roles: {
        guest: {
          description: 'Datang untuk makan dan mengobrol.',
          label: 'Tamu',
        },
        host: {
          description: 'Mengantar dan melayani tamu.',
          label: 'Kepala pelayan',
        },
        waiter: {
          description: 'Melayani meja.',
          label: 'Pelayan',
        },
      },
      settings: {
        cuisine: 'Masakan',
      },
      tagline: 'Meja untuk semua',
      zones: {
        bar: 'Bar',
        'dining-hall': 'Ruang makan',
        'private-room': 'Ruang privat',
      },
      here: 'di restoran',
      spot: 'di sebuah meja',
    },
    'shopping-mall': {
      description: 'Atrium terang dengan toko, pujasera, dan bangku.',
      interactions: {
        cheer: 'Bersorak',
        wave: 'Melambai',
      },
      name: 'Mal',
      roles: {
        host: {
          description: 'Mengatur pertemuan.',
          label: 'Tuan rumah',
        },
        shopper: {
          description: 'Cuma melihat-lihat.',
          label: 'Pembelanja',
        },
      },
      tagline: 'Jalan, lihat etalase, bertemu teman',
      zones: {
        atrium: 'Atrium',
        benches: 'Bangku',
        'food-court': 'Pujasera',
      },
      here: 'di mal',
      spot: 'di depan etalase',
    },
    stadium: {
      description: 'Suasana hari pertandingan dengan tribun, boks VIP, dan komentator.',
      interactions: {
        chant: 'Yel-yel',
        cheer: 'Bersorak',
        wave: 'Melambai',
      },
      name: 'Stadion',
      phases: {
        'first-half': 'Babak pertama',
        'full-time': 'Akhir laga',
        'half-time': 'Turun minum',
        'pre-match': 'Pralaga',
        'second-half': 'Babak kedua',
      },
      roles: {
        announcer: {
          description: 'Mengomentari dan mengelola ruangan laga.',
          label: 'Komentator',
        },
        fan: {
          description: 'Mendukung tim.',
          label: 'Suporter',
        },
        steward: {
          description: 'Menjaga ketertiban tribun.',
          label: 'Petugas tribun',
        },
        vip: {
          description: 'Kursi boks.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Tim tamu',
        homeTeam: 'Tim tuan rumah',
      },
      tagline: 'Bersorak bersama penonton',
      zones: {
        'pitch-side': 'Pinggir lapangan',
        stands: 'Tribun',
        'vip-box': 'Boks VIP',
      },
      here: 'di stadion',
      spot: 'di tribun',
    },
    'wedding-registry-office': {
      description: 'Ruang upacara dengan penghulu, pasangan, saksi, dan tamu.',
      interactions: {
        applaud: 'Tepuk tangan',
        'exchange-rings': 'Tukar cincin',
        pronounce: 'Nyatakan sah',
        'throw-confetti': 'Konfeti',
        wave: 'Melambai',
      },
      name: 'Kantor Pernikahan',
      phases: {
        celebration: 'Perayaan',
        ceremony: 'Upacara',
        ended: 'Berakhir',
        signing: 'Penandatanganan buku nikah',
        vows: 'Janji nikah',
        waiting: 'Menunggu tamu',
      },
      roles: {
        guest: {
          description: 'Menonton dan merayakan.',
          label: 'Tamu',
        },
        partner: {
          description: 'Salah satu dari dua orang yang menikah.',
          label: 'Pasangan',
        },
        registrar: {
          description: 'Memimpin upacara dan mengelola ruangan.',
          label: 'Petugas pernikahan',
        },
        witness: {
          description: 'Menandatangani buku nikah.',
          label: 'Saksi',
        },
      },
      settings: {
        ceremonyStyle: 'Gaya upacara',
        coupleNames: 'Nama pasangan',
      },
      tagline: 'Ucapkan "Aku bersedia" di depan semua orang',
      zones: {
        'ceremony-table': 'Meja upacara',
        'guest-seating': 'Kursi tamu',
      },
      here: 'di kantor pernikahan',
      spot: 'di aula pernikahan',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'Kamu tidak bisa memilih dirimu sendiri.',
    cooldown: '{{label}} masih dalam jeda.',
    interaction: '{{name}} tidak punya interaksi "{{interactionId}}".',
    needsTarget: '{{label}} memerlukan sasaran.',
    onlyAvailable: '{{label}} hanya tersedia di: {{zones}}.',
  },
  category: {
    ceremony: 'Upacara',
    civic: 'Publik',
    entertainment: 'Hiburan',
    dining: 'Kuliner',
    social: 'Sosial',
    outdoor: 'Luar ruangan',
    sports: 'Olahraga',
    custom: 'Khusus',
  },
} as const;
