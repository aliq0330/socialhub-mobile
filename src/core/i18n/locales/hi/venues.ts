export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} की सीमा पूरी है।',
    cannotAssignRoles: '{{label}} भूमिका नहीं दे सकता।',
    cannotChangeOwnRole: 'आप अपनी भूमिका नहीं बदल सकते।',
    cannotGrantRoleAboveOwn: 'अपनी से ऊँची भूमिका नहीं दे सकते।',
    doesOutrank: '{{label}} का पद {{label2}} से ऊपर नहीं।',
    hostRoleOnlyTransferred: 'होस्ट की भूमिका सिर्फ़ सौंपी जा सकती है।',
    participantUnknownRole: 'प्रतिभागी की भूमिका अनजान है।',
    role: '{{name}} में "{{newRoleId}}" भूमिका नहीं है।',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'सारे रूम भरे या लॉक हैं',
  },
  config: {
    longerThanCharacters: '"{{key}}" {{maxLength}} अक्षरों से लंबा है।',
    mustBetween: '"{{key}}" {{min}} और {{max}} के बीच हो।',
    mustNumber: '"{{key}}" संख्या हो।',
    mustOne: '"{{key}}" इनमें से एक हो: {{value}}।',
    mustText: '"{{key}}" टेक्स्ट हो।',
    mustTrueFalse: '"{{key}}" सही या ग़लत हो।',
  },
  createCustomVenue: {
    mainArea: 'मुख्य क्षेत्र',
  },
  defaults: {
    roles: {
      guest: {
        description: 'जो भी शामिल हो।',
        label: 'मेहमान',
      },
      host: {
        description: 'रूम चलाता है।',
        label: 'होस्ट',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'आपको म्यूट किया गया है।',
    onlyDoDuringPhase: 'इस चरण में यह सिर्फ़ {{roles}} कर सकते हैं।',
    roleCannotDo: '{{role}} यह नहीं कर सकता।',
    yourRoleCannotDo: 'आपकी भूमिका यह नहीं कर सकती।',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'वह रूम अब नहीं है।',
    unknownVenue: 'अनजान जगह "{{venueTypeId}}"।',
    venueUnavailable: 'यह जगह उपलब्ध नहीं।',
  },
  registry: {
    installed: 'इंस्टॉल नहीं',
    needsModule: '{{value}} मॉड्यूल चाहिए',
    turnedOff: 'बंद',
    venueAlreadyRegistered: 'जगह "{{id}}" पहले से दर्ज है।',
    venueRegistered: 'जगह "{{id}}" दर्ज नहीं है।',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: '{{name}} की क्षमता {{min}} से {{max}} तक पूरी संख्या हो।',
    roomTitleMust1Characters: 'रूम का नाम 1-{{MAX_TITLE_LENGTH}} अक्षर का हो।',
    setting: '{{name}} में "{{key}}" सेटिंग नहीं है।',
    unknownVisibility: 'अनजान दृश्यता "{{visibility}}"।',
  },
  room: {
    alreadyItsLimit: '{{label}} की सीमा पूरी है।',
    alreadyRoom: 'आप पहले से इस रूम में हैं।',
    assignedSomeoneRoom: '{{label}} रूम के किसी व्यक्ति को देना होगा।',
    cannotGo: '"{{phaseValue}}" से "{{phaseId}}" पर नहीं जा सकते।',
    cannotModerateYourself: 'आप ख़ुद को मॉडरेट नहीं कर सकते।',
    chooseSomeoneElseRoom: 'रूम में किसी और को चुनें।',
    full: '{{label}} भरा है।',
    hostRole: '{{name}} में होस्ट भूमिका "{{hostRole}}" नहीं है।',
    needsLeast: '{{label}} में कम से कम {{min}} {{label2}} चाहिए।',
    onlyHostCloseRoom: 'रूम सिर्फ़ होस्ट बंद कर सकता है।',
    onlyHostTransferHostRole: 'होस्ट की भूमिका सिर्फ़ होस्ट सौंप सकता है।',
    onlyModeratePeopleRankedBelow: 'आप सिर्फ़ अपने से निचले पद वालों को मॉडरेट कर सकते हैं।',
    personBanned: 'वह व्यक्ति प्रतिबंधित नहीं है।',
    personRoom: 'वह व्यक्ति इस रूम में नहीं है।',
    phases: '{{name}} में चरण नहीं हैं।',
    role: '{{name}} में "{{roleId}}" भूमिका नहीं है।',
    roleCannotEnter: 'आपकी भूमिका {{label}} में नहीं जा सकती।',
    roomAlreadyClosed: 'यह रूम पहले ही बंद है।',
    roomFull: 'यह रूम भरा है।',
    roomLocked: 'यह रूम लॉक है।',
    unknownPhase: 'अनजान चरण "{{phaseId}}"।',
    zone: '{{name}} में "{{requested}}" क्षेत्र नहीं है।',
  },
  types: {
    beach: {
      description: 'रेत, किनारा और बीच बार।',
      interactions: {
        cheer: 'जोश भरें',
        wave: 'हाथ हिलाएँ',
      },
      name: 'समुद्र तट',
      roles: {
        organizer: {
          description: 'समुद्र तट का दिन संभालता है।',
          label: 'आयोजक',
        },
        visitor: {
          description: 'धूप का मज़ा ले रहा है।',
          label: 'आगंतुक',
        },
      },
      tagline: 'रेत में पाँव',
      zones: {
        'beach-bar': 'बीच बार',
        sand: 'रेत',
        shore: 'किनारा',
      },
      here: 'समुद्र तट पर',
      spot: 'रेत पर',
    },
    cafe: {
      description: 'गपशप की आरामदेह जगह: काउंटर, टेबल और छत।',
      interactions: {
        cheers: 'चीयर्स',
        wave: 'हाथ हिलाएँ',
      },
      name: 'कैफ़े',
      roles: {
        owner: {
          description: 'कैफ़े संभालता है।',
          label: 'मालिक',
        },
        regular: {
          description: 'गपशप के लिए आया है।',
          label: 'नियमित',
        },
      },
      settings: {
        ambience: 'माहौल',
        topic: 'टेबल का विषय',
      },
      tagline: 'बैठें, थोड़ा रुकें',
      zones: {
        counter: 'काउंटर',
        tables: 'टेबल',
        terrace: 'टैरेस',
      },
      here: 'कैफ़े में',
      spot: 'टेबल पर',
    },
    'cinema-hall': {
      description: 'साथ देखें: सीटें, स्क्रीन, प्रोजेक्शन बूथ और ग्रुप चैट।',
      interactions: {
        clap: 'ताली',
        laugh: 'हँसें',
        'pass-popcorn': 'पॉपकॉर्न बढ़ाएँ',
      },
      name: 'सिनेमा हॉल',
      phases: {
        ended: 'क्रेडिट',
        intermission: 'मध्यांतर',
        lobby: 'लॉबी',
        paused: 'रुका हुआ',
        playing: 'अभी चल रही है',
        previews: 'झलकियाँ',
      },
      roles: {
        operator: {
          description: 'शो चलाता है।',
          label: 'प्रोजेक्शनिस्ट',
        },
        viewer: {
          description: 'बैठकर देखता है।',
          label: 'दर्शक',
        },
      },
      settings: {
        allowChatDuringMovie: 'फ़िल्म के दौरान चैट की अनुमति',
        movieTitle: 'फ़िल्म का नाम',
      },
      tagline: 'साथ में मूवी नाइट',
      zones: {
        booth: 'प्रोजेक्शन बूथ',
        'front-row': 'पहली पंक्ति',
        seats: 'सीटें',
      },
      here: 'सिनेमा में',
      spot: 'स्क्रीनिंग रूम में',
    },
    'concert-arena': {
      description: 'स्टेज, DJ, VIP क्षेत्र और डांस फ़्लोर वाली बड़ी लाइव संगीत जगह।',
      interactions: {
        cheer: 'जोश भरें',
        dance: 'नाचें',
        'drop-beat': 'बीट गिराएँ',
        wave: 'हाथ हिलाएँ',
      },
      name: 'कॉन्सर्ट एरीना',
      phases: {
        'doors-open': 'दरवाज़े खुले',
        ended: 'शो ख़त्म',
        intermission: 'मध्यांतर',
        live: 'लाइव',
      },
      roles: {
        audience: {
          description: 'शो का मज़ा लेता है।',
          label: 'दर्शक',
        },
        dj: {
          description: 'स्टेज पर प्रस्तुति देता है।',
          label: 'DJ',
        },
        organizer: {
          description: 'शो चलाता है।',
          label: 'आयोजक',
        },
        vip: {
          description: 'VIP क्षेत्र में प्रवेश।',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'शैली',
        vipAreaOpen: 'VIP क्षेत्र खुला',
      },
      tagline: 'हज़ारों के साथ बेस महसूस करें',
      zones: {
        'dance-floor': 'डांस फ़्लोर',
        stage: 'मंच',
        'vip-area': 'VIP क्षेत्र',
      },
      here: 'कॉन्सर्ट एरीना में',
      spot: 'स्टेज के पास',
    },
    courtroom: {
      description: 'जज, वकील, प्रतिभागी और दर्शकों वाली नक़ली अदालत।',
      interactions: {
        gavel: 'हथौड़ा',
        objection: 'आपत्ति!',
        'raise-hand': 'हाथ उठाएँ',
      },
      name: 'अदालत',
      phases: {
        adjourned: 'स्थगित',
        'in-session': 'सुनवाई जारी',
        'pre-session': 'सुनवाई से पहले',
        recess: 'विराम',
        verdict: 'फ़ैसला',
      },
      roles: {
        audience: {
          description: 'दर्शक दीर्घा से देखता है।',
          label: 'श्रोता',
        },
        judge: {
          description: 'सुनवाई की अध्यक्षता करता है।',
          label: 'जज',
        },
        lawyer: {
          description: 'एक पक्ष की पैरवी करता है।',
          label: 'वकील',
        },
        participant: {
          description: 'प्रतिवादी, वादी या गवाह।',
          label: 'प्रतिभागी',
        },
      },
      settings: {
        caseTitle: 'मामले का नाम',
        publicGallery: 'दर्शक दीर्घा खोलें',
      },
      tagline: 'अदालत में शांति',
      zones: {
        bench: 'जज की मेज़',
        'counsel-tables': 'वकीलों की मेज़ें',
        gallery: 'दर्शक दीर्घा',
        'participant-area': 'प्रतिभागी क्षेत्र',
      },
      here: 'अदालत में',
      spot: 'सुनवाई कक्ष में',
    },
    festival: {
      description: 'मुख्य स्टेज, फ़ूड ट्रक और आराम का लॉन।',
      interactions: {
        cheer: 'जोश भरें',
        wave: 'हाथ हिलाएँ',
      },
      name: 'उत्सव मैदान',
      roles: {
        attendee: {
          description: 'भीड़ में।',
          label: 'मेहमान',
        },
        organizer: {
          description: 'उत्सव चलाता है।',
          label: 'आयोजक',
        },
      },
      tagline: 'तीन स्टेज, एक भीड़',
      zones: {
        'chill-lawn': 'आराम का लॉन',
        crowd: 'भीड़',
        'food-trucks': 'फ़ूड ट्रक',
        'main-stage': 'मुख्य स्टेज',
      },
      here: 'उत्सव में',
      spot: 'उत्सव मैदान पर',
    },
    'game-arcade': {
      description: 'मशीनें, इनाम काउंटर और टूर्नामेंट मैदान।',
      interactions: {
        cheer: 'जोश भरें',
        wave: 'हाथ हिलाएँ',
      },
      name: 'गेम आर्केड',
      roles: {
        organizer: {
          description: 'आर्केड की रात चलाता है।',
          label: 'आयोजक',
        },
        player: {
          description: 'खेलने आया है।',
          label: 'खिलाड़ी',
        },
      },
      tagline: 'सिक्का डालें, मुक़ाबला पाएँ',
      zones: {
        cabinets: 'मशीनें',
        lounge: 'आराम कोना',
        tournament: 'टूर्नामेंट मैदान',
      },
      here: 'आर्केड में',
      spot: 'गेम मशीनों पर',
    },
    home: {
      description: 'आपका अपना घर: बैठक, रसोई और बालकनी।',
      interactions: {
        cheer: 'जोश भरें',
        wave: 'हाथ हिलाएँ',
      },
      name: 'घर',
      roles: {
        guest: {
          description: 'बुलाया गया है।',
          label: 'मेहमान',
        },
        owner: {
          description: 'यहाँ रहता है।',
          label: 'मालिक',
        },
      },
      tagline: 'लोगों को बुलाएँ',
      zones: {
        balcony: 'बालकनी',
        kitchen: 'रसोई',
        'living-room': 'बैठक',
      },
      here: 'घर पर',
      spot: 'बैठक में',
    },
    'hotel-lobby': {
      description: 'लॉबी, लाउंज और छत।',
      interactions: {
        cheer: 'जोश भरें',
        wave: 'हाथ हिलाएँ',
      },
      name: 'होटल',
      roles: {
        concierge: {
          description: 'होटल संभालता है।',
          label: 'कंसीयज',
        },
        guest: {
          description: 'कुछ दिन ठहरा है।',
          label: 'मेहमान',
        },
      },
      tagline: 'दोस्तों के साथ चेक-इन करें',
      zones: {
        lobby: 'लॉबी',
        lounge: 'लाउंज',
        rooftop: 'छत',
      },
      here: 'होटल में',
      spot: 'लॉबी में',
    },
    nightclub: {
      description: 'डांस फ़्लोर, DJ बूथ, बार और VIP लाउंज, माहौल अच्छा रखने को बाउंसर।',
      interactions: {
        dance: 'नाचें',
        toast: 'जाम उठाएँ',
        wave: 'हाथ हिलाएँ',
      },
      name: 'नाइट क्लब',
      roles: {
        bouncer: {
          description: 'सुरक्षा रखता है।',
          label: 'बाउंसर',
        },
        dj: {
          description: 'संगीत बजाता है।',
          label: 'DJ',
        },
        guest: {
          description: 'रात को घूमने निकला है।',
          label: 'मेहमान',
        },
        owner: {
          description: 'क्लब चलाता है।',
          label: 'मालिक',
        },
        vip: {
          description: 'लाउंज में प्रवेश।',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'ड्रेस कोड',
        musicStyle: 'संगीत शैली',
      },
      tagline: 'रात अभी जवान है',
      zones: {
        bar: 'बार',
        'dance-floor': 'डांस फ़्लोर',
        'dj-booth': 'DJ बूथ',
        'vip-lounge': 'VIP लाउंज',
      },
      here: 'नाइट क्लब में',
      spot: 'डांस फ़्लोर पर',
    },
    park: {
      description: 'खुली हवा: लॉन, तालाब और मंडप।',
      interactions: {
        cheer: 'जोश भरें',
        'high-five': 'हाई फ़ाइव',
        wave: 'हाथ हिलाएँ',
      },
      name: 'पार्क',
      roles: {
        organizer: {
          description: 'मिलन का मेज़बान।',
          label: 'आयोजक',
        },
        visitor: {
          description: 'टहलने निकला है।',
          label: 'आगंतुक',
        },
      },
      settings: {
        weather: 'मौसम',
      },
      tagline: 'ताज़ी हवा, अच्छी संगत',
      zones: {
        lawn: 'लॉन',
        pavilion: 'मंडप',
        pond: 'तालाब',
      },
      here: 'पार्क में',
      spot: 'घास पर',
    },
    restaurant: {
      description: 'साथ खाना खाएँ: भोजन कक्ष, बार और निजी कमरा।',
      interactions: {
        'raise-glass': 'गिलास उठाएँ',
        wave: 'हाथ हिलाएँ',
      },
      name: 'रेस्तराँ',
      roles: {
        guest: {
          description: 'खाने और बातें करने आया है।',
          label: 'मेहमान',
        },
        host: {
          description: 'मेहमानों को बैठाता और ध्यान रखता है।',
          label: 'मेत्र डी',
        },
        waiter: {
          description: 'टेबल पर परोसता है।',
          label: 'वेटर',
        },
      },
      settings: {
        cuisine: 'व्यंजन',
      },
      tagline: 'सबके लिए एक टेबल',
      zones: {
        bar: 'बार',
        'dining-hall': 'भोजन कक्ष',
        'private-room': 'निजी कमरा',
      },
      here: 'रेस्तराँ में',
      spot: 'टेबल पर',
    },
    'shopping-mall': {
      description: 'दुकानों, फ़ूड कोर्ट और बेंचों वाला उजला एट्रियम।',
      interactions: {
        cheer: 'जोश भरें',
        wave: 'हाथ हिलाएँ',
      },
      name: 'शॉपिंग मॉल',
      roles: {
        host: {
          description: 'मुलाक़ात चलाता है।',
          label: 'होस्ट',
        },
        shopper: {
          description: 'बस देख रहा है।',
          label: 'ख़रीदार',
        },
      },
      tagline: 'घूमें, देखें, मिलें',
      zones: {
        atrium: 'एट्रियम',
        benches: 'बेंच',
        'food-court': 'फ़ूड कोर्ट',
      },
      here: 'मॉल में',
      spot: 'दुकानें देखते हुए',
    },
    stadium: {
      description: 'स्टैंड, VIP बॉक्स और कमेंटेटर के साथ मैच का माहौल।',
      interactions: {
        chant: 'नारे लगाएँ',
        cheer: 'जोश भरें',
        wave: 'हाथ हिलाएँ',
      },
      name: 'स्टेडियम',
      phases: {
        'first-half': 'पहला हाफ़',
        'full-time': 'मैच समाप्त',
        'half-time': 'हाफ़ टाइम',
        'pre-match': 'मैच से पहले',
        'second-half': 'दूसरा हाफ़',
      },
      roles: {
        announcer: {
          description: 'कमेंट्री करता और मैच रूम चलाता है।',
          label: 'कमेंटेटर',
        },
        fan: {
          description: 'टीम का समर्थन करता है।',
          label: 'प्रशंसक',
        },
        steward: {
          description: 'स्टैंड में व्यवस्था रखता है।',
          label: 'स्टीवर्ड',
        },
        vip: {
          description: 'बॉक्स सीटें।',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'मेहमान टीम',
        homeTeam: 'मेज़बान टीम',
      },
      tagline: 'भीड़ के साथ गरजें',
      zones: {
        'pitch-side': 'मैदान के किनारे',
        stands: 'स्टैंड',
        'vip-box': 'VIP बॉक्स',
      },
      here: 'स्टेडियम में',
      spot: 'स्टैंड में',
    },
    'wedding-registry-office': {
      description: 'रजिस्ट्रार, जोड़े, गवाहों और मेहमानों वाली रस्म की जगह।',
      interactions: {
        applaud: 'ताली',
        'exchange-rings': 'अँगूठी बदलें',
        pronounce: 'घोषणा करें',
        'throw-confetti': 'कंफ़ेटी',
        wave: 'हाथ हिलाएँ',
      },
      name: 'विवाह रजिस्ट्री कार्यालय',
      phases: {
        celebration: 'जश्न',
        ceremony: 'रस्म',
        ended: 'ख़त्म',
        signing: 'रजिस्टर पर दस्तख़त',
        vows: 'वचन',
        waiting: 'मेहमानों का इंतज़ार',
      },
      roles: {
        guest: {
          description: 'देखता और जश्न मनाता है।',
          label: 'मेहमान',
        },
        partner: {
          description: 'शादी करने वाले दो लोगों में से एक।',
          label: 'जीवनसाथी',
        },
        registrar: {
          description: 'रस्म कराता और रूम चलाता है।',
          label: 'विवाह रजिस्ट्रार',
        },
        witness: {
          description: 'रजिस्टर पर दस्तख़त करता है।',
          label: 'गवाह',
        },
      },
      settings: {
        ceremonyStyle: 'रस्म की शैली',
        coupleNames: 'जोड़े के नाम',
      },
      tagline: 'सबके सामने “हाँ” कहें',
      zones: {
        'ceremony-table': 'रस्म की मेज़',
        'guest-seating': 'मेहमानों की सीटें',
      },
      here: 'रजिस्ट्री कार्यालय में',
      spot: 'रजिस्ट्री हॉल में',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'आप ख़ुद को नहीं चुन सकते।',
    cooldown: '{{label}} के लिए थोड़ा रुकें।',
    interaction: '{{name}} में "{{interactionId}}" क्रिया नहीं है।',
    needsTarget: '{{label}} के लिए किसी को चुनें।',
    onlyAvailable: '{{label}} सिर्फ़ यहाँ: {{zones}}।',
  },
  category: {
    ceremony: 'रस्म',
    civic: 'सार्वजनिक',
    entertainment: 'मनोरंजन',
    dining: 'खाना-पीना',
    social: 'सोशल',
    outdoor: 'खुली हवा',
    sports: 'खेल',
    custom: 'कस्टम',
  },
} as const;
