export default {
  checkRoleAssignment: {
    alreadyItsLimit: '{{label}} đã đạt giới hạn.',
    cannotAssignRoles: '{{label}} không thể giao vai trò.',
    cannotChangeOwnRole: 'Bạn không thể đổi vai trò của mình.',
    cannotGrantRoleAboveOwn: 'Bạn không thể giao vai trò cao hơn mình.',
    doesOutrank: '{{label}} không cao hơn {{label2}}.',
    hostRoleOnlyTransferred: 'Vai trò chủ phòng chỉ có thể chuyển giao.',
    participantUnknownRole: 'Người tham gia có vai trò không rõ.',
    role: '{{name}} không có vai trò "{{newRoleId}}".',
  },
  computeVenueAvailability: {
    allRoomsFullLocked: 'Mọi phòng đều đầy hoặc bị khóa',
  },
  config: {
    longerThanCharacters: '"{{key}}" dài hơn {{maxLength}} ký tự.',
    mustBetween: '"{{key}}" phải từ {{min}} đến {{max}}.',
    mustNumber: '"{{key}}" phải là số.',
    mustOne: '"{{key}}" phải là một trong: {{value}}.',
    mustText: '"{{key}}" phải là chữ.',
    mustTrueFalse: '"{{key}}" phải là đúng hoặc sai.',
  },
  createCustomVenue: {
    mainArea: 'Khu chính',
  },
  defaults: {
    roles: {
      guest: {
        description: 'Bất kỳ ai tham gia.',
        label: 'Khách',
      },
      host: {
        description: 'Điều hành phòng.',
        label: 'Chủ phòng',
      },
    },
  },
  evaluatePermission: {
    beenMuted: 'Bạn đã bị tắt tiếng.',
    onlyDoDuringPhase: 'Trong giai đoạn này chỉ {{roles}} làm được.',
    roleCannotDo: '{{role}} không làm được việc đó.',
    yourRoleCannotDo: 'Vai trò của bạn không làm được việc đó.',
  },
  inMemoryVenueBackend: {
    roomLongerExists: 'Phòng đó không còn nữa.',
    unknownVenue: 'Địa điểm không rõ "{{venueTypeId}}".',
    venueUnavailable: 'Địa điểm này không khả dụng.',
  },
  registry: {
    installed: 'Chưa cài',
    needsModule: 'Cần mô-đun {{value}}',
    turnedOff: 'Đã tắt',
    venueAlreadyRegistered: 'Địa điểm "{{id}}" đã được đăng ký.',
    venueRegistered: 'Địa điểm "{{id}}" chưa được đăng ký.',
  },
  resolveRoomConfig: {
    capacityMustWholeNumber: 'Sức chứa của {{name}} phải là số nguyên từ {{min}} đến {{max}}.',
    roomTitleMust1Characters: 'Tên phòng phải từ 1 đến {{MAX_TITLE_LENGTH}} ký tự.',
    setting: '{{name}} không có cài đặt "{{key}}".',
    unknownVisibility: 'Chế độ hiển thị không rõ "{{visibility}}".',
  },
  room: {
    alreadyItsLimit: '{{label}} đã đạt giới hạn.',
    alreadyRoom: 'Bạn đang ở phòng này rồi.',
    assignedSomeoneRoom: '{{label}} phải do người trong phòng giao.',
    cannotGo: 'Không thể chuyển từ "{{phaseValue}}" sang "{{phaseId}}".',
    cannotModerateYourself: 'Bạn không thể kiểm duyệt chính mình.',
    chooseSomeoneElseRoom: 'Chọn người khác trong phòng.',
    full: '{{label}} đã đầy.',
    hostRole: '{{name}} không có vai trò chủ "{{hostRole}}".',
    needsLeast: '{{label}} cần ít nhất {{min}} {{label2}}.',
    onlyHostCloseRoom: 'Chỉ chủ phòng mới đóng được phòng.',
    onlyHostTransferHostRole: 'Chỉ chủ phòng mới chuyển được vai trò.',
    onlyModeratePeopleRankedBelow: 'Bạn chỉ kiểm duyệt được người cấp thấp hơn.',
    personBanned: 'Người đó không bị cấm.',
    personRoom: 'Người đó không ở trong phòng này.',
    phases: '{{name}} không có giai đoạn.',
    role: '{{name}} không có vai trò "{{roleId}}".',
    roleCannotEnter: 'Vai trò của bạn không vào được {{label}}.',
    roomAlreadyClosed: 'Phòng này đã đóng.',
    roomFull: 'Phòng này đã đầy.',
    roomLocked: 'Phòng này đang khóa.',
    unknownPhase: 'Giai đoạn không rõ "{{phaseId}}".',
    zone: '{{name}} không có khu "{{requested}}".',
  },
  types: {
    beach: {
      description: 'Cát, bờ biển và quầy bar bãi biển.',
      interactions: {
        cheer: 'Cổ vũ',
        wave: 'Vẫy tay',
      },
      name: 'Bãi biển',
      roles: {
        organizer: {
          description: 'Tổ chức ngày ở biển.',
          label: 'Người tổ chức',
        },
        visitor: {
          description: 'Tắm nắng.',
          label: 'Khách',
        },
      },
      tagline: 'Chân trần trên cát',
      zones: {
        'beach-bar': 'Bar bãi biển',
        sand: 'Cát',
        shore: 'Bờ biển',
      },
      here: 'ở bãi biển',
      spot: 'trên cát',
    },
    cafe: {
      description: 'Nơi ấm cúng để tán gẫu: quầy, bàn và sân hiên.',
      interactions: {
        cheers: 'Cạn ly',
        wave: 'Vẫy tay',
      },
      name: 'Quán cà phê',
      roles: {
        owner: {
          description: 'Trông coi quán.',
          label: 'Chủ nhóm',
        },
        regular: {
          description: 'Đến để trò chuyện.',
          label: 'Khách quen',
        },
      },
      settings: {
        ambience: 'Không khí',
        topic: 'Chủ đề ở bàn',
      },
      tagline: 'Ngồi xuống, ở lại một lát',
      zones: {
        counter: 'Quầy',
        tables: 'Bàn',
        terrace: 'Sân hiên',
      },
      here: 'ở quán cà phê',
      spot: 'ở một bàn',
    },
    'cinema-hall': {
      description: 'Cùng xem: ghế, màn hình, buồng chiếu và trò chuyện nhóm.',
      interactions: {
        clap: 'Vỗ tay',
        laugh: 'Cười',
        'pass-popcorn': 'Chuyền bắp rang',
      },
      name: 'Rạp phim',
      phases: {
        ended: 'Credit cuối phim',
        intermission: 'Giải lao',
        lobby: 'Sảnh',
        paused: 'Tạm dừng',
        playing: 'Đang chiếu',
        previews: 'Trailer',
      },
      roles: {
        operator: {
          description: 'Điều khiển buổi chiếu.',
          label: 'Người chiếu phim',
        },
        viewer: {
          description: 'Ngồi xuống và xem.',
          label: 'Người xem',
        },
      },
      settings: {
        allowChatDuringMovie: 'Cho phép trò chuyện khi chiếu phim',
        movieTitle: 'Tên phim',
      },
      tagline: 'Đêm phim cùng nhau',
      zones: {
        booth: 'Buồng chiếu',
        'front-row': 'Hàng đầu',
        seats: 'Ghế',
      },
      here: 'ở rạp phim',
      spot: 'trong phòng chiếu',
    },
    'concert-arena': {
      description: 'Sân khấu nhạc sống lớn có DJ, khu VIP và sàn nhảy.',
      interactions: {
        cheer: 'Cổ vũ',
        dance: 'Nhảy',
        'drop-beat': 'Thả beat',
        wave: 'Vẫy tay',
      },
      name: 'Nhà thi đấu nhạc',
      phases: {
        'doors-open': 'Mở cửa',
        ended: 'Buổi diễn đã xong',
        intermission: 'Giải lao',
        live: 'Trực tiếp',
      },
      roles: {
        audience: {
          description: 'Thưởng thức buổi diễn.',
          label: 'Khán giả',
        },
        dj: {
          description: 'Biểu diễn trên sân khấu.',
          label: 'DJ',
        },
        organizer: {
          description: 'Điều hành buổi diễn.',
          label: 'Người tổ chức',
        },
        vip: {
          description: 'Vào được khu VIP.',
          label: 'VIP',
        },
      },
      settings: {
        genre: 'Thể loại',
        vipAreaOpen: 'Mở khu VIP',
      },
      tagline: 'Cảm nhận bass cùng hàng nghìn người',
      zones: {
        'dance-floor': 'Sàn nhảy',
        stage: 'Sân khấu',
        'vip-area': 'Khu VIP',
      },
      here: 'ở nhà thi đấu nhạc',
      spot: 'cạnh sân khấu',
    },
    courtroom: {
      description: 'Phiên tòa giả định có thẩm phán, luật sư, người tham gia và khán giả.',
      interactions: {
        gavel: 'Búa tòa',
        objection: 'Phản đối!',
        'raise-hand': 'Giơ tay',
      },
      name: 'Tòa án',
      phases: {
        adjourned: 'Đã nghỉ',
        'in-session': 'Đang xét xử',
        'pre-session': 'Trước phiên tòa',
        recess: 'Nghỉ giữa phiên',
        verdict: 'Phán quyết',
      },
      roles: {
        audience: {
          description: 'Theo dõi từ khu khán giả.',
          label: 'Khán giả',
        },
        judge: {
          description: 'Chủ trì phiên tòa.',
          label: 'Thẩm phán',
        },
        lawyer: {
          description: 'Tranh luận cho một bên.',
          label: 'Luật sư',
        },
        participant: {
          description: 'Bị cáo, nguyên đơn hoặc nhân chứng.',
          label: 'Người tham gia',
        },
      },
      settings: {
        caseTitle: 'Tên vụ án',
        publicGallery: 'Mở khu khán giả',
      },
      tagline: 'Trật tự trong phiên tòa',
      zones: {
        bench: 'Bàn thẩm phán',
        'counsel-tables': 'Bàn luật sư',
        gallery: 'Khu khán giả',
        'participant-area': 'Khu người tham gia',
      },
      here: 'ở tòa án',
      spot: 'trong phòng xử án',
    },
    festival: {
      description: 'Sân khấu chính, xe đồ ăn và bãi cỏ thư giãn.',
      interactions: {
        cheer: 'Cổ vũ',
        wave: 'Vẫy tay',
      },
      name: 'Khu lễ hội',
      roles: {
        attendee: {
          description: 'Giữa đám đông.',
          label: 'Người dự',
        },
        organizer: {
          description: 'Điều hành lễ hội.',
          label: 'Người tổ chức',
        },
      },
      tagline: 'Ba sân khấu, một đám đông',
      zones: {
        'chill-lawn': 'Bãi cỏ thư giãn',
        crowd: 'Đám đông',
        'food-trucks': 'Xe đồ ăn',
        'main-stage': 'Sân khấu chính',
      },
      here: 'ở lễ hội',
      spot: 'trong khu lễ hội',
    },
    'game-arcade': {
      description: 'Máy chơi, quầy quà và sàn giải đấu.',
      interactions: {
        cheer: 'Cổ vũ',
        wave: 'Vẫy tay',
      },
      name: 'Khu máy chơi',
      roles: {
        organizer: {
          description: 'Tổ chức đêm chơi máy.',
          label: 'Người tổ chức',
        },
        player: {
          description: 'Đến để chơi.',
          label: 'Người chơi',
        },
      },
      tagline: 'Bỏ xu, tìm đối thủ',
      zones: {
        cabinets: 'Máy chơi',
        lounge: 'Góc nghỉ',
        tournament: 'Sàn giải đấu',
      },
      here: 'ở khu máy chơi',
      spot: 'cạnh máy chơi',
    },
    home: {
      description: 'Nơi ở riêng của bạn: phòng khách, bếp và ban công.',
      interactions: {
        cheer: 'Cổ vũ',
        wave: 'Vẫy tay',
      },
      name: 'Nhà',
      roles: {
        guest: {
          description: 'Được mời đến.',
          label: 'Khách',
        },
        owner: {
          description: 'Sống ở đây.',
          label: 'Chủ nhà',
        },
      },
      tagline: 'Mời mọi người đến',
      zones: {
        balcony: 'Ban công',
        kitchen: 'Bếp',
        'living-room': 'Phòng khách',
      },
      here: 'ở nhà',
      spot: 'trong phòng khách',
    },
    'hotel-lobby': {
      description: 'Sảnh, phòng chờ và sân thượng.',
      interactions: {
        cheer: 'Cổ vũ',
        wave: 'Vẫy tay',
      },
      name: 'Khách sạn',
      roles: {
        concierge: {
          description: 'Trông coi khách sạn.',
          label: 'Lễ tân khách sạn',
        },
        guest: {
          description: 'Ở lại ít hôm.',
          label: 'Khách',
        },
      },
      tagline: 'Nhận phòng cùng bạn bè',
      zones: {
        lobby: 'Sảnh',
        lounge: 'Phòng chờ',
        rooftop: 'Sân thượng',
      },
      here: 'ở khách sạn',
      spot: 'ở sảnh',
    },
    nightclub: {
      description: 'Sàn nhảy, bàn DJ, quầy bar và phòng VIP, có bảo vệ giữ không khí thân thiện.',
      interactions: {
        dance: 'Nhảy',
        toast: 'Nâng ly',
        wave: 'Vẫy tay',
      },
      name: 'Hộp đêm',
      roles: {
        bouncer: {
          description: 'Giữ an toàn.',
          label: 'Bảo vệ',
        },
        dj: {
          description: 'Chơi nhạc.',
          label: 'DJ',
        },
        guest: {
          description: 'Đi chơi đêm.',
          label: 'Khách',
        },
        owner: {
          description: 'Điều hành hộp đêm.',
          label: 'Chủ nhóm',
        },
        vip: {
          description: 'Vào được phòng VIP.',
          label: 'VIP',
        },
      },
      settings: {
        dressCode: 'Quy định trang phục',
        musicStyle: 'Phong cách nhạc',
      },
      tagline: 'Đêm mới chỉ bắt đầu',
      zones: {
        bar: 'Quầy bar',
        'dance-floor': 'Sàn nhảy',
        'dj-booth': 'Bàn DJ',
        'vip-lounge': 'Phòng VIP',
      },
      here: 'ở hộp đêm',
      spot: 'trên sàn nhảy',
    },
    park: {
      description: 'Chỗ chơi ngoài trời: bãi cỏ, hồ và chòi.',
      interactions: {
        cheer: 'Cổ vũ',
        'high-five': 'Đập tay',
        wave: 'Vẫy tay',
      },
      name: 'Công viên',
      roles: {
        organizer: {
          description: 'Tổ chức buổi gặp.',
          label: 'Người tổ chức',
        },
        visitor: {
          description: 'Đi dạo.',
          label: 'Khách',
        },
      },
      settings: {
        weather: 'Thời tiết',
      },
      tagline: 'Không khí trong lành, bạn bè vui vẻ',
      zones: {
        lawn: 'Bãi cỏ',
        pavilion: 'Chòi',
        pond: 'Hồ',
      },
      here: 'trong công viên',
      spot: 'trên cỏ',
    },
    restaurant: {
      description: 'Cùng ăn tối: phòng ăn, quầy bar và phòng riêng.',
      interactions: {
        'raise-glass': 'Nâng ly',
        wave: 'Vẫy tay',
      },
      name: 'Nhà hàng',
      roles: {
        guest: {
          description: 'Đến ăn và trò chuyện.',
          label: 'Khách',
        },
        host: {
          description: 'Đón và xếp chỗ cho khách.',
          label: 'Quản lý sảnh',
        },
        waiter: {
          description: 'Phục vụ bàn.',
          label: 'Phục vụ',
        },
      },
      settings: {
        cuisine: 'Ẩm thực',
      },
      tagline: 'Bàn cho mọi người',
      zones: {
        bar: 'Quầy bar',
        'dining-hall': 'Phòng ăn',
        'private-room': 'Phòng riêng',
      },
      here: 'ở nhà hàng',
      spot: 'ở một bàn',
    },
    'shopping-mall': {
      description: 'Sảnh sáng sủa với cửa hàng, khu ăn uống và ghế dài.',
      interactions: {
        cheer: 'Cổ vũ',
        wave: 'Vẫy tay',
      },
      name: 'Trung tâm mua sắm',
      roles: {
        host: {
          description: 'Điều hành buổi gặp.',
          label: 'Chủ phòng',
        },
        shopper: {
          description: 'Chỉ dạo xem.',
          label: 'Người mua sắm',
        },
      },
      tagline: 'Dạo chơi, ngắm hàng, gặp gỡ',
      zones: {
        atrium: 'Sảnh lớn',
        benches: 'Ghế dài',
        'food-court': 'Khu ăn uống',
      },
      here: 'ở trung tâm mua sắm',
      spot: 'đang ngắm hàng',
    },
    stadium: {
      description: 'Không khí ngày thi đấu với khán đài, khu VIP và bình luận viên.',
      interactions: {
        chant: 'Hô vang',
        cheer: 'Cổ vũ',
        wave: 'Vẫy tay',
      },
      name: 'Sân vận động',
      phases: {
        'first-half': 'Hiệp một',
        'full-time': 'Hết trận',
        'half-time': 'Giữa hiệp',
        'pre-match': 'Trước trận',
        'second-half': 'Hiệp hai',
      },
      roles: {
        announcer: {
          description: 'Bình luận và điều hành phòng trận đấu.',
          label: 'Bình luận viên',
        },
        fan: {
          description: 'Cổ vũ đội nhà.',
          label: 'Cổ động viên',
        },
        steward: {
          description: 'Giữ trật tự khán đài.',
          label: 'Nhân viên khán đài',
        },
        vip: {
          description: 'Ghế khu VIP.',
          label: 'VIP',
        },
      },
      settings: {
        awayTeam: 'Đội khách',
        homeTeam: 'Đội nhà',
      },
      tagline: 'Hò reo cùng đám đông',
      zones: {
        'pitch-side': 'Sát sân',
        stands: 'Khán đài',
        'vip-box': 'Khu VIP',
      },
      here: 'ở sân vận động',
      spot: 'trên khán đài',
    },
    'wedding-registry-office': {
      description: 'Nơi làm lễ có người chủ hôn, cặp đôi, nhân chứng và khách mời.',
      interactions: {
        applaud: 'Vỗ tay',
        'exchange-rings': 'Trao nhẫn',
        pronounce: 'Tuyên bố',
        'throw-confetti': 'Pháo giấy',
        wave: 'Vẫy tay',
      },
      name: 'Phòng đăng ký kết hôn',
      phases: {
        celebration: 'Ăn mừng',
        ceremony: 'Buổi lễ',
        ended: 'Đã xong',
        signing: 'Ký sổ',
        vows: 'Lời thề',
        waiting: 'Đang chờ khách',
      },
      roles: {
        guest: {
          description: 'Chứng kiến và chung vui.',
          label: 'Khách mời',
        },
        partner: {
          description: 'Một trong hai người kết hôn.',
          label: 'Bạn đời',
        },
        registrar: {
          description: 'Chủ trì buổi lễ và điều hành phòng.',
          label: 'Người chủ hôn',
        },
        witness: {
          description: 'Ký vào sổ.',
          label: 'Người làm chứng',
        },
      },
      settings: {
        ceremonyStyle: 'Phong cách buổi lễ',
        coupleNames: 'Tên cặp đôi',
      },
      tagline: 'Nói “đồng ý” trước mọi người',
      zones: {
        'ceremony-table': 'Bàn làm lễ',
        'guest-seating': 'Ghế khách mời',
      },
      here: 'ở phòng đăng ký kết hôn',
      spot: 'trong phòng làm lễ',
    },
  },
  validateInteraction: {
    cannotTargetYourself: 'Bạn không thể chọn chính mình.',
    cooldown: '{{label}} đang hồi.',
    interaction: '{{name}} không có tương tác "{{interactionId}}".',
    needsTarget: '{{label}} cần chọn mục tiêu.',
    onlyAvailable: '{{label}} chỉ dùng được ở: {{zones}}.',
  },
  category: {
    ceremony: 'Buổi lễ',
    civic: 'Công cộng',
    entertainment: 'Giải trí',
    dining: 'Ăn uống',
    social: 'Giao lưu',
    outdoor: 'Ngoài trời',
    sports: 'Thể thao',
    custom: 'Tùy chỉnh',
  },
} as const;
