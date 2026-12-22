export default {
  availabilityBadge: {
    available: 'Available',
    busy: 'Busy',
    roomsFull: 'Rooms full',
  },
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} is already at its limit.',
    cannotAssignRoles: '{{label}} cannot assign roles.',
    cannotChangeOwnRole: 'You cannot change your own role.',
    cannotGrantRoleAboveOwn: 'You cannot grant a role above your own.',
    doesOutrank: '{{label}} does not outrank {{label2}}.',
    hostRoleOnlyTransferred: 'The host role can only be transferred.',
    participantUnknownRole: 'Participant has an unknown role.',
    role: '{{name}} has no role "{{newRoleId}}".',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'All rooms are full or locked',
  },
  config: {
    longerThanCharacters: '"{{key}}" is longer than {{maxLength}} characters.',
    mustBetween: '"{{key}}" must be between {{min}} and {{max}}.',
    mustNumber: '"{{key}}" must be a number.',
    mustOne: '"{{key}}" must be one of: {{value}}.',
    mustText: '"{{key}}" must be text.',
    mustTrueFalse: '"{{key}}" must be true or false.',
  },
  createCustomVenue: {
    mainArea: 'Main area',
  },
  createRoomForm: {
    capacity: 'Capacity',
    createRoom: 'Create room',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Anyone who joins.',
        label: 'Guest',
      },
      host: {
        description: 'Runs the room.',
        label: 'Host',
      },
    },
  },
  describeEvent: {
    roomClosed: 'The room closed',
  },
  evaluatePermission: {
    beenMuted: 'You have been muted.',
    onlyDoDuringPhase: 'Only {{roles}} can do that during this phase.',
    roleCannotDo: '{{role}} cannot do that.',
    yourRoleCannotDo: 'Your role cannot do that.',
  },
  eventFeed: {
    nothingHappenedYet: 'Nothing has happened yet.',
    roomActivity: 'Room activity',
    someone: 'Someone',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'That room no longer exists.',
    unknownVenue: 'Unknown venue "{{venueTypeId}}".',
    venueUnavailable: 'This venue is unavailable.',
  },
  index: {
    chatModuleAvailable: 'The chat module is not available.',
  },
  interactionPanel: {
    nothingDoWhereTryMoving: 'Nothing to do from where you are. Try moving to another area.',
  },
  mediaRequirement: {
    none: 'none',
    optional: 'optional',
    required: 'required',
  },
  participantList: {
    ban: 'Ban',
    make: 'Make {{label}}',
    mute: 'Mute',
    tapSomeoneRankedBelowChange: 'Tap someone ranked below you to change their role or moderate.',
    unmute: 'Unmute',
    you: '{{displayName}} (you)',
  },
  phasePanel: {
    currentState: 'Current state',
    finalState: 'This is the final state.',
    go: 'Go to: {{label}}',
  },
  registry: {
    installed: 'Not installed',
    needsModule: 'Needs the {{value}} module',
    turnedOff: 'Turned off',
    venueAlreadyRegistered: 'Venue "{{id}}" is already registered.',
    venueRegistered: 'Venue "{{id}}" is not registered.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'Capacity for {{name}} must be a whole number from {{min}} to {{max}}.',
    roomTitleMust1Characters: 'Room title must be 1-{{MAX_TITLE_LENGTH}} characters.',
    setting: '{{name}} has no setting "{{key}}".',
    unknownVisibility: 'Unknown visibility "{{visibility}}".',
  },
  room: {
    alreadyItsLimit: '{{label}} is already at its limit.',
    alreadyRoom: 'You are already in this room.',
    assignedSomeoneRoom: '{{label}} has to be assigned by someone in the room.',
    cannotGo: 'Cannot go from "{{phaseValue}}" to "{{phaseId}}".',
    cannotModerateYourself: 'You cannot moderate yourself.',
    chooseSomeoneElseRoom: 'Choose someone else in the room.',
    full: '{{label}} is full.',
    hostRole: '{{name}} has no host role "{{hostRole}}".',
    needsLeast: '{{label}} needs at least {{min}} {{label2}}.',
    onlyHostCloseRoom: 'Only the host can close the room.',
    onlyHostTransferHostRole: 'Only the host can transfer the host role.',
    onlyModeratePeopleRankedBelow: 'You can only moderate people ranked below you.',
    personBanned: 'That person is not banned.',
    personRoom: 'That person is not in this room.',
    phases: '{{name}} has no phases.',
    role: '{{name}} has no role "{{roleId}}".',
    roleCannotEnter: 'Your role cannot enter {{label}}.',
    roomAlreadyClosed: 'This room is already closed.',
    roomFull: 'This room is full.',
    roomLocked: 'This room is locked.',
    unknownPhase: 'Unknown phase "{{phaseId}}".',
    zone: '{{name}} has no zone "{{requested}}".',
  },
  roomHeader: {
    hosted: ' · hosted by {{displayName}}',
    simulatedRealUsers: 'Simulated · {{simulatedCount}} of {{participantCount}} are not real users',
  },
  roomListItem: {
    here: 'You are here',
    of: '{{title}}, {{participantCount}} of {{capacity}}',
    simulated: ' (simulated)',
  },
  types: {
    beach: {
      description: 'Sand, a shoreline and a beach bar.',
      interactions: {
        cheer: 'Cheer',
        wave: 'Wave',
      },
      name: 'Beach',
      roles: {
        organizer: {
          description: 'Hosts the beach day.',
          label: 'Organizer',
        },
        visitor: {
          description: 'Soaking up the sun.',
          label: 'Visitor',
        },
      },
      tagline: 'Toes in the sand',
      zones: {
        'beach-bar': 'Beach bar',
        sand: 'Sand',
        shore: 'Shoreline',
      },
      here: 'at the beach',
      spot: 'on the sand',
    },
    cafe: {
      description: 'A cosy place for small talk: counter, tables and a terrace.',
      interactions: {
        cheers: 'Cheers',
        wave: 'Wave',
      },
      name: 'Cafe',
      roles: {
        owner: {
          description: 'Looks after the cafe.',
          label: 'Owner',
        },
        regular: {
          description: 'Here for a chat.',
          label: 'Regular',
        },
      },
      settings: {
        ambience: 'Ambience',
        topic: 'Table topic',
      },
      tagline: 'Grab a seat, stay a while',
      zones: {
        counter: 'Counter',
        tables: 'Tables',
        terrace: 'Terrace',
      },
      here: 'at the cafe',
      spot: 'at a table',
    },
    'cinema-hall': {
      description: 'Watch together: seats, a screen, a projection booth and a group chat.',
      interactions: {
        clap: 'Clap',
        laugh: 'Laugh',
        'pass-popcorn': 'Pass popcorn',
      },
      name: 'Cinema Hall',
      phases: {
        ended: 'Credits',
        intermission: 'Intermission',
        lobby: 'Lobby',
        paused: 'Paused',
        playing: 'Now playing',
        previews: 'Previews',
      },
      roles: {
        operator: {
          description: 'Controls the screening.',
          label: 'Projectionist',
        },
        viewer: {
          description: 'Takes a seat and watches.',
          label: 'Viewer',
        },
      },
      settings: {
        allowChatDuringMovie: 'Allow chat during the movie',
        movieTitle: 'Movie title',
      },
      tagline: 'Movie night, together',
      zones: {
        booth: 'Projection booth',
        'front-row': 'Front row',
        seats: 'Seats',
      },
      here: 'at the cinema',
      spot: 'in the screening room',
    },
    'concert-arena': {
      description: 'A big live-music venue with a stage, DJs, a VIP area and a dance floor.',
      interactions: {
        cheer: 'Cheer',
        dance: 'Dance',
        'drop-beat': 'Drop the beat',
        wave: 'Wave',
      },
      name: 'Concert Arena',
      phases: {
        'doors-open': 'Doors open',
        ended: 'Show ended',
        intermission: 'Intermission',
        live: 'Live',
      },
      roles: {
        audience: {
          description: 'Enjoys the show.',
          label: 'Audience',
        },
        dj: {
          description: 'Performs on stage.',
          label: 'DJ',
        },
        organizer: {
          description: 'Runs the show.',
          label: 'Organizer',
        },
        vip: {
          description: 'Access to the VIP area.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Genre',
        vipAreaOpen: 'VIP area open',
      },
      tagline: 'Feel the bass with thousands',
      zones: {
        'dance-floor': 'Dance floor',
        stage: 'Stage',
        'vip-area': 'VIP area',
      },
      here: 'at the concert arena',
      spot: 'by the stage',
    },
    courtroom: {
      description: 'A mock-trial courtroom with a judge, lawyers, participants and a public gallery.',
      interactions: {
        gavel: 'Gavel',
        objection: 'Objection!',
        'raise-hand': 'Raise hand',
      },
      name: 'Courtroom',
      phases: {
        adjourned: 'Adjourned',
        'in-session': 'In session',
        'pre-session': 'Before the session',
        recess: 'Recess',
        verdict: 'Verdict',
      },
      roles: {
        audience: {
          description: 'Watches from the gallery.',
          label: 'Audience',
        },
        judge: {
          description: 'Presides over the session.',
          label: 'Judge',
        },
        lawyer: {
          description: 'Argues for a side.',
          label: 'Lawyer',
        },
        participant: {
          description: 'Defendant, plaintiff or witness.',
          label: 'Participant',
        },
      },
      settings: {
        caseTitle: 'Case title',
        publicGallery: 'Open public gallery',
      },
      tagline: 'Order in the court',
      zones: {
        bench: 'Judge\'s bench',
        'counsel-tables': 'Counsel tables',
        gallery: 'Public gallery',
        'participant-area': 'Participant area',
      },
      here: 'in the courtroom',
      spot: 'in the courtroom',
    },
    festival: {
      description: 'Main stage, food trucks and a chill-out lawn.',
      interactions: {
        cheer: 'Cheer',
        wave: 'Wave',
      },
      name: 'Festival grounds',
      roles: {
        attendee: {
          description: 'In the crowd.',
          label: 'Attendee',
        },
        organizer: {
          description: 'Runs the festival.',
          label: 'Organizer',
        },
      },
      tagline: 'Three stages, one crowd',
      zones: {
        'chill-lawn': 'Chill-out lawn',
        crowd: 'Crowd',
        'food-trucks': 'Food trucks',
        'main-stage': 'Main stage',
      },
      here: 'at the festival',
      spot: 'on the festival grounds',
    },
    'game-arcade': {
      description: 'Cabinets, a prize counter and a tournament floor.',
      interactions: {
        cheer: 'Cheer',
        wave: 'Wave',
      },
      name: 'Game arcade',
      roles: {
        organizer: {
          description: 'Runs the arcade night.',
          label: 'Organizer',
        },
        player: {
          description: 'Here to play.',
          label: 'Player',
        },
      },
      tagline: 'Insert coin, find a rival',
      zones: {
        cabinets: 'Cabinets',
        lounge: 'Lounge',
        tournament: 'Tournament floor',
      },
      here: 'at the arcade',
      spot: 'at the arcade machines',
    },
    home: {
      description: 'Your own living space: a lounge, a kitchen and a balcony.',
      interactions: {
        cheer: 'Cheer',
        wave: 'Wave',
      },
      name: 'Home',
      roles: {
        guest: {
          description: 'Invited over.',
          label: 'Guest',
        },
        owner: {
          description: 'Lives here.',
          label: 'Owner',
        },
      },
      tagline: 'Invite people over',
      zones: {
        balcony: 'Balcony',
        kitchen: 'Kitchen',
        'living-room': 'Living room',
      },
      here: 'at home',
      spot: 'in the living room',
    },
    'hotel-lobby': {
      description: 'A lobby, a lounge and a rooftop terrace.',
      interactions: {
        cheer: 'Cheer',
        wave: 'Wave',
      },
      name: 'Hotel',
      roles: {
        concierge: {
          description: 'Looks after the hotel.',
          label: 'Concierge',
        },
        guest: {
          description: 'Staying a while.',
          label: 'Guest',
        },
      },
      tagline: 'Check in with friends',
      zones: {
        lobby: 'Lobby',
        lounge: 'Lounge',
        rooftop: 'Rooftop',
      },
      here: 'at the hotel',
      spot: 'in the lobby',
    },
    nightclub: {
      description: 'Dance floor, DJ booth, bar and a VIP lounge, with bouncers keeping it friendly.',
      interactions: {
        dance: 'Dance',
        toast: 'Toast',
        wave: 'Wave',
      },
      name: 'Nightclub',
      roles: {
        bouncer: {
          description: 'Keeps the place safe.',
          label: 'Bouncer',
        },
        dj: {
          description: 'Plays the music.',
          label: 'DJ',
        },
        guest: {
          description: 'Out for the night.',
          label: 'Guest',
        },
        owner: {
          description: 'Runs the club.',
          label: 'Owner',
        },
        vip: {
          description: 'Lounge access.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Dress code',
        musicStyle: 'Music style',
      },
      tagline: 'The night is young',
      zones: {
        bar: 'Bar',
        'dance-floor': 'Dance floor',
        'dj-booth': 'DJ booth',
        'vip-lounge': 'VIP lounge',
      },
      here: 'at the nightclub',
      spot: 'on the dance floor',
    },
    park: {
      description: 'Open-air hangout: a lawn, a pond and a pavilion.',
      interactions: {
        cheer: 'Cheer',
        'high-five': 'High five',
        wave: 'Wave',
      },
      name: 'Park',
      roles: {
        organizer: {
          description: 'Hosts the gathering.',
          label: 'Organizer',
        },
        visitor: {
          description: 'Out for a stroll.',
          label: 'Visitor',
        },
      },
      settings: {
        weather: 'Weather',
      },
      tagline: 'Fresh air, good company',
      zones: {
        lawn: 'Lawn',
        pavilion: 'Pavilion',
        pond: 'Pond',
      },
      here: 'in the park',
      spot: 'on the grass',
    },
    restaurant: {
      description: 'Dine together: a dining hall, a bar and a private room.',
      interactions: {
        'raise-glass': 'Raise glass',
        wave: 'Wave',
      },
      name: 'Restaurant',
      roles: {
        guest: {
          description: 'Here to eat and chat.',
          label: 'Guest',
        },
        host: {
          description: 'Seats and looks after guests.',
          label: 'Maitre d\'',
        },
        waiter: {
          description: 'Serves tables.',
          label: 'Waiter',
        },
      },
      settings: {
        cuisine: 'Cuisine',
      },
      tagline: 'A table for everyone',
      zones: {
        bar: 'Bar',
        'dining-hall': 'Dining hall',
        'private-room': 'Private room',
      },
      here: 'at the restaurant',
      spot: 'at a table',
    },
    'shopping-mall': {
      description: 'A bright atrium with shops, a food court and benches.',
      interactions: {
        cheer: 'Cheer',
        wave: 'Wave',
      },
      name: 'Shopping mall',
      roles: {
        host: {
          description: 'Runs the meetup.',
          label: 'Host',
        },
        shopper: {
          description: 'Just browsing.',
          label: 'Shopper',
        },
      },
      tagline: 'Wander, window-shop, meet up',
      zones: {
        atrium: 'Atrium',
        benches: 'Benches',
        'food-court': 'Food court',
      },
      here: 'at the mall',
      spot: 'window shopping',
    },
    stadium: {
      description: 'Match-day atmosphere with stands, a VIP box and a commentator.',
      interactions: {
        chant: 'Chant',
        cheer: 'Cheer',
        wave: 'Wave',
      },
      name: 'Stadium',
      phases: {
        'first-half': 'First half',
        'full-time': 'Full-time',
        'half-time': 'Half-time',
        'pre-match': 'Pre-match',
        'second-half': 'Second half',
      },
      roles: {
        announcer: {
          description: 'Commentates and runs the match room.',
          label: 'Announcer',
        },
        fan: {
          description: 'Supports the team.',
          label: 'Fan',
        },
        steward: {
          description: 'Keeps the stands orderly.',
          label: 'Steward',
        },
        vip: {
          description: 'Box seats.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Away team',
        homeTeam: 'Home team',
      },
      tagline: 'Roar with the crowd',
      zones: {
        'pitch-side': 'Pitch side',
        stands: 'Stands',
        'vip-box': 'VIP box',
      },
      here: 'at the stadium',
      spot: 'in the stands',
    },
    'wedding-registry-office': {
      description: 'A ceremony space with a registrar, a couple, witnesses and guests.',
      interactions: {
        applaud: 'Applaud',
        'exchange-rings': 'Exchange rings',
        pronounce: 'Pronounce',
        'throw-confetti': 'Confetti',
        wave: 'Wave',
      },
      name: 'Wedding Registry Office',
      phases: {
        celebration: 'Celebration',
        ceremony: 'Ceremony',
        ended: 'Ended',
        signing: 'Signing the registry',
        vows: 'Vows',
        waiting: 'Waiting for guests',
      },
      roles: {
        guest: {
          description: 'Watches and celebrates.',
          label: 'Guest',
        },
        partner: {
          description: 'One of the two people getting married.',
          label: 'Partner',
        },
        registrar: {
          description: 'Officiates the ceremony and runs the room.',
          label: 'Marriage registrar',
        },
        witness: {
          description: 'Signs the registry.',
          label: 'Witness',
        },
      },
      settings: {
        ceremonyStyle: 'Ceremony style',
        coupleNames: 'Couple names',
      },
      tagline: 'Say "I do" with everyone watching',
      zones: {
        'ceremony-table': 'Ceremony table',
        'guest-seating': 'Guest seating',
      },
      here: 'at the registry office',
      spot: 'in the registry hall',
    },
  },
  utils: {
    banned: '{{actor}} banned {{target}}',
    ceremony: 'Ceremony',
    civic: 'Civic',
    custom: 'Custom',
    dining: 'Dining',
    entertainment: 'Entertainment',
    joined: '{{actor}} joined',
    left: '{{actor}} left',
    lockedRoom: '{{actor}} locked the room',
    moved: '{{actor}} moved',
    muted: '{{actor}} muted {{target}}',
    newHost: '{{target}} is the new host',
    now: '{{target}} is now {{value}}',
    openedRoom: '{{actor}} opened the room',
    outdoor: 'Outdoor',
    removed: '{{actor}} removed {{target}}',
    social: 'Social',
    sports: 'Sports',
    unbanned: '{{actor}} unbanned {{target}}',
    unlockedRoom: '{{actor}} unlocked the room',
    unmuted: '{{actor}} unmuted {{target}}',
  },
  validateInteraction: {
    cannotTargetYourself: 'You cannot target yourself.',
    cooldown: '{{label}} is on cooldown.',
    interaction: '{{name}} has no "{{interactionId}}" interaction.',
    needsTarget: '{{label}} needs a target.',
    onlyAvailable: '{{label}} is only available in: {{zones}}.',
  },
  venueAbout: {
    areas: 'Areas',
    assigned: 'Assigned',
    max: 'Max {{maxCount}}',
    open: 'Open',
    roles: 'Roles',
    sessionStates: 'Session states',
    stepsHostMovesRoomThrough: 'Steps the host moves the room through',
    whoRoom: 'Who can be in the room',
  },
  venueCard: {
    inRooms: '{{formatted}} in rooms',
    roomsOpen: '{{joinableRooms}} of {{openRooms}} rooms open',
    simulated: 'Simulated',
  },
  venueDetailScreen: {
    firstOpenOneBelow: 'Be the first to open one below.',
    openNow: '{{joinableRooms}} open now',
    people: '{{min}}-{{max}} people',
    placeInstalledBuild: 'This place is not installed in this build.',
    quickJoin: 'Quick join',
    rooms: 'Rooms',
    roomsTheirParticipantsSimulatedBuild: 'Rooms and their participants are simulated in this build. Voice, video and 3D scenes are not implemented yet.',
    settingsSpecificVenue: 'Settings are specific to this venue',
    textChat: 'Text chat',
    venueFound: 'Venue not found',
    voice: 'Voice',
    walkAroundLiveBeta: 'Walk around live (beta)',
  },
  venueRoomScreen: {
    audioVideo3D: 'Audio, video and 3D',
    browsePlaces: 'Browse places',
    closeRoom: 'Close room',
    hereCount: '{{count}} here',
    joinAppearAvatarTakePart: 'Join to appear with your avatar and take part.',
    linkedChannel: 'Linked to a channel in the Chat module ({{channel}}). Sending and reading messages is not implemented yet.',
    liveAudioVideo3DScene: 'Live audio/video and a 3D scene are planned and not part of this build.',
    lockRoom: 'Lock room',
    mayEndedWereRemoved: 'It may have ended, or you were removed.',
    mediaSupport: 'Voice: {{voice}}. Video: {{video}}.',
    move: 'Move to',
    room: 'You are not in this room',
    room2: 'In the room',
    roomClosed: 'This room is closed',
    somethingWentWrong: 'Something went wrong.',
    textChatUnavailableBecauseChat: 'Text chat is unavailable because the Chat module is turned off.',
    unlockRoom: 'Unlock room',
    youAre: 'You are: {{label}}',
  },
  virtualPlacesScreen: {
    enterAvatar: 'Enter with your avatar',
    featuredPlaces: 'Featured places',
    morePlaces: 'More places',
    simulatedRoomsParticipantCountsMultipl: 'Simulated rooms and participant counts. Multiplayer with real people needs the realtime backend, which is not connected yet.',
    venueTypesInstalled: 'No venue types are installed.',
    virtualPlaces: 'No virtual places',
  },
  virtualPlacesSection: {
  },
  zoneTile: {
    people: '{{label}}: {{count}} people',
  },
  category: {
    ceremony: 'Ceremony',
    civic: 'Civic',
    entertainment: 'Entertainment',
    dining: 'Dining',
    social: 'Social',
    outdoor: 'Outdoor',
    sports: 'Sports',
    custom: 'Custom',
  },
} as const;
