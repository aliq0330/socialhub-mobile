export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}}: بلغ الحد.',
    cannotAssignRoles: 'لا يمكن لـ {{label}} تعيين الأدوار.',
    cannotChangeOwnRole: 'لا يمكنك تغيير دورك.',
    cannotGrantRoleAboveOwn: 'لا يمكنك منح دور أعلى من دورك.',
    doesOutrank: '{{label}} ليس أعلى من {{label2}}.',
    hostRoleOnlyTransferred: 'دور المضيف يُنقل فقط.',
    participantUnknownRole: 'لدى المشارك دور غير معروف.',
    role: 'لا يوجد دور "{{newRoleId}}" في {{name}}.',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'كل الغرف ممتلئة أو مقفلة',
  },
  config: {
    longerThanCharacters: '"{{key}}" أطول من {{maxLength}} حرفًا.',
    mustBetween: 'يجب أن يكون "{{key}}" بين {{min}} و {{max}}.',
    mustNumber: 'يجب أن يكون "{{key}}" رقمًا.',
    mustOne: 'يجب أن يكون "{{key}}" أحد: {{value}}.',
    mustText: 'يجب أن يكون "{{key}}" نصًا.',
    mustTrueFalse: 'يجب أن يكون "{{key}}" صحيحًا أو خطأ.',
  },
  createCustomVenue: {
    mainArea: 'المنطقة الرئيسية',
  },
  defaults: {
    roles: {
      guest: {
        description: 'أي شخص ينضم.',
        label: 'ضيف',
      },
      host: {
        description: 'يدير الغرفة.',
        label: 'المضيف',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'تم كتمك.',
    onlyDoDuringPhase: 'في هذه المرحلة يمكن ذلك لـ {{roles}} فقط.',
    roleCannotDo: 'لا يمكن لـ {{role}} فعل ذلك.',
    yourRoleCannotDo: 'دورك لا يسمح بذلك.',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'لم تعد هذه الغرفة موجودة.',
    unknownVenue: 'مكان غير معروف "{{venueTypeId}}".',
    venueUnavailable: 'هذا المكان غير متاح.',
  },
  registry: {
    installed: 'غير مثبت',
    needsModule: 'يحتاج إلى وحدة {{value}}',
    turnedOff: 'متوقف',
    venueAlreadyRegistered: 'المكان "{{id}}" مسجل بالفعل.',
    venueRegistered: 'المكان "{{id}}" غير مسجل.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'يجب أن تكون سعة {{name}} عددًا صحيحًا من {{min}} إلى {{max}}.',
    roomTitleMust1Characters: 'عنوان الغرفة من 1 إلى {{MAX_TITLE_LENGTH}} حرفًا.',
    setting: 'لا يوجد إعداد "{{key}}" في {{name}}.',
    unknownVisibility: 'ظهور غير معروف "{{visibility}}".',
  },
  room: {
    alreadyItsLimit: '{{label}}: بلغ الحد.',
    alreadyRoom: 'أنت في هذه الغرفة بالفعل.',
    assignedSomeoneRoom: 'يجب أن يعيّن {{label}} شخص في الغرفة.',
    cannotGo: 'لا يمكن الانتقال من "{{phaseValue}}" إلى "{{phaseId}}".',
    cannotModerateYourself: 'لا يمكنك الإشراف على نفسك.',
    chooseSomeoneElseRoom: 'اختر شخصًا آخر في الغرفة.',
    full: '{{label}}: ممتلئ.',
    hostRole: 'لا يوجد دور مضيف "{{hostRole}}" في {{name}}.',
    needsLeast: '{{label}}: يلزم على الأقل {{min}} ({{label2}}).',
    onlyHostCloseRoom: 'المضيف وحده يمكنه إغلاق الغرفة.',
    onlyHostTransferHostRole: 'المضيف وحده يمكنه نقل دوره.',
    onlyModeratePeopleRankedBelow: 'يمكنك الإشراف على من هم أدنى منك فقط.',
    personBanned: 'هذا الشخص غير محظور.',
    personRoom: 'هذا الشخص ليس في الغرفة.',
    phases: 'لا توجد مراحل في {{name}}.',
    role: 'لا يوجد دور "{{roleId}}" في {{name}}.',
    roleCannotEnter: 'لا يمكن لدورك دخول {{label}}.',
    roomAlreadyClosed: 'هذه الغرفة مغلقة بالفعل.',
    roomFull: 'هذه الغرفة ممتلئة.',
    roomLocked: 'هذه الغرفة مقفلة.',
    unknownPhase: 'مرحلة غير معروفة "{{phaseId}}".',
    zone: 'لا توجد منطقة "{{requested}}" في {{name}}.',
  },
  types: {
    beach: {
      description: 'رمل وشاطئ وبار بحري.',
      interactions: {
        cheer: 'تشجيع',
        wave: 'تلويح',
      },
      name: 'الشاطئ',
      roles: {
        organizer: {
          description: 'يستضيف يوم الشاطئ.',
          label: 'المنظّم',
        },
        visitor: {
          description: 'يستمتع بالشمس.',
          label: 'زائر',
        },
      },
      tagline: 'أقدام في الرمل',
      zones: {
        'beach-bar': 'بار الشاطئ',
        sand: 'رمل',
        shore: 'الشاطئ',
      },
      here: 'على الشاطئ',
      spot: 'على الرمل',
    },
    cafe: {
      description: 'مكان دافئ للأحاديث: منضدة وطاولات وشرفة.',
      interactions: {
        cheers: 'نخبكم',
        wave: 'تلويح',
      },
      name: 'مقهى',
      roles: {
        owner: {
          description: 'يعتني بالمقهى.',
          label: 'المالك',
        },
        regular: {
          description: 'هنا للدردشة.',
          label: 'لاعب دائم',
        },
      },
      settings: {
        ambience: 'الأجواء',
        topic: 'موضوع الطاولة',
      },
      tagline: 'اجلس وابقَ قليلًا',
      zones: {
        counter: 'المنضدة',
        tables: 'الطاولات',
        terrace: 'شرفة أرضية',
      },
      here: 'في المقهى',
      spot: 'على طاولة',
    },
    'cinema-hall': {
      description: 'شاهدوا معًا: مقاعد وشاشة وكابينة عرض ودردشة جماعية.',
      interactions: {
        clap: 'صفّق',
        laugh: 'ضحك',
        'pass-popcorn': 'مرّر الفشار',
      },
      name: 'السينما',
      phases: {
        ended: 'شارة النهاية',
        intermission: 'استراحة',
        lobby: 'البهو',
        paused: 'متوقف مؤقتًا',
        playing: 'يُعرض الآن',
        previews: 'الإعلانات التشويقية',
      },
      roles: {
        operator: {
          description: 'يتحكم في العرض.',
          label: 'مشغّل العرض',
        },
        viewer: {
          description: 'يجلس ويشاهد.',
          label: 'مشاهد',
        },
      },
      settings: {
        allowChatDuringMovie: 'السماح بالدردشة أثناء الفيلم',
        movieTitle: 'عنوان الفيلم',
      },
      tagline: 'ليلة أفلام معًا',
      zones: {
        booth: 'كابينة العرض',
        'front-row': 'الصف الأول',
        seats: 'المقاعد',
      },
      here: 'في السينما',
      spot: 'في قاعة العرض',
    },
    'concert-arena': {
      description: 'قاعة موسيقى حية كبيرة بمسرح و DJ ومنطقة VIP وساحة رقص.',
      interactions: {
        cheer: 'تشجيع',
        dance: 'رقص',
        'drop-beat': 'أطلق الإيقاع',
        wave: 'تلويح',
      },
      name: 'ساحة الحفلات',
      phases: {
        'doors-open': 'فُتحت الأبواب',
        ended: 'انتهى العرض',
        intermission: 'استراحة',
        live: 'مباشر',
      },
      roles: {
        audience: {
          description: 'يستمتع بالعرض.',
          label: 'الجمهور',
        },
        dj: {
          description: 'يؤدي على المسرح.',
          label: 'DJ',
        },
        organizer: {
          description: 'يدير العرض.',
          label: 'المنظّم',
        },
        vip: {
          description: 'دخول منطقة VIP.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'النوع',
        vipAreaOpen: 'منطقة VIP مفتوحة',
      },
      tagline: 'اشعر بالإيقاع مع الآلاف',
      zones: {
        'dance-floor': 'ساحة الرقص',
        stage: 'المسرح',
        'vip-area': 'منطقة VIP',
      },
      here: 'في ساحة الحفلات',
      spot: 'بجانب المسرح',
    },
    courtroom: {
      description: 'قاعة محاكمة صورية بقاضٍ ومحامين ومشاركين وجمهور.',
      interactions: {
        gavel: 'المطرقة',
        objection: 'أعترض!',
        'raise-hand': 'ارفع يدك',
      },
      name: 'قاعة المحكمة',
      phases: {
        adjourned: 'رُفعت الجلسة',
        'in-session': 'الجلسة منعقدة',
        'pre-session': 'قبل الجلسة',
        recess: 'استراحة',
        verdict: 'الحكم',
      },
      roles: {
        audience: {
          description: 'يشاهد من مقاعد الجمهور.',
          label: 'الجمهور',
        },
        judge: {
          description: 'يرأس الجلسة.',
          label: 'القاضي',
        },
        lawyer: {
          description: 'يترافع عن أحد الطرفين.',
          label: 'محامٍ',
        },
        participant: {
          description: 'متهم أو مدّعٍ أو شاهد.',
          label: 'مشارك',
        },
      },
      settings: {
        caseTitle: 'عنوان القضية',
        publicGallery: 'فتح مقاعد الجمهور',
      },
      tagline: 'هدوء في القاعة',
      zones: {
        bench: 'منصة القاضي',
        'counsel-tables': 'طاولات المحامين',
        gallery: 'مقاعد الجمهور',
        'participant-area': 'منطقة المشاركين',
      },
      here: 'في المحكمة',
      spot: 'في قاعة الجلسة',
    },
    festival: {
      description: 'مسرح رئيسي وعربات طعام ومرج للاسترخاء.',
      interactions: {
        cheer: 'تشجيع',
        wave: 'تلويح',
      },
      name: 'ساحة المهرجان',
      roles: {
        attendee: {
          description: 'وسط الحشد.',
          label: 'حاضر',
        },
        organizer: {
          description: 'يدير المهرجان.',
          label: 'المنظّم',
        },
      },
      tagline: 'ثلاثة مسارح وحشد واحد',
      zones: {
        'chill-lawn': 'مرج الاسترخاء',
        crowd: 'الحشد',
        'food-trucks': 'عربات طعام',
        'main-stage': 'المسرح الرئيسي',
      },
      here: 'في المهرجان',
      spot: 'في ساحة المهرجان',
    },
    'game-arcade': {
      description: 'أجهزة ومنضدة جوائز وساحة بطولات.',
      interactions: {
        cheer: 'تشجيع',
        wave: 'تلويح',
      },
      name: 'صالة الألعاب',
      roles: {
        organizer: {
          description: 'يدير ليلة الألعاب.',
          label: 'المنظّم',
        },
        player: {
          description: 'هنا للعب.',
          label: 'اللاعب',
        },
      },
      tagline: 'أدخل عملة واعثر على منافس',
      zones: {
        cabinets: 'أجهزة اللعب',
        lounge: 'ركن الراحة',
        tournament: 'ساحة البطولة',
      },
      here: 'في صالة الألعاب',
      spot: 'عند أجهزة اللعب',
    },
    home: {
      description: 'مسكنك الخاص: صالة ومطبخ وشرفة.',
      interactions: {
        cheer: 'تشجيع',
        wave: 'تلويح',
      },
      name: 'منزل',
      roles: {
        guest: {
          description: 'مدعو.',
          label: 'ضيف',
        },
        owner: {
          description: 'يعيش هنا.',
          label: 'المالك',
        },
      },
      tagline: 'ادعُ الناس',
      zones: {
        balcony: 'بلكونة',
        kitchen: 'المطبخ',
        'living-room': 'غرفة المعيشة',
      },
      here: 'في المنزل',
      spot: 'في غرفة المعيشة',
    },
    'hotel-lobby': {
      description: 'بهو وصالة وشرفة على السطح.',
      interactions: {
        cheer: 'تشجيع',
        wave: 'تلويح',
      },
      name: 'فندق',
      roles: {
        concierge: {
          description: 'يعتني بالفندق.',
          label: 'الكونسيرج',
        },
        guest: {
          description: 'يقيم لفترة.',
          label: 'ضيف',
        },
      },
      tagline: 'انزل مع أصدقائك',
      zones: {
        lobby: 'البهو',
        lounge: 'الصالة',
        rooftop: 'السطح',
      },
      here: 'في الفندق',
      spot: 'في البهو',
    },
    nightclub: {
      description: 'ساحة رقص ومنصة DJ وبار وصالة VIP، مع حراس يحافظون على الود.',
      interactions: {
        dance: 'رقص',
        toast: 'نخب',
        wave: 'تلويح',
      },
      name: 'ملهى ليلي',
      roles: {
        bouncer: {
          description: 'يحافظ على الأمان.',
          label: 'حارس',
        },
        dj: {
          description: 'يشغّل الموسيقى.',
          label: 'DJ',
        },
        guest: {
          description: 'في سهرة.',
          label: 'ضيف',
        },
        owner: {
          description: 'يدير الملهى.',
          label: 'المالك',
        },
        vip: {
          description: 'دخول الصالة.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'قواعد اللباس',
        musicStyle: 'نوع الموسيقى',
      },
      tagline: 'الليلة في أولها',
      zones: {
        bar: 'البار',
        'dance-floor': 'ساحة الرقص',
        'dj-booth': 'منصة DJ',
        'vip-lounge': 'صالة VIP',
      },
      here: 'في الملهى الليلي',
      spot: 'على ساحة الرقص',
    },
    park: {
      description: 'جلسة في الهواء الطلق: مرج وبركة وجناح.',
      interactions: {
        cheer: 'تشجيع',
        'high-five': 'كف بكف',
        wave: 'تلويح',
      },
      name: 'حديقة',
      roles: {
        organizer: {
          description: 'يستضيف اللقاء.',
          label: 'المنظّم',
        },
        visitor: {
          description: 'يتنزه.',
          label: 'زائر',
        },
      },
      settings: {
        weather: 'الطقس',
      },
      tagline: 'هواء نقي ورفقة طيبة',
      zones: {
        lawn: 'المرج',
        pavilion: 'الجناح',
        pond: 'البركة',
      },
      here: 'في الحديقة',
      spot: 'على العشب',
    },
    restaurant: {
      description: 'تعشوا معًا: قاعة طعام وبار وغرفة خاصة.',
      interactions: {
        'raise-glass': 'ارفع كأسك',
        wave: 'تلويح',
      },
      name: 'مطعم',
      roles: {
        guest: {
          description: 'هنا للأكل والدردشة.',
          label: 'ضيف',
        },
        host: {
          description: 'يُجلس الضيوف ويعتني بهم.',
          label: 'كبير النُّدُل',
        },
        waiter: {
          description: 'يخدم الطاولات.',
          label: 'نادل',
        },
      },
      settings: {
        cuisine: 'المطبخ',
      },
      tagline: 'طاولة للجميع',
      zones: {
        bar: 'البار',
        'dining-hall': 'قاعة الطعام',
        'private-room': 'غرفة خاصة',
      },
      here: 'في المطعم',
      spot: 'على طاولة',
    },
    'shopping-mall': {
      description: 'بهو مضيء بمتاجر وساحة طعام ومقاعد.',
      interactions: {
        cheer: 'تشجيع',
        wave: 'تلويح',
      },
      name: 'مركز تسوق',
      roles: {
        host: {
          description: 'يدير اللقاء.',
          label: 'المضيف',
        },
        shopper: {
          description: 'يتفرج فقط.',
          label: 'متسوق',
        },
      },
      tagline: 'تجوّل وتفرّج وقابل الناس',
      zones: {
        atrium: 'البهو',
        benches: 'المقاعد',
        'food-court': 'ساحة الطعام',
      },
      here: 'في مركز التسوق',
      spot: 'أمام الواجهات',
    },
    stadium: {
      description: 'أجواء يوم المباراة بمدرجات ومقصورة VIP ومعلّق.',
      interactions: {
        chant: 'هتاف',
        cheer: 'تشجيع',
        wave: 'تلويح',
      },
      name: 'ملعب',
      phases: {
        'first-half': 'الشوط الأول',
        'full-time': 'نهاية المباراة',
        'half-time': 'بين الشوطين',
        'pre-match': 'قبل المباراة',
        'second-half': 'الشوط الثاني',
      },
      roles: {
        announcer: {
          description: 'يعلّق ويدير غرفة المباراة.',
          label: 'المعلّق',
        },
        fan: {
          description: 'يشجع الفريق.',
          label: 'مشجع',
        },
        steward: {
          description: 'يحفظ النظام في المدرجات.',
          label: 'منظم المدرجات',
        },
        vip: {
          description: 'مقاعد المقصورة.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'الفريق الضيف',
        homeTeam: 'صاحب الأرض',
      },
      tagline: 'اهتف مع الجمهور',
      zones: {
        'pitch-side': 'جانب الملعب',
        stands: 'المدرجات',
        'vip-box': 'مقصورة VIP',
      },
      here: 'في الملعب',
      spot: 'في المدرجات',
    },
    'wedding-registry-office': {
      description: 'مكان للمراسم بمأذون وعروسين وشهود وضيوف.',
      interactions: {
        applaud: 'تصفيق',
        'exchange-rings': 'تبادل الخواتم',
        pronounce: 'إعلان',
        'throw-confetti': 'قصاصات ملونة',
        wave: 'تلويح',
      },
      name: 'مكتب عقد القران',
      phases: {
        celebration: 'احتفال',
        ceremony: 'المراسم',
        ended: 'انتهى',
        signing: 'توقيع السجل',
        vows: 'العهود',
        waiting: 'بانتظار الضيوف',
      },
      roles: {
        guest: {
          description: 'يشاهد ويحتفل.',
          label: 'ضيف',
        },
        partner: {
          description: 'أحد الشخصين المتزوجين.',
          label: 'الشريك',
        },
        registrar: {
          description: 'يقيم المراسم ويدير الغرفة.',
          label: 'المأذون',
        },
        witness: {
          description: 'يوقّع السجل.',
          label: 'شاهد',
        },
      },
      settings: {
        ceremonyStyle: 'نمط المراسم',
        coupleNames: 'اسما العروسين',
      },
      tagline: 'قل «نعم» أمام الجميع',
      zones: {
        'ceremony-table': 'طاولة المراسم',
        'guest-seating': 'مقاعد الضيوف',
      },
      here: 'في مكتب عقد القران',
      spot: 'في قاعة العقد',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'لا يمكنك اختيار نفسك.',
    cooldown: '{{label}}: انتظر قليلًا.',
    interaction: 'لا يوجد تفاعل "{{interactionId}}" في {{name}}.',
    needsTarget: '{{label}}: يلزم اختيار هدف.',
    onlyAvailable: '{{label}}: متاح فقط في: {{zones}}.',
  },
  category: {
    ceremony: 'المراسم',
    civic: 'عام',
    entertainment: 'ترفيه',
    dining: 'طعام وشراب',
    social: 'اجتماعي',
    outdoor: 'في الهواء الطلق',
    sports: 'رياضة',
    custom: 'مخصص',
  },
} as const;
