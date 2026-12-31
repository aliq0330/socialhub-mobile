export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} já está no limite.',
    cannotAssignRoles: '{{label}} não pode atribuir papéis.',
    cannotChangeOwnRole: 'Você não pode mudar o próprio papel.',
    cannotGrantRoleAboveOwn: 'Você não pode dar um papel acima do seu.',
    doesOutrank: '{{label}} não está acima de {{label2}}.',
    hostRoleOnlyTransferred: 'O papel de anfitrião só pode ser transferido.',
    participantUnknownRole: 'O participante tem um papel desconhecido.',
    role: '{{name}} não tem o papel "{{newRoleId}}".',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'Todas as salas estão cheias ou trancadas',
  },
  config: {
    longerThanCharacters: '"{{key}}" tem mais de {{maxLength}} caracteres.',
    mustBetween: '"{{key}}" deve estar entre {{min}} e {{max}}.',
    mustNumber: '"{{key}}" deve ser um número.',
    mustOne: '"{{key}}" deve ser um de: {{value}}.',
    mustText: '"{{key}}" deve ser texto.',
    mustTrueFalse: '"{{key}}" deve ser verdadeiro ou falso.',
  },
  createCustomVenue: {
    mainArea: 'Área principal',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Qualquer pessoa que entre.',
        label: 'Convidado',
      },
      host: {
        description: 'Comanda a sala.',
        label: 'Anfitrião',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'Você foi silenciado.',
    onlyDoDuringPhase: 'Só {{roles}} pode fazer isso nesta fase.',
    roleCannotDo: '{{role}} não pode fazer isso.',
    yourRoleCannotDo: 'Seu papel não pode fazer isso.',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'Essa sala não existe mais.',
    unknownVenue: 'Lugar desconhecido "{{venueTypeId}}".',
    venueUnavailable: 'Este lugar está indisponível.',
  },
  registry: {
    installed: 'Não instalado',
    needsModule: 'Precisa do módulo {{value}}',
    turnedOff: 'Desativado',
    venueAlreadyRegistered: 'O lugar "{{id}}" já está registrado.',
    venueRegistered: 'O lugar "{{id}}" não está registrado.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'A capacidade de {{name}} deve ser um número inteiro de {{min}} a {{max}}.',
    roomTitleMust1Characters: 'O título da sala deve ter de 1 a {{MAX_TITLE_LENGTH}} caracteres.',
    setting: '{{name}} não tem a configuração "{{key}}".',
    unknownVisibility: 'Visibilidade desconhecida "{{visibility}}".',
  },
  room: {
    alreadyItsLimit: '{{label}} já está no limite.',
    alreadyRoom: 'Você já está nesta sala.',
    assignedSomeoneRoom: '{{label}} precisa ser atribuído por alguém da sala.',
    cannotGo: 'Não dá para ir de "{{phaseValue}}" para "{{phaseId}}".',
    cannotModerateYourself: 'Você não pode moderar a si mesmo.',
    chooseSomeoneElseRoom: 'Escolha outra pessoa da sala.',
    full: '{{label}} está cheio.',
    hostRole: '{{name}} não tem o papel de anfitrião "{{hostRole}}".',
    needsLeast: '{{label}} precisa de pelo menos {{min}} {{label2}}.',
    onlyHostCloseRoom: 'Só o anfitrião pode fechar a sala.',
    onlyHostTransferHostRole: 'Só o anfitrião pode transferir o papel de anfitrião.',
    onlyModeratePeopleRankedBelow: 'Você só pode moderar pessoas abaixo de você.',
    personBanned: 'Essa pessoa não está banida.',
    personRoom: 'Essa pessoa não está nesta sala.',
    phases: '{{name}} não tem fases.',
    role: '{{name}} não tem o papel "{{roleId}}".',
    roleCannotEnter: 'Seu papel não pode entrar em {{label}}.',
    roomAlreadyClosed: 'Esta sala já está fechada.',
    roomFull: 'Esta sala está cheia.',
    roomLocked: 'Esta sala está trancada.',
    unknownPhase: 'Fase desconhecida "{{phaseId}}".',
    zone: '{{name}} não tem a zona "{{requested}}".',
  },
  types: {
    beach: {
      description: 'Areia, beira-mar e um bar de praia.',
      interactions: {
        cheer: 'Torcer',
        wave: 'Acenar',
      },
      name: 'Praia',
      roles: {
        organizer: {
          description: 'Organiza o dia de praia.',
          label: 'Organizador',
        },
        visitor: {
          description: 'Tomando sol.',
          label: 'Visitante',
        },
      },
      tagline: 'Pés na areia',
      zones: {
        'beach-bar': 'Bar da praia',
        sand: 'Areia',
        shore: 'Beira-mar',
      },
      here: 'na praia',
      spot: 'na areia',
    },
    cafe: {
      description: 'Um lugar aconchegante para conversar: balcão, mesas e varanda.',
      interactions: {
        cheers: 'Saúde',
        wave: 'Acenar',
      },
      name: 'Café',
      roles: {
        owner: {
          description: 'Cuida do café.',
          label: 'Dono',
        },
        regular: {
          description: 'Veio conversar.',
          label: 'Frequentador',
        },
      },
      settings: {
        ambience: 'Ambiente',
        topic: 'Assunto da mesa',
      },
      tagline: 'Sente-se e fique um pouco',
      zones: {
        counter: 'Balcão',
        tables: 'Mesas',
        terrace: 'Terraço',
      },
      here: 'no café',
      spot: 'em uma mesa',
    },
    'cinema-hall': {
      description: 'Assistam juntos: poltronas, tela, cabine de projeção e chat em grupo.',
      interactions: {
        clap: 'Palmas',
        laugh: 'Rir',
        'pass-popcorn': 'Passar a pipoca',
      },
      name: 'Sala de cinema',
      phases: {
        ended: 'Créditos',
        intermission: 'Intervalo',
        lobby: 'Saguão',
        paused: 'Pausado',
        playing: 'Em exibição',
        previews: 'Trailers',
      },
      roles: {
        operator: {
          description: 'Controla a sessão.',
          label: 'Projecionista',
        },
        viewer: {
          description: 'Senta e assiste.',
          label: 'Espectador',
        },
      },
      settings: {
        allowChatDuringMovie: 'Permitir chat durante o filme',
        movieTitle: 'Título do filme',
      },
      tagline: 'Noite de cinema, juntos',
      zones: {
        booth: 'Cabine de projeção',
        'front-row': 'Primeira fila',
        seats: 'Poltronas',
      },
      here: 'no cinema',
      spot: 'na sala de exibição',
    },
    'concert-arena': {
      description: 'Uma grande casa de música ao vivo com palco, DJs, área VIP e pista de dança.',
      interactions: {
        cheer: 'Torcer',
        dance: 'Dançar',
        'drop-beat': 'Soltar a batida',
        wave: 'Acenar',
      },
      name: 'Arena de shows',
      phases: {
        'doors-open': 'Portas abertas',
        ended: 'Fim do show',
        intermission: 'Intervalo',
        live: 'Ao vivo',
      },
      roles: {
        audience: {
          description: 'Curte o show.',
          label: 'Plateia',
        },
        dj: {
          description: 'Se apresenta no palco.',
          label: 'DJ',
        },
        organizer: {
          description: 'Comanda o show.',
          label: 'Organizador',
        },
        vip: {
          description: 'Acesso à área VIP.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Gênero',
        vipAreaOpen: 'Área VIP aberta',
      },
      tagline: 'Sinta o grave com milhares',
      zones: {
        'dance-floor': 'Pista de dança',
        stage: 'Palco',
        'vip-area': 'Área VIP',
      },
      here: 'na arena de shows',
      spot: 'perto do palco',
    },
    courtroom: {
      description: 'Uma sala para julgamentos simulados com juiz, advogados, participantes e plateia.',
      interactions: {
        gavel: 'Martelo',
        objection: 'Protesto!',
        'raise-hand': 'Levantar a mão',
      },
      name: 'Tribunal',
      phases: {
        adjourned: 'Adiado',
        'in-session': 'Em sessão',
        'pre-session': 'Antes da sessão',
        recess: 'Recesso',
        verdict: 'Veredito',
      },
      roles: {
        audience: {
          description: 'Assiste da galeria.',
          label: 'Plateia',
        },
        judge: {
          description: 'Preside a sessão.',
          label: 'Juiz',
        },
        lawyer: {
          description: 'Defende um lado.',
          label: 'Advogado',
        },
        participant: {
          description: 'Réu, autor ou testemunha.',
          label: 'Participante',
        },
      },
      settings: {
        caseTitle: 'Título do caso',
        publicGallery: 'Abrir a galeria ao público',
      },
      tagline: 'Ordem no tribunal',
      zones: {
        bench: 'Mesa do juiz',
        'counsel-tables': 'Mesas dos advogados',
        gallery: 'Galeria do público',
        'participant-area': 'Área dos participantes',
      },
      here: 'no tribunal',
      spot: 'na sala do tribunal',
    },
    festival: {
      description: 'Palco principal, food trucks e gramado para relaxar.',
      interactions: {
        cheer: 'Torcer',
        wave: 'Acenar',
      },
      name: 'Área do festival',
      roles: {
        attendee: {
          description: 'No meio da multidão.',
          label: 'Participante',
        },
        organizer: {
          description: 'Comanda o festival.',
          label: 'Organizador',
        },
      },
      tagline: 'Três palcos, um só público',
      zones: {
        'chill-lawn': 'Gramado de descanso',
        crowd: 'Multidão',
        'food-trucks': 'Food trucks',
        'main-stage': 'Palco principal',
      },
      here: 'no festival',
      spot: 'na área do festival',
    },
    'game-arcade': {
      description: 'Máquinas, balcão de prêmios e área de torneios.',
      interactions: {
        cheer: 'Torcer',
        wave: 'Acenar',
      },
      name: 'Fliperama',
      roles: {
        organizer: {
          description: 'Comanda a noite de jogos.',
          label: 'Organizador',
        },
        player: {
          description: 'Veio jogar.',
          label: 'Jogador',
        },
      },
      tagline: 'Coloque a ficha, ache um rival',
      zones: {
        cabinets: 'Máquinas',
        lounge: 'Área de descanso',
        tournament: 'Área de torneio',
      },
      here: 'no fliperama',
      spot: 'nas máquinas',
    },
    home: {
      description: 'Seu próprio espaço: sala, cozinha e varanda.',
      interactions: {
        cheer: 'Torcer',
        wave: 'Acenar',
      },
      name: 'Casa',
      roles: {
        guest: {
          description: 'De visita.',
          label: 'Convidado',
        },
        owner: {
          description: 'Mora aqui.',
          label: 'Dono',
        },
      },
      tagline: 'Convide pessoas para casa',
      zones: {
        balcony: 'Varanda',
        kitchen: 'Cozinha',
        'living-room': 'Sala de estar',
      },
      here: 'em casa',
      spot: 'na sala de estar',
    },
    'hotel-lobby': {
      description: 'Saguão, lounge e terraço na cobertura.',
      interactions: {
        cheer: 'Torcer',
        wave: 'Acenar',
      },
      name: 'Hotel',
      roles: {
        concierge: {
          description: 'Cuida do hotel.',
          label: 'Concierge',
        },
        guest: {
          description: 'Hospedado por uns dias.',
          label: 'Convidado',
        },
      },
      tagline: 'Hospede-se com amigos',
      zones: {
        lobby: 'Saguão',
        lounge: 'Lounge',
        rooftop: 'Cobertura',
      },
      here: 'no hotel',
      spot: 'no saguão',
    },
    nightclub: {
      description: 'Pista de dança, cabine de DJ, bar e lounge VIP, com seguranças que mantêm o clima bom.',
      interactions: {
        dance: 'Dançar',
        toast: 'Brindar',
        wave: 'Acenar',
      },
      name: 'Boate',
      roles: {
        bouncer: {
          description: 'Mantém o lugar seguro.',
          label: 'Segurança',
        },
        dj: {
          description: 'Toca a música.',
          label: 'DJ',
        },
        guest: {
          description: 'Curtindo a noite.',
          label: 'Convidado',
        },
        owner: {
          description: 'Comanda a boate.',
          label: 'Dono',
        },
        vip: {
          description: 'Acesso ao lounge.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Traje',
        musicStyle: 'Estilo de música',
      },
      tagline: 'A noite é uma criança',
      zones: {
        bar: 'Bar',
        'dance-floor': 'Pista de dança',
        'dj-booth': 'Cabine de DJ',
        'vip-lounge': 'Lounge VIP',
      },
      here: 'na boate',
      spot: 'na pista de dança',
    },
    park: {
      description: 'Ponto de encontro ao ar livre: gramado, lago e pavilhão.',
      interactions: {
        cheer: 'Torcer',
        'high-five': 'Toca aqui',
        wave: 'Acenar',
      },
      name: 'Parque',
      roles: {
        organizer: {
          description: 'Organiza o encontro.',
          label: 'Organizador',
        },
        visitor: {
          description: 'Passeando.',
          label: 'Visitante',
        },
      },
      settings: {
        weather: 'Clima',
      },
      tagline: 'Ar fresco, boa companhia',
      zones: {
        lawn: 'Gramado',
        pavilion: 'Pavilhão',
        pond: 'Lago',
      },
      here: 'no parque',
      spot: 'na grama',
    },
    restaurant: {
      description: 'Jantem juntos: salão, bar e sala privativa.',
      interactions: {
        'raise-glass': 'Erguer a taça',
        wave: 'Acenar',
      },
      name: 'Restaurante',
      roles: {
        guest: {
          description: 'Veio comer e conversar.',
          label: 'Convidado',
        },
        host: {
          description: 'Acomoda e cuida dos convidados.',
          label: 'Maître',
        },
        waiter: {
          description: 'Serve as mesas.',
          label: 'Garçom',
        },
      },
      settings: {
        cuisine: 'Culinária',
      },
      tagline: 'Uma mesa para todos',
      zones: {
        bar: 'Bar',
        'dining-hall': 'Salão',
        'private-room': 'Sala privativa',
      },
      here: 'no restaurante',
      spot: 'em uma mesa',
    },
    'shopping-mall': {
      description: 'Um átrio iluminado com lojas, praça de alimentação e bancos.',
      interactions: {
        cheer: 'Torcer',
        wave: 'Acenar',
      },
      name: 'Shopping',
      roles: {
        host: {
          description: 'Comanda o encontro.',
          label: 'Anfitrião',
        },
        shopper: {
          description: 'Só olhando.',
          label: 'Comprador',
        },
      },
      tagline: 'Passeie, olhe vitrines, encontre amigos',
      zones: {
        atrium: 'Átrio',
        benches: 'Bancos',
        'food-court': 'Praça de alimentação',
      },
      here: 'no shopping',
      spot: 'olhando as vitrines',
    },
    stadium: {
      description: 'Clima de dia de jogo com arquibancadas, camarote VIP e comentarista.',
      interactions: {
        chant: 'Cantar o grito',
        cheer: 'Torcer',
        wave: 'Acenar',
      },
      name: 'Estádio',
      phases: {
        'first-half': 'Primeiro tempo',
        'full-time': 'Fim de jogo',
        'half-time': 'Intervalo',
        'pre-match': 'Pré-jogo',
        'second-half': 'Segundo tempo',
      },
      roles: {
        announcer: {
          description: 'Comenta e comanda a sala do jogo.',
          label: 'Narrador',
        },
        fan: {
          description: 'Torce pelo time.',
          label: 'Torcedor',
        },
        steward: {
          description: 'Mantém a ordem na arquibancada.',
          label: 'Fiscal',
        },
        vip: {
          description: 'Lugares no camarote.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Time visitante',
        homeTeam: 'Time da casa',
      },
      tagline: 'Vibre com a torcida',
      zones: {
        'pitch-side': 'Beira do campo',
        stands: 'Arquibancadas',
        'vip-box': 'Camarote VIP',
      },
      here: 'no estádio',
      spot: 'na arquibancada',
    },
    'wedding-registry-office': {
      description: 'Um espaço de cerimônia com celebrante, casal, testemunhas e convidados.',
      interactions: {
        applaud: 'Aplaudir',
        'exchange-rings': 'Trocar alianças',
        pronounce: 'Declarar',
        'throw-confetti': 'Confete',
        wave: 'Acenar',
      },
      name: 'Cartório de casamentos',
      phases: {
        celebration: 'Comemoração',
        ceremony: 'Cerimônia',
        ended: 'Encerrado',
        signing: 'Assinatura do registro',
        vows: 'Votos',
        waiting: 'Esperando os convidados',
      },
      roles: {
        guest: {
          description: 'Assiste e comemora.',
          label: 'Convidado',
        },
        partner: {
          description: 'Uma das duas pessoas que se casam.',
          label: 'Par',
        },
        registrar: {
          description: 'Celebra a cerimônia e comanda a sala.',
          label: 'Oficial de casamento',
        },
        witness: {
          description: 'Assina o registro.',
          label: 'Testemunha',
        },
      },
      settings: {
        ceremonyStyle: 'Estilo da cerimônia',
        coupleNames: 'Nomes do casal',
      },
      tagline: 'Diga "Aceito" diante de todos',
      zones: {
        'ceremony-table': 'Mesa da cerimônia',
        'guest-seating': 'Lugares dos convidados',
      },
      here: 'no cartório',
      spot: 'no salão do cartório',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'Você não pode escolher a si mesmo.',
    cooldown: '{{label}} precisa de um tempo de espera.',
    interaction: '{{name}} não tem a interação "{{interactionId}}".',
    needsTarget: '{{label}} precisa de um alvo.',
    onlyAvailable: '{{label}} só está disponível em: {{zones}}.',
  },
  category: {
    ceremony: 'Cerimônia',
    civic: 'Cívico',
    entertainment: 'Entretenimento',
    dining: 'Comida',
    social: 'Social',
    outdoor: 'Ar livre',
    sports: 'Esportes',
    custom: 'Personalizado',
  },
} as const;
