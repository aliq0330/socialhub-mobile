export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} est déjà au maximum.',
    cannotAssignRoles: '{{label}} ne peut pas donner de rôles.',
    cannotChangeOwnRole: 'Tu ne peux pas changer ton propre rôle.',
    cannotGrantRoleAboveOwn: 'Tu ne peux pas donner un rôle plus haut que le tien.',
    doesOutrank: '{{label}} n’est pas au-dessus de {{label2}}.',
    hostRoleOnlyTransferred: 'Le rôle d’hôte ne peut qu’être transmis.',
    participantUnknownRole: 'Un participant a un rôle inconnu.',
    role: '{{name}} n’a pas de rôle « {{newRoleId}} ».',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'Tous les salons sont pleins ou verrouillés',
  },
  config: {
    longerThanCharacters: '« {{key}} » dépasse {{maxLength}} caractères.',
    mustBetween: '« {{key}} » doit être entre {{min}} et {{max}}.',
    mustNumber: '« {{key}} » doit être un nombre.',
    mustOne: '« {{key}} » doit être l’un de : {{value}}.',
    mustText: '« {{key}} » doit être du texte.',
    mustTrueFalse: '« {{key}} » doit être vrai ou faux.',
  },
  createCustomVenue: {
    mainArea: 'Zone principale',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Toute personne qui entre.',
        label: 'Invité',
      },
      host: {
        description: 'Dirige le salon.',
        label: 'Hôte',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'On t’a coupé la parole.',
    onlyDoDuringPhase: 'Pendant cette phase, seuls {{roles}} peuvent le faire.',
    roleCannotDo: '{{role}} ne peut pas faire ça.',
    yourRoleCannotDo: 'Ton rôle ne le permet pas.',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'Ce salon n’existe plus.',
    unknownVenue: 'Lieu inconnu « {{venueTypeId}} ».',
    venueUnavailable: 'Ce lieu est indisponible.',
  },
  registry: {
    installed: 'Non installé',
    needsModule: 'Demande le module {{value}}',
    turnedOff: 'Désactivé',
    venueAlreadyRegistered: 'Le lieu « {{id}} » existe déjà.',
    venueRegistered: 'Le lieu « {{id}} » n’existe pas.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'La capacité de {{name}} est un nombre entier de {{min}} à {{max}}.',
    roomTitleMust1Characters: 'Le titre du salon a de 1 à {{MAX_TITLE_LENGTH}} caractères.',
    setting: '{{name}} n’a pas de réglage « {{key}} ».',
    unknownVisibility: 'Visibilité inconnue « {{visibility}} ».',
  },
  room: {
    alreadyItsLimit: '{{label}} est déjà au maximum.',
    alreadyRoom: 'Tu es déjà dans ce salon.',
    assignedSomeoneRoom: '{{label}} doit être donné par quelqu’un du salon.',
    cannotGo: 'Impossible d’aller de « {{phaseValue}} » à « {{phaseId}} ».',
    cannotModerateYourself: 'Tu ne peux pas te modérer toi-même.',
    chooseSomeoneElseRoom: 'Choisis quelqu’un d’autre dans le salon.',
    full: '{{label}} est complet.',
    hostRole: '{{name}} n’a pas de rôle d’hôte « {{hostRole}} ».',
    needsLeast: '{{label}} demande au moins {{min}} {{label2}}.',
    onlyHostCloseRoom: 'Seul l’hôte peut fermer le salon.',
    onlyHostTransferHostRole: 'Seul l’hôte peut transmettre son rôle.',
    onlyModeratePeopleRankedBelow: 'Tu ne modères que les personnes d’un rang inférieur.',
    personBanned: 'Cette personne n’est pas bannie.',
    personRoom: 'Cette personne n’est pas dans ce salon.',
    phases: '{{name}} n’a pas de phases.',
    role: '{{name}} n’a pas de rôle « {{roleId}} ».',
    roleCannotEnter: 'Ton rôle ne peut pas entrer ici : {{label}}.',
    roomAlreadyClosed: 'Ce salon est déjà fermé.',
    roomFull: 'Ce salon est plein.',
    roomLocked: 'Ce salon est verrouillé.',
    unknownPhase: 'Phase inconnue « {{phaseId}} ».',
    zone: '{{name}} n’a pas de zone « {{requested}} ».',
  },
  types: {
    beach: {
      description: 'Du sable, un rivage et un bar de plage.',
      interactions: {
        cheer: 'Encourager',
        wave: 'Saluer',
      },
      name: 'Plage',
      roles: {
        organizer: {
          description: 'Organise la journée à la plage.',
          label: 'Organisateur',
        },
        visitor: {
          description: 'Profite du soleil.',
          label: 'Visiteur',
        },
      },
      tagline: 'Les pieds dans le sable',
      zones: {
        'beach-bar': 'Bar de plage',
        sand: 'Sable',
        shore: 'Rivage',
      },
      here: 'à la plage',
      spot: 'sur le sable',
    },
    cafe: {
      description: 'Un coin cosy pour papoter : comptoir, tables et terrasse.',
      interactions: {
        cheers: 'Santé',
        wave: 'Saluer',
      },
      name: 'Café',
      roles: {
        owner: {
          description: 'S’occupe du café.',
          label: 'Propriétaire',
        },
        regular: {
          description: 'Là pour papoter.',
          label: 'Habitué',
        },
      },
      settings: {
        ambience: 'Ambiance',
        topic: 'Sujet de la table',
      },
      tagline: 'Prends une place et reste un peu',
      zones: {
        counter: 'Comptoir',
        tables: 'Tables',
        terrace: 'Terrasse',
      },
      here: 'au café',
      spot: 'à une table',
    },
    'cinema-hall': {
      description: 'Regardez ensemble : fauteuils, écran, cabine de projection et chat de groupe.',
      interactions: {
        clap: 'Applaudir',
        laugh: 'Rire',
        'pass-popcorn': 'Passer le pop-corn',
      },
      name: 'Cinéma',
      phases: {
        ended: 'Générique',
        intermission: 'Entracte',
        lobby: 'Hall',
        paused: 'En pause',
        playing: 'À l’écran',
        previews: 'Bandes-annonces',
      },
      roles: {
        operator: {
          description: 'Dirige la séance.',
          label: 'Projectionniste',
        },
        viewer: {
          description: 'S’assoit et regarde.',
          label: 'Spectateur',
        },
      },
      settings: {
        allowChatDuringMovie: 'Autoriser le chat pendant le film',
        movieTitle: 'Titre du film',
      },
      tagline: 'Soirée ciné, ensemble',
      zones: {
        booth: 'Cabine de projection',
        'front-row': 'Premier rang',
        seats: 'Fauteuils',
      },
      here: 'au cinéma',
      spot: 'dans la salle',
    },
    'concert-arena': {
      description: 'Une grande salle de concert avec scène, DJ, espace VIP et piste de danse.',
      interactions: {
        cheer: 'Encourager',
        dance: 'Danser',
        'drop-beat': 'Lâcher la basse',
        wave: 'Saluer',
      },
      name: 'Salle de concert',
      phases: {
        'doors-open': 'Ouverture des portes',
        ended: 'Spectacle terminé',
        intermission: 'Entracte',
        live: 'En direct',
      },
      roles: {
        audience: {
          description: 'Profite du spectacle.',
          label: 'Public',
        },
        dj: {
          description: 'Joue sur scène.',
          label: 'DJ',
        },
        organizer: {
          description: 'Dirige le spectacle.',
          label: 'Organisateur',
        },
        vip: {
          description: 'Accès à l’espace VIP.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Genre',
        vipAreaOpen: 'Espace VIP ouvert',
      },
      tagline: 'Sens les basses avec des milliers d’autres',
      zones: {
        'dance-floor': 'Piste de danse',
        stage: 'Scène',
        'vip-area': 'Espace VIP',
      },
      here: 'à la salle de concert',
      spot: 'près de la scène',
    },
    courtroom: {
      description: 'Un tribunal de procès fictif avec juge, avocats, participants et public.',
      interactions: {
        gavel: 'Marteau',
        objection: 'Objection !',
        'raise-hand': 'Lever la main',
      },
      name: 'Tribunal',
      phases: {
        adjourned: 'Séance levée',
        'in-session': 'En séance',
        'pre-session': 'Avant la séance',
        recess: 'Suspension',
        verdict: 'Verdict',
      },
      roles: {
        audience: {
          description: 'Regarde depuis le public.',
          label: 'Public',
        },
        judge: {
          description: 'Préside la séance.',
          label: 'Juge',
        },
        lawyer: {
          description: 'Plaide pour un camp.',
          label: 'Avocat',
        },
        participant: {
          description: 'Accusé, plaignant ou témoin.',
          label: 'Participant',
        },
      },
      settings: {
        caseTitle: 'Titre de l’affaire',
        publicGallery: 'Ouvrir au public',
      },
      tagline: 'Silence dans la salle',
      zones: {
        bench: 'Banc du juge',
        'counsel-tables': 'Tables des avocats',
        gallery: 'Places du public',
        'participant-area': 'Espace des participants',
      },
      here: 'au tribunal',
      spot: 'dans la salle d’audience',
    },
    festival: {
      description: 'Grande scène, food trucks et pelouse pour se détendre.',
      interactions: {
        cheer: 'Encourager',
        wave: 'Saluer',
      },
      name: 'Festival',
      roles: {
        attendee: {
          description: 'Dans la foule.',
          label: 'Festivalier',
        },
        organizer: {
          description: 'Dirige le festival.',
          label: 'Organisateur',
        },
      },
      tagline: 'Trois scènes, une seule foule',
      zones: {
        'chill-lawn': 'Pelouse détente',
        crowd: 'Foule',
        'food-trucks': 'Food trucks',
        'main-stage': 'Grande scène',
      },
      here: 'au festival',
      spot: 'sur le site du festival',
    },
    'game-arcade': {
      description: 'Bornes, comptoir à prix et espace tournoi.',
      interactions: {
        cheer: 'Encourager',
        wave: 'Saluer',
      },
      name: 'Salle d’arcade',
      roles: {
        organizer: {
          description: 'Anime la soirée arcade.',
          label: 'Organisateur',
        },
        player: {
          description: 'Là pour jouer.',
          label: 'Joueur',
        },
      },
      tagline: 'Mets une pièce, trouve un rival',
      zones: {
        cabinets: 'Bornes',
        lounge: 'Coin détente',
        tournament: 'Espace tournoi',
      },
      here: 'à la salle d’arcade',
      spot: 'devant les bornes',
    },
    home: {
      description: 'Ton chez-toi : salon, cuisine et balcon.',
      interactions: {
        cheer: 'Encourager',
        wave: 'Saluer',
      },
      name: 'Maison',
      roles: {
        guest: {
          description: 'Est invité.',
          label: 'Invité',
        },
        owner: {
          description: 'Habite ici.',
          label: 'Propriétaire',
        },
      },
      tagline: 'Invite du monde',
      zones: {
        balcony: 'Balcon',
        kitchen: 'Cuisine',
        'living-room': 'Salon',
      },
      here: 'à la maison',
      spot: 'dans le salon',
    },
    'hotel-lobby': {
      description: 'Un hall, un salon et un toit-terrasse.',
      interactions: {
        cheer: 'Encourager',
        wave: 'Saluer',
      },
      name: 'Hôtel',
      roles: {
        concierge: {
          description: 'S’occupe de l’hôtel.',
          label: 'Concierge',
        },
        guest: {
          description: 'Reste un moment.',
          label: 'Invité',
        },
      },
      tagline: 'Prends une chambre avec tes amis',
      zones: {
        lobby: 'Hall',
        lounge: 'Salon',
        rooftop: 'Toit-terrasse',
      },
      here: 'à l’hôtel',
      spot: 'dans le hall',
    },
    nightclub: {
      description: 'Piste de danse, cabine DJ, bar et salon VIP, avec des videurs pour garder l’ambiance.',
      interactions: {
        dance: 'Danser',
        toast: 'Trinquer',
        wave: 'Saluer',
      },
      name: 'Boîte de nuit',
      roles: {
        bouncer: {
          description: 'Veille à la sécurité.',
          label: 'Videur',
        },
        dj: {
          description: 'Passe la musique.',
          label: 'DJ',
        },
        guest: {
          description: 'De sortie ce soir.',
          label: 'Invité',
        },
        owner: {
          description: 'Dirige la boîte.',
          label: 'Propriétaire',
        },
        vip: {
          description: 'Accès au salon.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Tenue exigée',
        musicStyle: 'Style de musique',
      },
      tagline: 'La nuit ne fait que commencer',
      zones: {
        bar: 'Bar',
        'dance-floor': 'Piste de danse',
        'dj-booth': 'Cabine DJ',
        'vip-lounge': 'Salon VIP',
      },
      here: 'en boîte de nuit',
      spot: 'sur la piste de danse',
    },
    park: {
      description: 'En plein air : pelouse, étang et pavillon.',
      interactions: {
        cheer: 'Encourager',
        'high-five': 'Tope là',
        wave: 'Saluer',
      },
      name: 'Parc',
      roles: {
        organizer: {
          description: 'Organise la rencontre.',
          label: 'Organisateur',
        },
        visitor: {
          description: 'Se balade.',
          label: 'Visiteur',
        },
      },
      settings: {
        weather: 'Météo',
      },
      tagline: 'Air frais, bonne compagnie',
      zones: {
        lawn: 'Pelouse',
        pavilion: 'Pavillon',
        pond: 'Étang',
      },
      here: 'au parc',
      spot: 'dans l’herbe',
    },
    restaurant: {
      description: 'Dînez ensemble : grande salle, bar et salon privé.',
      interactions: {
        'raise-glass': 'Lever son verre',
        wave: 'Saluer',
      },
      name: 'Restaurant',
      roles: {
        guest: {
          description: 'Là pour manger et discuter.',
          label: 'Invité',
        },
        host: {
          description: 'Accueille et place les clients.',
          label: 'Maître d’hôtel',
        },
        waiter: {
          description: 'Sert les tables.',
          label: 'Serveur',
        },
      },
      settings: {
        cuisine: 'Cuisine',
      },
      tagline: 'Une table pour chacun',
      zones: {
        bar: 'Bar',
        'dining-hall': 'Salle à manger',
        'private-room': 'Salon privé',
      },
      here: 'au restaurant',
      spot: 'à une table',
    },
    'shopping-mall': {
      description: 'Un atrium lumineux avec boutiques, restauration et bancs.',
      interactions: {
        cheer: 'Encourager',
        wave: 'Saluer',
      },
      name: 'Centre commercial',
      roles: {
        host: {
          description: 'Organise la rencontre.',
          label: 'Hôte',
        },
        shopper: {
          description: 'Regarde seulement.',
          label: 'Client',
        },
      },
      tagline: 'Flâne, regarde les vitrines, retrouve du monde',
      zones: {
        atrium: 'Atrium',
        benches: 'Bancs',
        'food-court': 'Restauration',
      },
      here: 'au centre commercial',
      spot: 'devant les vitrines',
    },
    stadium: {
      description: 'Ambiance de match avec tribunes, loge VIP et commentateur.',
      interactions: {
        chant: 'Chanter',
        cheer: 'Encourager',
        wave: 'Saluer',
      },
      name: 'Stade',
      phases: {
        'first-half': 'Première mi-temps',
        'full-time': 'Fin du match',
        'half-time': 'Mi-temps',
        'pre-match': 'Avant-match',
        'second-half': 'Seconde mi-temps',
      },
      roles: {
        announcer: {
          description: 'Commente et anime le salon du match.',
          label: 'Commentateur',
        },
        fan: {
          description: 'Soutient l’équipe.',
          label: 'Supporter',
        },
        steward: {
          description: 'Garde l’ordre en tribune.',
          label: 'Stadier',
        },
        vip: {
          description: 'Places en loge.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Équipe visiteuse',
        homeTeam: 'Équipe à domicile',
      },
      tagline: 'Rugis avec la foule',
      zones: {
        'pitch-side': 'Bord du terrain',
        stands: 'Tribunes',
        'vip-box': 'Loge VIP',
      },
      here: 'au stade',
      spot: 'dans les tribunes',
    },
    'wedding-registry-office': {
      description: 'Un lieu de cérémonie avec officier, mariés, témoins et invités.',
      interactions: {
        applaud: 'Applaudir',
        'exchange-rings': 'Échanger les bagues',
        pronounce: 'Déclarer',
        'throw-confetti': 'Confettis',
        wave: 'Saluer',
      },
      name: 'Bureau des mariages',
      phases: {
        celebration: 'Fête',
        ceremony: 'Cérémonie',
        ended: 'Terminé',
        signing: 'Signature du registre',
        vows: 'Vœux',
        waiting: 'En attente des invités',
      },
      roles: {
        guest: {
          description: 'Regarde et fait la fête.',
          label: 'Invité',
        },
        partner: {
          description: 'L’une des deux personnes qui se marient.',
          label: 'Partenaire',
        },
        registrar: {
          description: 'Célèbre la cérémonie et dirige le salon.',
          label: 'Officier de mariage',
        },
        witness: {
          description: 'Signe le registre.',
          label: 'Témoin',
        },
      },
      settings: {
        ceremonyStyle: 'Style de cérémonie',
        coupleNames: 'Noms des mariés',
      },
      tagline: 'Dis « oui » devant tout le monde',
      zones: {
        'ceremony-table': 'Table de cérémonie',
        'guest-seating': 'Places des invités',
      },
      here: 'au bureau des mariages',
      spot: 'dans la salle des mariages',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'Tu ne peux pas te viser toi-même.',
    cooldown: '{{label}} : attends un peu.',
    interaction: '{{name}} n’a pas d’interaction « {{interactionId}} ».',
    needsTarget: '{{label}} demande une cible.',
    onlyAvailable: '{{label}} n’est possible que dans : {{zones}}.',
  },
  category: {
    ceremony: 'Cérémonie',
    civic: 'Public',
    entertainment: 'Divertissement',
    dining: 'Restauration',
    social: 'Social',
    outdoor: 'Plein air',
    sports: 'Sport',
    custom: 'Personnalisé',
  },
} as const;
