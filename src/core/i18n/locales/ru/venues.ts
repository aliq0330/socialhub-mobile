export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}}: лимит уже достигнут.',
    cannotAssignRoles: '{{label}} не может назначать роли.',
    cannotChangeOwnRole: 'Свою роль менять нельзя.',
    cannotGrantRoleAboveOwn: 'Нельзя дать роль выше своей.',
    doesOutrank: '{{label}} не выше, чем {{label2}}.',
    hostRoleOnlyTransferred: 'Роль хозяина можно только передать.',
    participantUnknownRole: 'У участника неизвестная роль.',
    role: '{{name}}: нет роли «{{newRoleId}}».',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'Все комнаты заняты или закрыты',
  },
  config: {
    longerThanCharacters: '«{{key}}» длиннее {{maxLength}} символов.',
    mustBetween: '«{{key}}» должно быть от {{min}} до {{max}}.',
    mustNumber: '«{{key}}» должно быть числом.',
    mustOne: '«{{key}}» должно быть одним из: {{value}}.',
    mustText: '«{{key}}» должно быть текстом.',
    mustTrueFalse: '«{{key}}» должно быть true или false.',
  },
  createCustomVenue: {
    mainArea: 'Главная зона',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Любой, кто входит.',
        label: 'Гость',
      },
      host: {
        description: 'Ведёт комнату.',
        label: 'Хозяин',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'Тебя заглушили.',
    onlyDoDuringPhase: 'На этом этапе это могут только {{roles}}.',
    roleCannotDo: '{{role}} не может этого.',
    yourRoleCannotDo: 'Твоя роль этого не позволяет.',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'Этой комнаты больше нет.',
    unknownVenue: 'Неизвестное заведение «{{venueTypeId}}».',
    venueUnavailable: 'Это заведение недоступно.',
  },
  registry: {
    installed: 'Не установлено',
    needsModule: 'Нужен модуль {{value}}',
    turnedOff: 'Выключено',
    venueAlreadyRegistered: 'Заведение «{{id}}» уже есть.',
    venueRegistered: 'Заведения «{{id}}» нет.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'Вместимость {{name}} — целое число от {{min}} до {{max}}.',
    roomTitleMust1Characters: 'Название комнаты: от 1 до {{MAX_TITLE_LENGTH}} символов.',
    setting: '{{name}}: нет настройки «{{key}}».',
    unknownVisibility: 'Неизвестная видимость «{{visibility}}».',
  },
  room: {
    alreadyItsLimit: '{{label}}: лимит уже достигнут.',
    alreadyRoom: 'Ты уже в этой комнате.',
    assignedSomeoneRoom: '{{label}}: роль назначает кто-то в комнате.',
    cannotGo: 'Нельзя перейти от «{{phaseValue}}» к «{{phaseId}}».',
    cannotModerateYourself: 'Модерировать себя нельзя.',
    chooseSomeoneElseRoom: 'Выбери другого человека в комнате.',
    full: '{{label}}: мест нет.',
    hostRole: '{{name}}: нет роли хозяина «{{hostRole}}».',
    needsLeast: '{{label}}: нужно минимум {{min}} ({{label2}}).',
    onlyHostCloseRoom: 'Закрыть комнату может только хозяин.',
    onlyHostTransferHostRole: 'Передать роль может только хозяин.',
    onlyModeratePeopleRankedBelow: 'Модерировать можно только тех, кто ниже рангом.',
    personBanned: 'Этот человек не забанен.',
    personRoom: 'Этого человека нет в комнате.',
    phases: '{{name}}: этапов нет.',
    role: '{{name}}: нет роли «{{roleId}}».',
    roleCannotEnter: 'С твоей ролью сюда нельзя: {{label}}.',
    roomAlreadyClosed: 'Комната уже закрыта.',
    roomFull: 'Комната полна.',
    roomLocked: 'Комната заперта.',
    unknownPhase: 'Неизвестный этап «{{phaseId}}».',
    zone: '{{name}}: нет зоны «{{requested}}».',
  },
  types: {
    beach: {
      description: 'Песок, берег и пляжный бар.',
      interactions: {
        cheer: 'Поддержать',
        wave: 'Помахать',
      },
      name: 'Пляж',
      roles: {
        organizer: {
          description: 'Проводит пляжный день.',
          label: 'Организатор',
        },
        visitor: {
          description: 'Греется на солнце.',
          label: 'Посетитель',
        },
      },
      tagline: 'Ноги в песке',
      zones: {
        'beach-bar': 'Пляжный бар',
        sand: 'Песок',
        shore: 'Берег',
      },
      here: 'на пляже',
      spot: 'на песке',
    },
    cafe: {
      description: 'Уютное место для разговоров: стойка, столики и терраса.',
      interactions: {
        cheers: 'За встречу',
        wave: 'Помахать',
      },
      name: 'Кафе',
      roles: {
        owner: {
          description: 'Следит за кафе.',
          label: 'Владелец',
        },
        regular: {
          description: 'Заглянул поболтать.',
          label: 'Завсегдатай',
        },
      },
      settings: {
        ambience: 'Атмосфера',
        topic: 'Тема за столом',
      },
      tagline: 'Садись, побудь немного',
      zones: {
        counter: 'Стойка',
        tables: 'Столы',
        terrace: 'Терраса',
      },
      here: 'в кафе',
      spot: 'за столиком',
    },
    'cinema-hall': {
      description: 'Смотрите вместе: кресла, экран, будка киномеханика и общий чат.',
      interactions: {
        clap: 'Хлопок',
        laugh: 'Смешно',
        'pass-popcorn': 'Передать попкорн',
      },
      name: 'Кинотеатр',
      phases: {
        ended: 'Титры',
        intermission: 'Антракт',
        lobby: 'Фойе',
        paused: 'На паузе',
        playing: 'Идёт показ',
        previews: 'Трейлеры',
      },
      roles: {
        operator: {
          description: 'Управляет показом.',
          label: 'Киномеханик',
        },
        viewer: {
          description: 'Садится и смотрит.',
          label: 'Зритель',
        },
      },
      settings: {
        allowChatDuringMovie: 'Разрешить чат во время фильма',
        movieTitle: 'Название фильма',
      },
      tagline: 'Вечер кино вместе',
      zones: {
        booth: 'Будка киномеханика',
        'front-row': 'Первый ряд',
        seats: 'Места',
      },
      here: 'в кинотеатре',
      spot: 'в кинозале',
    },
    'concert-arena': {
      description: 'Большая концертная площадка: сцена, диджеи, VIP-зона и танцпол.',
      interactions: {
        cheer: 'Поддержать',
        dance: 'Танцевать',
        'drop-beat': 'Дать бит',
        wave: 'Помахать',
      },
      name: 'Концертная арена',
      phases: {
        'doors-open': 'Двери открыты',
        ended: 'Шоу закончилось',
        intermission: 'Антракт',
        live: 'В эфире',
      },
      roles: {
        audience: {
          description: 'Наслаждается шоу.',
          label: 'Зритель',
        },
        dj: {
          description: 'Выступает на сцене.',
          label: 'Диджей',
        },
        organizer: {
          description: 'Ведёт шоу.',
          label: 'Организатор',
        },
        vip: {
          description: 'Доступ в VIP-зону.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Жанр',
        vipAreaOpen: 'VIP-зона открыта',
      },
      tagline: 'Почувствуй бас вместе с тысячами',
      zones: {
        'dance-floor': 'Танцпол',
        stage: 'Сцена',
        'vip-area': 'VIP-зона',
      },
      here: 'на концертной арене',
      spot: 'у сцены',
    },
    courtroom: {
      description: 'Зал для игрового суда: судья, адвокаты, участники и публика.',
      interactions: {
        gavel: 'Молоток',
        objection: 'Протестую!',
        'raise-hand': 'Поднять руку',
      },
      name: 'Зал суда',
      phases: {
        adjourned: 'Заседание закрыто',
        'in-session': 'Идёт заседание',
        'pre-session': 'До заседания',
        recess: 'Перерыв',
        verdict: 'Приговор',
      },
      roles: {
        audience: {
          description: 'Смотрит из зала.',
          label: 'Слушатель',
        },
        judge: {
          description: 'Ведёт заседание.',
          label: 'Судья',
        },
        lawyer: {
          description: 'Защищает одну из сторон.',
          label: 'Адвокат',
        },
        participant: {
          description: 'Ответчик, истец или свидетель.',
          label: 'Участник',
        },
      },
      settings: {
        caseTitle: 'Название дела',
        publicGallery: 'Пускать публику',
      },
      tagline: 'Тишина в зале суда',
      zones: {
        bench: 'Место судьи',
        'counsel-tables': 'Столы адвокатов',
        gallery: 'Места для публики',
        'participant-area': 'Зона участников',
      },
      here: 'в зале суда',
      spot: 'на заседании',
    },
    festival: {
      description: 'Главная сцена, фудтраки и лужайка для отдыха.',
      interactions: {
        cheer: 'Поддержать',
        wave: 'Помахать',
      },
      name: 'Фестиваль',
      roles: {
        attendee: {
          description: 'В толпе.',
          label: 'Гость фестиваля',
        },
        organizer: {
          description: 'Проводит фестиваль.',
          label: 'Организатор',
        },
      },
      tagline: 'Три сцены, одна толпа',
      zones: {
        'chill-lawn': 'Лужайка для отдыха',
        crowd: 'Толпа',
        'food-trucks': 'Фудтраки',
        'main-stage': 'Главная сцена',
      },
      here: 'на фестивале',
      spot: 'на площадке фестиваля',
    },
    'game-arcade': {
      description: 'Автоматы, стойка призов и зона турниров.',
      interactions: {
        cheer: 'Поддержать',
        wave: 'Помахать',
      },
      name: 'Зал автоматов',
      roles: {
        organizer: {
          description: 'Проводит вечер в аркаде.',
          label: 'Организатор',
        },
        player: {
          description: 'Здесь, чтобы играть.',
          label: 'Игрок',
        },
      },
      tagline: 'Брось монету, найди соперника',
      zones: {
        cabinets: 'Автоматы',
        lounge: 'Уголок отдыха',
        tournament: 'Зона турниров',
      },
      here: 'в зале автоматов',
      spot: 'у автоматов',
    },
    home: {
      description: 'Твоё жильё: гостиная, кухня и балкон.',
      interactions: {
        cheer: 'Поддержать',
        wave: 'Помахать',
      },
      name: 'Дом',
      roles: {
        guest: {
          description: 'В гостях.',
          label: 'Гость',
        },
        owner: {
          description: 'Живёт здесь.',
          label: 'Владелец',
        },
      },
      tagline: 'Позови гостей',
      zones: {
        balcony: 'Балкон',
        kitchen: 'Кухня',
        'living-room': 'Гостиная',
      },
      here: 'дома',
      spot: 'в гостиной',
    },
    'hotel-lobby': {
      description: 'Лобби, лаунж и терраса на крыше.',
      interactions: {
        cheer: 'Поддержать',
        wave: 'Помахать',
      },
      name: 'Отель',
      roles: {
        concierge: {
          description: 'Следит за отелем.',
          label: 'Консьерж',
        },
        guest: {
          description: 'Остановился ненадолго.',
          label: 'Гость',
        },
      },
      tagline: 'Заселяйся с друзьями',
      zones: {
        lobby: 'Лобби',
        lounge: 'Лаунж',
        rooftop: 'Крыша',
      },
      here: 'в отеле',
      spot: 'в лобби',
    },
    nightclub: {
      description: 'Танцпол, диджейский пульт, бар и VIP-зал, а охрана следит за порядком.',
      interactions: {
        dance: 'Танцевать',
        toast: 'Тост',
        wave: 'Помахать',
      },
      name: 'Ночной клуб',
      roles: {
        bouncer: {
          description: 'Следит за безопасностью.',
          label: 'Охранник',
        },
        dj: {
          description: 'Ставит музыку.',
          label: 'Диджей',
        },
        guest: {
          description: 'Отдыхает этой ночью.',
          label: 'Гость',
        },
        owner: {
          description: 'Управляет клубом.',
          label: 'Владелец',
        },
        vip: {
          description: 'Доступ в лаунж.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Дресс-код',
        musicStyle: 'Стиль музыки',
      },
      tagline: 'Ночь только начинается',
      zones: {
        bar: 'Бар',
        'dance-floor': 'Танцпол',
        'dj-booth': 'Диджейский пульт',
        'vip-lounge': 'VIP-зал',
      },
      here: 'в ночном клубе',
      spot: 'на танцполе',
    },
    park: {
      description: 'Под открытым небом: лужайка, пруд и беседка.',
      interactions: {
        cheer: 'Поддержать',
        'high-five': 'Дай пять',
        wave: 'Помахать',
      },
      name: 'Парк',
      roles: {
        organizer: {
          description: 'Проводит встречу.',
          label: 'Организатор',
        },
        visitor: {
          description: 'Гуляет.',
          label: 'Посетитель',
        },
      },
      settings: {
        weather: 'Погода',
      },
      tagline: 'Свежий воздух, хорошая компания',
      zones: {
        lawn: 'Лужайка',
        pavilion: 'Беседка',
        pond: 'Пруд',
      },
      here: 'в парке',
      spot: 'на траве',
    },
    restaurant: {
      description: 'Ужинайте вместе: зал, бар и отдельная комната.',
      interactions: {
        'raise-glass': 'Поднять бокал',
        wave: 'Помахать',
      },
      name: 'Ресторан',
      roles: {
        guest: {
          description: 'Пришёл поесть и поболтать.',
          label: 'Гость',
        },
        host: {
          description: 'Встречает и усаживает гостей.',
          label: 'Метрдотель',
        },
        waiter: {
          description: 'Обслуживает столики.',
          label: 'Официант',
        },
      },
      settings: {
        cuisine: 'Кухня',
      },
      tagline: 'Столик для каждого',
      zones: {
        bar: 'Бар',
        'dining-hall': 'Обеденный зал',
        'private-room': 'Отдельная комната',
      },
      here: 'в ресторане',
      spot: 'за столиком',
    },
    'shopping-mall': {
      description: 'Светлый атриум с магазинами, фудкортом и скамейками.',
      interactions: {
        cheer: 'Поддержать',
        wave: 'Помахать',
      },
      name: 'Торговый центр',
      roles: {
        host: {
          description: 'Проводит встречу.',
          label: 'Хозяин',
        },
        shopper: {
          description: 'Просто смотрит.',
          label: 'Покупатель',
        },
      },
      tagline: 'Гуляй, смотри витрины, встречайся',
      zones: {
        atrium: 'Атриум',
        benches: 'Скамейки',
        'food-court': 'Фудкорт',
      },
      here: 'в торговом центре',
      spot: 'у витрин',
    },
    stadium: {
      description: 'Атмосфера матча: трибуны, VIP-ложа и комментатор.',
      interactions: {
        chant: 'Кричалка',
        cheer: 'Поддержать',
        wave: 'Помахать',
      },
      name: 'Стадион',
      phases: {
        'first-half': 'Первый тайм',
        'full-time': 'Конец матча',
        'half-time': 'Перерыв',
        'pre-match': 'Перед матчем',
        'second-half': 'Второй тайм',
      },
      roles: {
        announcer: {
          description: 'Комментирует и ведёт комнату матча.',
          label: 'Комментатор',
        },
        fan: {
          description: 'Болеет за команду.',
          label: 'Болельщик',
        },
        steward: {
          description: 'Следит за порядком на трибунах.',
          label: 'Стюард',
        },
        vip: {
          description: 'Места в ложе.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Гости',
        homeTeam: 'Хозяева поля',
      },
      tagline: 'Кричи вместе с толпой',
      zones: {
        'pitch-side': 'У кромки поля',
        stands: 'Трибуны',
        'vip-box': 'VIP-ложа',
      },
      here: 'на стадионе',
      spot: 'на трибунах',
    },
    'wedding-registry-office': {
      description: 'Место церемонии: регистратор, пара, свидетели и гости.',
      interactions: {
        applaud: 'Браво',
        'exchange-rings': 'Обменяться кольцами',
        pronounce: 'Объявить',
        'throw-confetti': 'Конфетти',
        wave: 'Помахать',
      },
      name: 'Бюро регистрации браков',
      phases: {
        celebration: 'Праздник',
        ceremony: 'Церемония',
        ended: 'Закончилось',
        signing: 'Подписание',
        vows: 'Клятвы',
        waiting: 'Ждём гостей',
      },
      roles: {
        guest: {
          description: 'Смотрит и празднует.',
          label: 'Гость',
        },
        partner: {
          description: 'Один из двоих, кто вступает в брак.',
          label: 'Супруг',
        },
        registrar: {
          description: 'Проводит церемонию и ведёт комнату.',
          label: 'Регистратор брака',
        },
        witness: {
          description: 'Подписывает книгу.',
          label: 'Свидетель',
        },
      },
      settings: {
        ceremonyStyle: 'Стиль церемонии',
        coupleNames: 'Имена пары',
      },
      tagline: 'Скажи «да» на глазах у всех',
      zones: {
        'ceremony-table': 'Стол церемонии',
        'guest-seating': 'Места гостей',
      },
      here: 'в бюро регистрации',
      spot: 'в зале регистрации',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'Нельзя выбрать себя.',
    cooldown: '{{label}}: нужно подождать.',
    interaction: '{{name}}: нет действия «{{interactionId}}».',
    needsTarget: '{{label}}: нужно выбрать цель.',
    onlyAvailable: '{{label}}: доступно только здесь: {{zones}}.',
  },
  category: {
    ceremony: 'Церемония',
    civic: 'Общественное',
    entertainment: 'Развлечения',
    dining: 'Еда и напитки',
    social: 'Общение',
    outdoor: 'На воздухе',
    sports: 'Спорт',
    custom: 'Своё',
  },
} as const;
