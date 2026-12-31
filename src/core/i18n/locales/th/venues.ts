export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} ถึงขีดจำกัดแล้ว',
    cannotAssignRoles: '{{label}} มอบบทบาทไม่ได้',
    cannotChangeOwnRole: 'เปลี่ยนบทบาทของตัวเองไม่ได้',
    cannotGrantRoleAboveOwn: 'มอบบทบาทที่สูงกว่าตัวเองไม่ได้',
    doesOutrank: '{{label}} ไม่สูงกว่า {{label2}}',
    hostRoleOnlyTransferred: 'บทบาทเจ้าของห้องโอนได้เท่านั้น',
    participantUnknownRole: 'ผู้เข้าร่วมมีบทบาทที่ไม่รู้จัก',
    role: '{{name}} ไม่มีบทบาท "{{newRoleId}}"',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'ทุกห้องเต็มหรือล็อกอยู่',
  },
  config: {
    longerThanCharacters: '"{{key}}" ยาวเกิน {{maxLength}} ตัวอักษร',
    mustBetween: '"{{key}}" ต้องอยู่ระหว่าง {{min}} ถึง {{max}}',
    mustNumber: '"{{key}}" ต้องเป็นตัวเลข',
    mustOne: '"{{key}}" ต้องเป็นหนึ่งใน: {{value}}',
    mustText: '"{{key}}" ต้องเป็นข้อความ',
    mustTrueFalse: '"{{key}}" ต้องเป็นจริงหรือเท็จ',
  },
  createCustomVenue: {
    mainArea: 'พื้นที่หลัก',
  },
  defaults: {
    roles: {
      guest: {
        description: 'ใครก็ตามที่เข้าร่วม',
        label: 'แขก',
      },
      host: {
        description: 'ดูแลห้อง',
        label: 'เจ้าของห้อง',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'คุณถูกปิดเสียง',
    onlyDoDuringPhase: 'ช่วงนี้มีแค่ {{roles}} ที่ทำได้',
    roleCannotDo: '{{role}} ทำสิ่งนั้นไม่ได้',
    yourRoleCannotDo: 'บทบาทของคุณทำสิ่งนั้นไม่ได้',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'ห้องนั้นไม่มีแล้ว',
    unknownVenue: 'ไม่รู้จักสถานที่ "{{venueTypeId}}"',
    venueUnavailable: 'สถานที่นี้ใช้ไม่ได้',
  },
  registry: {
    installed: 'ยังไม่ได้ติดตั้ง',
    needsModule: 'ต้องใช้โมดูล {{value}}',
    turnedOff: 'ปิดอยู่',
    venueAlreadyRegistered: 'ลงทะเบียนสถานที่ "{{id}}" แล้ว',
    venueRegistered: 'ยังไม่ได้ลงทะเบียนสถานที่ "{{id}}"',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'จำนวนคนของ {{name}} ต้องเป็นเลขเต็มตั้งแต่ {{min}} ถึง {{max}}',
    roomTitleMust1Characters: 'ชื่อห้องต้องมี 1-{{MAX_TITLE_LENGTH}} ตัวอักษร',
    setting: '{{name}} ไม่มีการตั้งค่า "{{key}}"',
    unknownVisibility: 'ไม่รู้จักการมองเห็น "{{visibility}}"',
  },
  room: {
    alreadyItsLimit: '{{label}} ถึงขีดจำกัดแล้ว',
    alreadyRoom: 'คุณอยู่ในห้องนี้แล้ว',
    assignedSomeoneRoom: '{{label}} ต้องให้คนในห้องมอบให้',
    cannotGo: 'เปลี่ยนจาก "{{phaseValue}}" ไป "{{phaseId}}" ไม่ได้',
    cannotModerateYourself: 'ดูแลตัวเองไม่ได้',
    chooseSomeoneElseRoom: 'เลือกคนอื่นในห้อง',
    full: '{{label}} เต็มแล้ว',
    hostRole: '{{name}} ไม่มีบทบาทเจ้าของ "{{hostRole}}"',
    needsLeast: '{{label}} ต้องมี {{label2}} อย่างน้อย {{min}}',
    onlyHostCloseRoom: 'เฉพาะเจ้าของห้องปิดห้องได้',
    onlyHostTransferHostRole: 'เฉพาะเจ้าของห้องโอนบทบาทได้',
    onlyModeratePeopleRankedBelow: 'ดูแลได้เฉพาะคนที่ระดับต่ำกว่าคุณ',
    personBanned: 'คนนั้นไม่ได้ถูกแบน',
    personRoom: 'คนนั้นไม่ได้อยู่ในห้องนี้',
    phases: '{{name}} ไม่มีช่วง',
    role: '{{name}} ไม่มีบทบาท "{{roleId}}"',
    roleCannotEnter: 'บทบาทของคุณเข้า {{label}} ไม่ได้',
    roomAlreadyClosed: 'ห้องนี้ปิดแล้ว',
    roomFull: 'ห้องนี้เต็มแล้ว',
    roomLocked: 'ห้องนี้ล็อกอยู่',
    unknownPhase: 'ไม่รู้จักช่วง "{{phaseId}}"',
    zone: '{{name}} ไม่มีโซน "{{requested}}"',
  },
  types: {
    beach: {
      description: 'ทราย ชายฝั่ง และบาร์ริมหาด',
      interactions: {
        cheer: 'เชียร์',
        wave: 'โบกมือ',
      },
      name: 'ชายหาด',
      roles: {
        organizer: {
          description: 'จัดวันที่ชายหาด',
          label: 'ผู้จัด',
        },
        visitor: {
          description: 'อาบแดด',
          label: 'ผู้มาเยือน',
        },
      },
      tagline: 'เท้าเปล่าบนทราย',
      zones: {
        'beach-bar': 'บาร์ริมหาด',
        sand: 'ทราย',
        shore: 'ชายฝั่ง',
      },
      here: 'ที่ชายหาด',
      spot: 'บนทราย',
    },
    cafe: {
      description: 'ที่อบอุ่นสำหรับพูดคุย มีเคาน์เตอร์ โต๊ะ และระเบียง',
      interactions: {
        cheers: 'ชนแก้ว',
        wave: 'โบกมือ',
      },
      name: 'คาเฟ่',
      roles: {
        owner: {
          description: 'ดูแลคาเฟ่',
          label: 'เจ้าของ',
        },
        regular: {
          description: 'มาคุยเล่น',
          label: 'ขาประจำ',
        },
      },
      settings: {
        ambience: 'บรรยากาศ',
        topic: 'หัวข้อบนโต๊ะ',
      },
      tagline: 'หาที่นั่งแล้วอยู่สักพัก',
      zones: {
        counter: 'เคาน์เตอร์',
        tables: 'โต๊ะ',
        terrace: 'ระเบียงกว้าง',
      },
      here: 'ที่คาเฟ่',
      spot: 'ที่โต๊ะ',
    },
    'cinema-hall': {
      description: 'ดูด้วยกัน มีที่นั่ง จอ ห้องฉาย และแชตกลุ่ม',
      interactions: {
        clap: 'ปรบมือ',
        laugh: 'หัวเราะ',
        'pass-popcorn': 'ส่งป๊อปคอร์น',
      },
      name: 'โรงหนัง',
      phases: {
        ended: 'เครดิตท้ายเรื่อง',
        intermission: 'พักครึ่ง',
        lobby: 'ล็อบบี้',
        paused: 'หยุดชั่วคราว',
        playing: 'กำลังฉาย',
        previews: 'ตัวอย่างหนัง',
      },
      roles: {
        operator: {
          description: 'ควบคุมการฉาย',
          label: 'คนฉายหนัง',
        },
        viewer: {
          description: 'นั่งดู',
          label: 'ผู้ชม',
        },
      },
      settings: {
        allowChatDuringMovie: 'อนุญาตแชตระหว่างหนัง',
        movieTitle: 'ชื่อหนัง',
      },
      tagline: 'คืนดูหนังด้วยกัน',
      zones: {
        booth: 'ห้องฉาย',
        'front-row': 'แถวหน้า',
        seats: 'ที่นั่ง',
      },
      here: 'ที่โรงหนัง',
      spot: 'ในห้องฉาย',
    },
    'concert-arena': {
      description: 'สถานที่ดนตรีสดขนาดใหญ่ มีเวที DJ โซน VIP และฟลอร์เต้นรำ',
      interactions: {
        cheer: 'เชียร์',
        dance: 'เต้น',
        'drop-beat': 'ปล่อยบีต',
        wave: 'โบกมือ',
      },
      name: 'คอนเสิร์ตอารีน่า',
      phases: {
        'doors-open': 'เปิดประตู',
        ended: 'โชว์จบแล้ว',
        intermission: 'พักครึ่ง',
        live: 'สด',
      },
      roles: {
        audience: {
          description: 'สนุกกับโชว์',
          label: 'ผู้ชม',
        },
        dj: {
          description: 'แสดงบนเวที',
          label: 'DJ',
        },
        organizer: {
          description: 'ดูแลโชว์',
          label: 'ผู้จัด',
        },
        vip: {
          description: 'เข้าโซน VIP ได้',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'แนวเพลง',
        vipAreaOpen: 'เปิดโซน VIP',
      },
      tagline: 'สัมผัสเสียงเบสกับคนนับพัน',
      zones: {
        'dance-floor': 'ฟลอร์เต้นรำ',
        stage: 'เวที',
        'vip-area': 'โซน VIP',
      },
      here: 'ที่คอนเสิร์ตอารีน่า',
      spot: 'ข้างเวที',
    },
    courtroom: {
      description: 'ห้องพิจารณาคดีจำลอง มีผู้พิพากษา ทนาย ผู้เข้าร่วม และผู้ชม',
      interactions: {
        gavel: 'ค้อน',
        objection: 'ขอคัดค้าน!',
        'raise-hand': 'ยกมือ',
      },
      name: 'ห้องพิจารณาคดี',
      phases: {
        adjourned: 'เลื่อนการพิจารณา',
        'in-session': 'กำลังพิจารณา',
        'pre-session': 'ก่อนพิจารณา',
        recess: 'พักการพิจารณา',
        verdict: 'คำตัดสิน',
      },
      roles: {
        audience: {
          description: 'ดูจากที่นั่งผู้ชม',
          label: 'ผู้ฟัง',
        },
        judge: {
          description: 'เป็นประธานการพิจารณา',
          label: 'ผู้พิพากษา',
        },
        lawyer: {
          description: 'ว่าความให้ฝ่ายหนึ่ง',
          label: 'ทนาย',
        },
        participant: {
          description: 'จำเลย โจทก์ หรือพยาน',
          label: 'ผู้เข้าร่วม',
        },
      },
      settings: {
        caseTitle: 'ชื่อคดี',
        publicGallery: 'เปิดที่นั่งผู้ชม',
      },
      tagline: 'เงียบในศาล',
      zones: {
        bench: 'บัลลังก์ผู้พิพากษา',
        'counsel-tables': 'โต๊ะทนาย',
        gallery: 'ที่นั่งผู้ชม',
        'participant-area': 'พื้นที่ผู้เข้าร่วม',
      },
      here: 'ที่ห้องพิจารณาคดี',
      spot: 'ในห้องพิจารณาคดี',
    },
    festival: {
      description: 'เวทีหลัก ฟู้ดทรัก และสนามหญ้าพักผ่อน',
      interactions: {
        cheer: 'เชียร์',
        wave: 'โบกมือ',
      },
      name: 'ลานเทศกาล',
      roles: {
        attendee: {
          description: 'อยู่ในฝูงชน',
          label: 'ผู้ร่วมงาน',
        },
        organizer: {
          description: 'ดูแลเทศกาล',
          label: 'ผู้จัด',
        },
      },
      tagline: 'สามเวที หนึ่งฝูงชน',
      zones: {
        'chill-lawn': 'สนามหญ้าพักผ่อน',
        crowd: 'ฝูงชน',
        'food-trucks': 'ฟู้ดทรัก',
        'main-stage': 'เวทีหลัก',
      },
      here: 'ที่เทศกาล',
      spot: 'บนลานเทศกาล',
    },
    'game-arcade': {
      description: 'ตู้เกม เคาน์เตอร์รางวัล และลานแข่ง',
      interactions: {
        cheer: 'เชียร์',
        wave: 'โบกมือ',
      },
      name: 'ห้องเกมตู้',
      roles: {
        organizer: {
          description: 'จัดคืนเกมตู้',
          label: 'ผู้จัด',
        },
        player: {
          description: 'มาเล่น',
          label: 'ผู้เล่น',
        },
      },
      tagline: 'หยอดเหรียญ หาคู่แข่ง',
      zones: {
        cabinets: 'ตู้เกม',
        lounge: 'มุมพักผ่อน',
        tournament: 'ลานแข่ง',
      },
      here: 'ที่ห้องเกมตู้',
      spot: 'ที่ตู้เกม',
    },
    home: {
      description: 'ที่อยู่ของคุณเอง มีห้องนั่งเล่น ครัว และระเบียง',
      interactions: {
        cheer: 'เชียร์',
        wave: 'โบกมือ',
      },
      name: 'บ้าน',
      roles: {
        guest: {
          description: 'ได้รับเชิญมา',
          label: 'แขก',
        },
        owner: {
          description: 'อยู่ที่นี่',
          label: 'เจ้าของบ้าน',
        },
      },
      tagline: 'ชวนคนมาเที่ยว',
      zones: {
        balcony: 'ระเบียง',
        kitchen: 'ครัว',
        'living-room': 'ห้องนั่งเล่น',
      },
      here: 'ที่บ้าน',
      spot: 'ในห้องนั่งเล่น',
    },
    'hotel-lobby': {
      description: 'ล็อบบี้ เลานจ์ และดาดฟ้า',
      interactions: {
        cheer: 'เชียร์',
        wave: 'โบกมือ',
      },
      name: 'โรงแรม',
      roles: {
        concierge: {
          description: 'ดูแลโรงแรม',
          label: 'คอนเซียร์จ',
        },
        guest: {
          description: 'พักอยู่สักระยะ',
          label: 'แขก',
        },
      },
      tagline: 'เช็กอินกับเพื่อน',
      zones: {
        lobby: 'ล็อบบี้',
        lounge: 'เลานจ์',
        rooftop: 'ดาดฟ้า',
      },
      here: 'ที่โรงแรม',
      spot: 'ในล็อบบี้',
    },
    nightclub: {
      description: 'ฟลอร์เต้นรำ โต๊ะ DJ บาร์ และเลานจ์ VIP มีการ์ดดูแลความเรียบร้อย',
      interactions: {
        dance: 'เต้น',
        toast: 'ชนแก้ว',
        wave: 'โบกมือ',
      },
      name: 'ไนต์คลับ',
      roles: {
        bouncer: {
          description: 'ดูแลความปลอดภัย',
          label: 'การ์ด',
        },
        dj: {
          description: 'เปิดเพลง',
          label: 'DJ',
        },
        guest: {
          description: 'ออกมาเที่ยวคืนนี้',
          label: 'แขก',
        },
        owner: {
          description: 'ดูแลคลับ',
          label: 'เจ้าของ',
        },
        vip: {
          description: 'เข้าเลานจ์ได้',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'กฎการแต่งกาย',
        musicStyle: 'สไตล์เพลง',
      },
      tagline: 'คืนนี้ยังอีกยาว',
      zones: {
        bar: 'บาร์',
        'dance-floor': 'ฟลอร์เต้นรำ',
        'dj-booth': 'บูธ DJ',
        'vip-lounge': 'เลานจ์ VIP',
      },
      here: 'ที่ไนต์คลับ',
      spot: 'บนฟลอร์เต้นรำ',
    },
    park: {
      description: 'ที่พบปะกลางแจ้ง มีสนามหญ้า บึง และศาลา',
      interactions: {
        cheer: 'เชียร์',
        'high-five': 'ไฮไฟฟ์',
        wave: 'โบกมือ',
      },
      name: 'สวนสาธารณะ',
      roles: {
        organizer: {
          description: 'จัดการพบปะ',
          label: 'ผู้จัด',
        },
        visitor: {
          description: 'ออกมาเดินเล่น',
          label: 'ผู้มาเยือน',
        },
      },
      settings: {
        weather: 'สภาพอากาศ',
      },
      tagline: 'อากาศสดชื่น เพื่อนดีๆ',
      zones: {
        lawn: 'สนามหญ้า',
        pavilion: 'ศาลา',
        pond: 'บึง',
      },
      here: 'ในสวนสาธารณะ',
      spot: 'บนหญ้า',
    },
    restaurant: {
      description: 'กินข้าวด้วยกัน มีห้องอาหาร บาร์ และห้องส่วนตัว',
      interactions: {
        'raise-glass': 'ยกแก้ว',
        wave: 'โบกมือ',
      },
      name: 'ร้านอาหาร',
      roles: {
        guest: {
          description: 'มากินและคุย',
          label: 'แขก',
        },
        host: {
          description: 'พาแขกนั่งและดูแลแขก',
          label: 'หัวหน้าพนักงานต้อนรับ',
        },
        waiter: {
          description: 'เสิร์ฟโต๊ะ',
          label: 'พนักงานเสิร์ฟ',
        },
      },
      settings: {
        cuisine: 'ประเภทอาหาร',
      },
      tagline: 'โต๊ะสำหรับทุกคน',
      zones: {
        bar: 'บาร์',
        'dining-hall': 'ห้องอาหาร',
        'private-room': 'ห้องส่วนตัว',
      },
      here: 'ที่ร้านอาหาร',
      spot: 'ที่โต๊ะ',
    },
    'shopping-mall': {
      description: 'โถงสว่าง มีร้านค้า ศูนย์อาหาร และม้านั่ง',
      interactions: {
        cheer: 'เชียร์',
        wave: 'โบกมือ',
      },
      name: 'ห้างสรรพสินค้า',
      roles: {
        host: {
          description: 'ดูแลการพบปะ',
          label: 'เจ้าของห้อง',
        },
        shopper: {
          description: 'แค่เดินดู',
          label: 'ผู้มาช้อป',
        },
      },
      tagline: 'เดินเล่น ดูของ พบปะ',
      zones: {
        atrium: 'โถงกลาง',
        benches: 'ม้านั่ง',
        'food-court': 'ศูนย์อาหาร',
      },
      here: 'ที่ห้าง',
      spot: 'เดินดูของ',
    },
    stadium: {
      description: 'บรรยากาศวันแข่ง มีอัฒจันทร์ บ็อกซ์ VIP และผู้บรรยาย',
      interactions: {
        chant: 'ร้องเชียร์',
        cheer: 'เชียร์',
        wave: 'โบกมือ',
      },
      name: 'สนามกีฬา',
      phases: {
        'first-half': 'ครึ่งแรก',
        'full-time': 'จบการแข่ง',
        'half-time': 'พักครึ่ง',
        'pre-match': 'ก่อนแข่ง',
        'second-half': 'ครึ่งหลัง',
      },
      roles: {
        announcer: {
          description: 'บรรยายและดูแลห้องแข่ง',
          label: 'ผู้บรรยาย',
        },
        fan: {
          description: 'เชียร์ทีม',
          label: 'แฟนบอล',
        },
        steward: {
          description: 'ดูแลอัฒจันทร์ให้เรียบร้อย',
          label: 'เจ้าหน้าที่สนาม',
        },
        vip: {
          description: 'ที่นั่งบ็อกซ์',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'ทีมเยือน',
        homeTeam: 'ทีมเหย้า',
      },
      tagline: 'โห่ร้องไปกับฝูงชน',
      zones: {
        'pitch-side': 'ข้างสนาม',
        stands: 'อัฒจันทร์',
        'vip-box': 'บ็อกซ์ VIP',
      },
      here: 'ที่สนามกีฬา',
      spot: 'บนอัฒจันทร์',
    },
    'wedding-registry-office': {
      description: 'ที่ทำพิธี มีนายทะเบียน คู่บ่าวสาว พยาน และแขก',
      interactions: {
        applaud: 'ปรบมือ',
        'exchange-rings': 'แลกแหวน',
        pronounce: 'ประกาศ',
        'throw-confetti': 'คอนเฟตติ',
        wave: 'โบกมือ',
      },
      name: 'สำนักทะเบียนสมรส',
      phases: {
        celebration: 'ฉลอง',
        ceremony: 'พิธี',
        ended: 'จบแล้ว',
        signing: 'เซ็นทะเบียน',
        vows: 'คำสาบาน',
        waiting: 'รอแขก',
      },
      roles: {
        guest: {
          description: 'ดูและร่วมฉลอง',
          label: 'แขก',
        },
        partner: {
          description: 'หนึ่งในสองคนที่แต่งงาน',
          label: 'คู่สมรส',
        },
        registrar: {
          description: 'ทำพิธีและดูแลห้อง',
          label: 'นายทะเบียนสมรส',
        },
        witness: {
          description: 'เซ็นทะเบียน',
          label: 'พยาน',
        },
      },
      settings: {
        ceremonyStyle: 'รูปแบบพิธี',
        coupleNames: 'ชื่อคู่บ่าวสาว',
      },
      tagline: 'พูด “ตกลง” ต่อหน้าทุกคน',
      zones: {
        'ceremony-table': 'โต๊ะพิธี',
        'guest-seating': 'ที่นั่งแขก',
      },
      here: 'ที่สำนักทะเบียน',
      spot: 'ในห้องจดทะเบียน',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'เลือกตัวเองไม่ได้',
    cooldown: '{{label}} ต้องรอสักครู่',
    interaction: '{{name}} ไม่มีการกระทำ "{{interactionId}}"',
    needsTarget: '{{label}} ต้องเลือกเป้าหมาย',
    onlyAvailable: '{{label}} ใช้ได้เฉพาะใน: {{zones}}',
  },
  category: {
    ceremony: 'พิธี',
    civic: 'สาธารณะ',
    entertainment: 'บันเทิง',
    dining: 'อาหารและเครื่องดื่ม',
    social: 'สังคม',
    outdoor: 'กลางแจ้ง',
    sports: 'กีฬา',
    custom: 'กำหนดเอง',
  },
} as const;
