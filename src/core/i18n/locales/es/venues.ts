export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} ya alcanzó su límite.',
    cannotAssignRoles: '{{label}} no puede asignar roles.',
    cannotChangeOwnRole: 'No puedes cambiar tu propio rol.',
    cannotGrantRoleAboveOwn: 'No puedes dar un rol superior al tuyo.',
    doesOutrank: '{{label}} no supera en rango a {{label2}}.',
    hostRoleOnlyTransferred: 'El rol de anfitrión solo se puede transferir.',
    participantUnknownRole: 'El participante tiene un rol desconocido.',
    role: '{{name}} no tiene el rol "{{newRoleId}}".',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'Todas las salas están llenas o bloqueadas',
  },
  config: {
    longerThanCharacters: '"{{key}}" tiene más de {{maxLength}} caracteres.',
    mustBetween: '"{{key}}" debe estar entre {{min}} y {{max}}.',
    mustNumber: '"{{key}}" debe ser un número.',
    mustOne: '"{{key}}" debe ser uno de: {{value}}.',
    mustText: '"{{key}}" debe ser texto.',
    mustTrueFalse: '"{{key}}" debe ser verdadero o falso.',
  },
  createCustomVenue: {
    mainArea: 'Zona principal',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Cualquiera que entre.',
        label: 'Invitado',
      },
      host: {
        description: 'Dirige la sala.',
        label: 'Anfitrión',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'Te silenciaron.',
    onlyDoDuringPhase: 'En esta fase solo {{roles}} puede hacer eso.',
    roleCannotDo: '{{role}} no puede hacer eso.',
    yourRoleCannotDo: 'Tu rol no puede hacer eso.',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'Esa sala ya no existe.',
    unknownVenue: 'Lugar desconocido "{{venueTypeId}}".',
    venueUnavailable: 'Este lugar no está disponible.',
  },
  registry: {
    installed: 'No instalado',
    needsModule: 'Necesita el módulo {{value}}',
    turnedOff: 'Desactivado',
    venueAlreadyRegistered: 'El lugar "{{id}}" ya está registrado.',
    venueRegistered: 'El lugar "{{id}}" no está registrado.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'La capacidad de {{name}} debe ser un número entero de {{min}} a {{max}}.',
    roomTitleMust1Characters: 'El título de la sala debe tener de 1 a {{MAX_TITLE_LENGTH}} caracteres.',
    setting: '{{name}} no tiene el ajuste "{{key}}".',
    unknownVisibility: 'Visibilidad desconocida "{{visibility}}".',
  },
  room: {
    alreadyItsLimit: '{{label}} ya alcanzó su límite.',
    alreadyRoom: 'Ya estás en esta sala.',
    assignedSomeoneRoom: '{{label}} debe asignarlo alguien de la sala.',
    cannotGo: 'No se puede pasar de "{{phaseValue}}" a "{{phaseId}}".',
    cannotModerateYourself: 'No puedes moderarte a ti mismo.',
    chooseSomeoneElseRoom: 'Elige a otra persona de la sala.',
    full: '{{label}} está lleno.',
    hostRole: '{{name}} no tiene el rol de anfitrión "{{hostRole}}".',
    needsLeast: '{{label}} necesita al menos {{min}} {{label2}}.',
    onlyHostCloseRoom: 'Solo el anfitrión puede cerrar la sala.',
    onlyHostTransferHostRole: 'Solo el anfitrión puede transferir su rol.',
    onlyModeratePeopleRankedBelow: 'Solo puedes moderar a personas de menor rango.',
    personBanned: 'Esa persona no está vetada.',
    personRoom: 'Esa persona no está en esta sala.',
    phases: '{{name}} no tiene fases.',
    role: '{{name}} no tiene el rol "{{roleId}}".',
    roleCannotEnter: 'Tu rol no puede entrar en {{label}}.',
    roomAlreadyClosed: 'Esta sala ya está cerrada.',
    roomFull: 'Esta sala está llena.',
    roomLocked: 'Esta sala está bloqueada.',
    unknownPhase: 'Fase desconocida "{{phaseId}}".',
    zone: '{{name}} no tiene la zona "{{requested}}".',
  },
  types: {
    beach: {
      description: 'Arena, orilla y un chiringuito.',
      interactions: {
        cheer: 'Animar',
        wave: 'Saludar',
      },
      name: 'Playa',
      roles: {
        organizer: {
          description: 'Organiza el día de playa.',
          label: 'Organizador',
        },
        visitor: {
          description: 'Tomando el sol.',
          label: 'Visitante',
        },
      },
      tagline: 'Los pies en la arena',
      zones: {
        'beach-bar': 'Chiringuito',
        sand: 'Arena',
        shore: 'Orilla',
      },
      here: 'en la playa',
      spot: 'en la arena',
    },
    cafe: {
      description: 'Un sitio acogedor para charlar: barra, mesas y terraza.',
      interactions: {
        cheers: 'Salud',
        wave: 'Saludar',
      },
      name: 'Café',
      roles: {
        owner: {
          description: 'Cuida del café.',
          label: 'Dueño',
        },
        regular: {
          description: 'Viene a charlar.',
          label: 'Habitual',
        },
      },
      settings: {
        ambience: 'Ambiente',
        topic: 'Tema de la mesa',
      },
      tagline: 'Siéntate y quédate un rato',
      zones: {
        counter: 'Mostrador',
        tables: 'Mesas',
        terrace: 'Terraza',
      },
      here: 'en el café',
      spot: 'en una mesa',
    },
    'cinema-hall': {
      description: 'Ver juntos: butacas, pantalla, cabina de proyección y chat de grupo.',
      interactions: {
        clap: 'Aplaudir',
        laugh: 'Reír',
        'pass-popcorn': 'Pasar palomitas',
      },
      name: 'Sala de cine',
      phases: {
        ended: 'Créditos',
        intermission: 'Intermedio',
        lobby: 'Vestíbulo',
        paused: 'En pausa',
        playing: 'En pantalla',
        previews: 'Avances',
      },
      roles: {
        operator: {
          description: 'Controla la proyección.',
          label: 'Proyeccionista',
        },
        viewer: {
          description: 'Se sienta y mira.',
          label: 'Espectador',
        },
      },
      settings: {
        allowChatDuringMovie: 'Permitir chat durante la película',
        movieTitle: 'Título de la película',
      },
      tagline: 'Noche de cine, juntos',
      zones: {
        booth: 'Cabina de proyección',
        'front-row': 'Primera fila',
        seats: 'Butacas',
      },
      here: 'en el cine',
      spot: 'en la sala de proyección',
    },
    'concert-arena': {
      description: 'Un gran recinto de música en vivo con escenario, DJ, zona VIP y pista de baile.',
      interactions: {
        cheer: 'Animar',
        dance: 'Bailar',
        'drop-beat': 'Soltar el ritmo',
        wave: 'Saludar',
      },
      name: 'Estadio de conciertos',
      phases: {
        'doors-open': 'Puertas abiertas',
        ended: 'Fin del show',
        intermission: 'Intermedio',
        live: 'En vivo',
      },
      roles: {
        audience: {
          description: 'Disfruta del show.',
          label: 'Público',
        },
        dj: {
          description: 'Actúa en el escenario.',
          label: 'DJ',
        },
        organizer: {
          description: 'Dirige el show.',
          label: 'Organizador',
        },
        vip: {
          description: 'Acceso a la zona VIP.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Género',
        vipAreaOpen: 'Zona VIP abierta',
      },
      tagline: 'Siente el bajo con miles de personas',
      zones: {
        'dance-floor': 'Pista de baile',
        stage: 'Escenario',
        'vip-area': 'Zona VIP',
      },
      here: 'en el estadio de conciertos',
      spot: 'junto al escenario',
    },
    courtroom: {
      description: 'Una sala para juicios simulados con juez, abogados, participantes y público.',
      interactions: {
        gavel: 'Mazo',
        objection: '¡Protesto!',
        'raise-hand': 'Levantar la mano',
      },
      name: 'Tribunal',
      phases: {
        adjourned: 'Aplazado',
        'in-session': 'En sesión',
        'pre-session': 'Antes de la sesión',
        recess: 'Receso',
        verdict: 'Veredicto',
      },
      roles: {
        audience: {
          description: 'Mira desde la galería.',
          label: 'Público',
        },
        judge: {
          description: 'Preside la sesión.',
          label: 'Juez',
        },
        lawyer: {
          description: 'Defiende a una parte.',
          label: 'Abogado',
        },
        participant: {
          description: 'Acusado, demandante o testigo.',
          label: 'Participante',
        },
      },
      settings: {
        caseTitle: 'Título del caso',
        publicGallery: 'Abrir la galería al público',
      },
      tagline: 'Orden en la sala',
      zones: {
        bench: 'Estrado del juez',
        'counsel-tables': 'Mesas de los abogados',
        gallery: 'Galería del público',
        'participant-area': 'Zona de participantes',
      },
      here: 'en el tribunal',
      spot: 'en la sala del tribunal',
    },
    festival: {
      description: 'Escenario principal, food trucks y césped para relajarse.',
      interactions: {
        cheer: 'Animar',
        wave: 'Saludar',
      },
      name: 'Recinto del festival',
      roles: {
        attendee: {
          description: 'Entre la multitud.',
          label: 'Asistente',
        },
        organizer: {
          description: 'Dirige el festival.',
          label: 'Organizador',
        },
      },
      tagline: 'Tres escenarios, un solo público',
      zones: {
        'chill-lawn': 'Césped de descanso',
        crowd: 'Multitud',
        'food-trucks': 'Food trucks',
        'main-stage': 'Escenario principal',
      },
      here: 'en el festival',
      spot: 'en el recinto del festival',
    },
    'game-arcade': {
      description: 'Máquinas, mostrador de premios y zona de torneos.',
      interactions: {
        cheer: 'Animar',
        wave: 'Saludar',
      },
      name: 'Sala de juegos',
      roles: {
        organizer: {
          description: 'Dirige la noche de juegos.',
          label: 'Organizador',
        },
        player: {
          description: 'Viene a jugar.',
          label: 'Jugador',
        },
      },
      tagline: 'Mete una moneda, busca un rival',
      zones: {
        cabinets: 'Máquinas',
        lounge: 'Zona de descanso',
        tournament: 'Zona de torneos',
      },
      here: 'en la sala de juegos',
      spot: 'en las máquinas',
    },
    home: {
      description: 'Tu propio espacio: sala, cocina y balcón.',
      interactions: {
        cheer: 'Animar',
        wave: 'Saludar',
      },
      name: 'Casa',
      roles: {
        guest: {
          description: 'De visita.',
          label: 'Invitado',
        },
        owner: {
          description: 'Vive aquí.',
          label: 'Dueño',
        },
      },
      tagline: 'Invita a gente a tu casa',
      zones: {
        balcony: 'Balcón',
        kitchen: 'Cocina',
        'living-room': 'Sala de estar',
      },
      here: 'en casa',
      spot: 'en la sala de estar',
    },
    'hotel-lobby': {
      description: 'Vestíbulo, salón y terraza en la azotea.',
      interactions: {
        cheer: 'Animar',
        wave: 'Saludar',
      },
      name: 'Hotel',
      roles: {
        concierge: {
          description: 'Cuida del hotel.',
          label: 'Conserje',
        },
        guest: {
          description: 'Se queda unos días.',
          label: 'Invitado',
        },
      },
      tagline: 'Alójate con tus amigos',
      zones: {
        lobby: 'Vestíbulo',
        lounge: 'Salón',
        rooftop: 'Azotea',
      },
      here: 'en el hotel',
      spot: 'en el vestíbulo',
    },
    nightclub: {
      description: 'Pista de baile, cabina de DJ, barra y salón VIP, con porteros que mantienen el buen ambiente.',
      interactions: {
        dance: 'Bailar',
        toast: 'Brindar',
        wave: 'Saludar',
      },
      name: 'Discoteca',
      roles: {
        bouncer: {
          description: 'Mantiene el lugar seguro.',
          label: 'Portero',
        },
        dj: {
          description: 'Pone la música.',
          label: 'DJ',
        },
        guest: {
          description: 'De fiesta.',
          label: 'Invitado',
        },
        owner: {
          description: 'Dirige el club.',
          label: 'Dueño',
        },
        vip: {
          description: 'Acceso al salón.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Código de vestimenta',
        musicStyle: 'Estilo de música',
      },
      tagline: 'La noche es joven',
      zones: {
        bar: 'Barra',
        'dance-floor': 'Pista de baile',
        'dj-booth': 'Cabina de DJ',
        'vip-lounge': 'Salón VIP',
      },
      here: 'en la discoteca',
      spot: 'en la pista de baile',
    },
    park: {
      description: 'Punto de encuentro al aire libre: césped, estanque y pabellón.',
      interactions: {
        cheer: 'Animar',
        'high-five': 'Chocar los cinco',
        wave: 'Saludar',
      },
      name: 'Parque',
      roles: {
        organizer: {
          description: 'Organiza la reunión.',
          label: 'Organizador',
        },
        visitor: {
          description: 'De paseo.',
          label: 'Visitante',
        },
      },
      settings: {
        weather: 'Clima',
      },
      tagline: 'Aire fresco, buena compañía',
      zones: {
        lawn: 'Césped',
        pavilion: 'Pabellón',
        pond: 'Estanque',
      },
      here: 'en el parque',
      spot: 'en el césped',
    },
    restaurant: {
      description: 'Cenar juntos: comedor, barra y sala privada.',
      interactions: {
        'raise-glass': 'Alzar la copa',
        wave: 'Saludar',
      },
      name: 'Restaurante',
      roles: {
        guest: {
          description: 'Viene a comer y charlar.',
          label: 'Invitado',
        },
        host: {
          description: 'Sienta y atiende a los invitados.',
          label: 'Maître',
        },
        waiter: {
          description: 'Atiende las mesas.',
          label: 'Mesero',
        },
      },
      settings: {
        cuisine: 'Cocina',
      },
      tagline: 'Una mesa para todos',
      zones: {
        bar: 'Barra',
        'dining-hall': 'Comedor',
        'private-room': 'Sala privada',
      },
      here: 'en el restaurante',
      spot: 'en una mesa',
    },
    'shopping-mall': {
      description: 'Un atrio luminoso con tiendas, zona de comidas y bancos.',
      interactions: {
        cheer: 'Animar',
        wave: 'Saludar',
      },
      name: 'Centro comercial',
      roles: {
        host: {
          description: 'Dirige el encuentro.',
          label: 'Anfitrión',
        },
        shopper: {
          description: 'Solo mirando.',
          label: 'Comprador',
        },
      },
      tagline: 'Pasea, mira escaparates, quédate con amigos',
      zones: {
        atrium: 'Atrio',
        benches: 'Bancos',
        'food-court': 'Zona de comidas',
      },
      here: 'en el centro comercial',
      spot: 'mirando escaparates',
    },
    stadium: {
      description: 'Ambiente de día de partido con gradas, palco VIP y comentarista.',
      interactions: {
        chant: 'Corear',
        cheer: 'Animar',
        wave: 'Saludar',
      },
      name: 'Estadio',
      phases: {
        'first-half': 'Primer tiempo',
        'full-time': 'Final del partido',
        'half-time': 'Descanso',
        'pre-match': 'Antes del partido',
        'second-half': 'Segundo tiempo',
      },
      roles: {
        announcer: {
          description: 'Comenta y dirige la sala del partido.',
          label: 'Comentarista',
        },
        fan: {
          description: 'Apoya al equipo.',
          label: 'Hincha',
        },
        steward: {
          description: 'Mantiene el orden en las gradas.',
          label: 'Acomodador',
        },
        vip: {
          description: 'Asientos de palco.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Equipo visitante',
        homeTeam: 'Equipo local',
      },
      tagline: 'Ruge con la multitud',
      zones: {
        'pitch-side': 'A pie de campo',
        stands: 'Gradas',
        'vip-box': 'Palco VIP',
      },
      here: 'en el estadio',
      spot: 'en las gradas',
    },
    'wedding-registry-office': {
      description: 'Un espacio de ceremonias con oficiante, pareja, testigos e invitados.',
      interactions: {
        applaud: 'Aplaudir',
        'exchange-rings': 'Intercambiar anillos',
        pronounce: 'Declarar',
        'throw-confetti': 'Confeti',
        wave: 'Saludar',
      },
      name: 'Registro civil de bodas',
      phases: {
        celebration: 'Celebración',
        ceremony: 'Ceremonia',
        ended: 'Terminado',
        signing: 'Firma del registro',
        vows: 'Votos',
        waiting: 'Esperando a los invitados',
      },
      roles: {
        guest: {
          description: 'Mira y celebra.',
          label: 'Invitado',
        },
        partner: {
          description: 'Una de las dos personas que se casan.',
          label: 'Pareja',
        },
        registrar: {
          description: 'Oficia la ceremonia y dirige la sala.',
          label: 'Oficial del registro civil',
        },
        witness: {
          description: 'Firma el registro.',
          label: 'Testigo',
        },
      },
      settings: {
        ceremonyStyle: 'Estilo de la ceremonia',
        coupleNames: 'Nombres de la pareja',
      },
      tagline: 'Di «Sí, acepto» ante todos',
      zones: {
        'ceremony-table': 'Mesa de la ceremonia',
        'guest-seating': 'Asientos de invitados',
      },
      here: 'en el registro civil',
      spot: 'en la sala del registro',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'No puedes elegirte a ti mismo.',
    cooldown: '{{label}} necesita un momento de espera.',
    interaction: '{{name}} no tiene la interacción "{{interactionId}}".',
    needsTarget: '{{label}} necesita un destinatario.',
    onlyAvailable: '{{label}} solo está disponible en: {{zones}}.',
  },
  category: {
    ceremony: 'Ceremonia',
    civic: 'Cívico',
    entertainment: 'Entretenimiento',
    dining: 'Comida',
    social: 'Social',
    outdoor: 'Aire libre',
    sports: 'Deportes',
    custom: 'Personalizado',
  },
} as const;
