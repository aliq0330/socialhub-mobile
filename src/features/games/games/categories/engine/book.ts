import type { Column } from './engine.ts';

/**
 * The word book of İsim Şehir: common answers per language and column, written for this game. The computer plays from it and the judging screen
 * marks a word that is in it. It is a hint only: a word that is missing here is not wrong, the players decide.
 */
const BOOK: Readonly<Record<'tr' | 'en', Readonly<Record<Column, string>>>> = {
  tr: {
    name: 'Ahmet Ayşe Ali Aslı Burak Beyza Barış Berna Can Ceren Cem Ceyda Çağla Çağrı Çetin Çiğdem Deniz Derya Demir Dilara Elif Emre Ece Eren Fatma Furkan Figen Ferit Gizem Gökhan Gül Gamze Hakan Hülya Hasan Hande Irmak Işık Ilgın Ilgaz İbrahim İrem İpek İsmail Kemal Kübra Kerem Kader Levent Leyla Lale Lara Mehmet Merve Murat Melis Nazlı Nihat Nur Naz Onur Oya Okan Oğuz Ömer Özge Özlem Özgür Pelin Pınar Polat Perihan Rıza Rabia Recep Reyhan Selin Serkan Sude Sinan Şeyma Şule Şahin Şevval Tarık Tuğba Tolga Tülin Umut Ufuk Uğur Ulaş Ümit Ülkü Ünal Ülker Volkan Vildan Veli Vedat Yusuf Yasemin Yağmur Yiğit Zeynep Zafer Zehra Zeki',
    city: 'Ankara Antalya Adana Aydın Bursa Balıkesir Bolu Bodrum Cizre Ceyhan Cihanbeyli Çanakkale Çorum Çankırı Çeşme Denizli Diyarbakır Düzce Dalaman Edirne Erzurum Eskişehir Elazığ Fethiye Foça Fatsa Gaziantep Giresun Gümüşhane Gebze Hatay Hakkari Hopa Hendek Isparta Iğdır Ilgın Ilgaz İstanbul İzmir İznik İnegöl Konya Kayseri Kars Kocaeli Lüleburgaz Lice Londra Lizbon Manisa Mersin Muğla Malatya Nevşehir Niğde Nazilli Nusaybin Ordu Osmaniye Oltu Of Ödemiş Ören Özalp Paris Prag Pazar Polatlı Rize Roma Rotterdam Riga Samsun Sivas Sakarya Sinop Şanlıurfa Şırnak Şile Şarköy Trabzon Tokat Tekirdağ Tunceli Uşak Urfa Ulus Uzunköprü Ünye Ürgüp Üsküdar Ümraniye Van Viyana Venedik Varşova Yalova Yozgat Yalvaç Yüksekova Zonguldak Zile Zürih Zagreb',
    animal: 'Aslan At Ayı Arı Balık Baykuş Boğa Bülbül Ceylan Civciv Cırcır böceği Çakal Çita Çekirge Çulluk Deve Domuz Dana Denizatı Eşek Engerek Fil Fare Fok Flamingo Geyik Goril Güvercin Gergedan Horoz Hamsi Hindi Hipopotam Istakoz İnek İguana İpek böceği İspinoz Kedi Köpek Kartal Kaplan Leylek Leopar Lama Lemur Maymun Martı Mors Manda Narval Nandu Nar bülbülü Ornitorenk Orkinos Orka Ördek Örümcek Öküz Panda Penguen Papağan Pelikan Rakun Ren geyiği Ringa Serçe Sincap Sığır Su aygırı Şahin Şempanze Şebek Tavşan Tilki Timsah Turna Uskumru Uğur böceği Uçan sincap Ulu doğan Üveyik Vaşak Vatoz Varan Yunus Yılan Yengeç Yarasa Zebra Zürafa Zargana',
    plant: 'Ardıç Akasya Ayçiçeği Avokado Begonya Biberiye Buğday Böğürtlen Ceviz Çam Çınar Çilek Çiğdem Defne Domates Dut Dereotu Elma Erik Eğrelti otu Enginar Fındık Fasulye Fesleğen Fıstık Gül Gelincik Greyfurt Gardenya Havuç Hurma Hanımeli Hıyar Ihlamur Ispanak Isırgan Itır İncir İğde İris Kavak Kestane Karanfil Kiraz Lale Limon Lavanta Lahana Menekşe Muz Mısır Mantar Nane Nar Nergis Nohut Orkide Ortanca Okaliptüs Ökse otu Ödağacı Papatya Patates Pırasa Portakal Roka Rezene Reyhan Sarmaşık Selvi Söğüt Soğan Şeftali Şalgam Şakayık Turp Turunç Tarçın Tere Uludağ göknarı Unutma beni Üzüm Üvez Üçgül Vişne Vanilya Yasemin Yonca Yulaf Yosun Zambak Zeytin Zakkum Zencefil',
    thing: 'Ayna Anahtar Abajur Ataş Bardak Bıçak Battaniye Bavul Cetvel Cımbız Cüzdan Cezve Çatal Çanta Çekiç Çaydanlık Dolap Defter Düdük Dürbün Eldiven Elek Etek Etajer Fırça Fincan Fener Fermuar Gözlük Gömlek Gitar Gardırop Halı Havlu Hoparlör Harita Iskarpela Izgara Isıtıcı İğne İskemle İp İbrik Kalem Kitap Koltuk Kaşık Lamba Lastik Levha Leğen Masa Makas Mendil Merdiven Nal Nargile Nota defteri Nihale Oklava Ocak Oje Ok Önlük Örtü Örs Ölçek Perde Pil Pergel Pense Radyo Raf Raptiye Rende Saat Sandalye Sepet Silgi Şemsiye Şişe Şapka Şamdan Tabak Tarak Tencere Terazi Uçurtma Ustura Uzatma kablosu Ut Ütü Üçayak Üflemeli çalgı Vazo Vida Vantilatör Valiz Yastık Yelpaze Yorgan Yüzük Zımba Zil Zarf Zincir',
    country: 'Almanya Arjantin Avustralya Azerbaycan Belçika Brezilya Bulgaristan Cezayir Cibuti Çin Çekya Çad Danimarka Dominika Ermenistan Estonya Endonezya Etiyopya Fransa Finlandiya Fas Filipinler Gürcistan Güney_Kore Gana Guatemala Hollanda Hindistan Hırvatistan Irak İspanya İtalya İran İsveç Kanada Küba Kenya Katar Libya Lübnan Letonya Litvanya Macaristan Meksika Mısır Malta Norveç Nepal Nijerya Nijer Özbekistan Portekiz Polonya Peru Pakistan Romanya Rusya Ruanda Suriye Sırbistan Senegal Slovakya Şili Türkiye Tunus Tayland Tayvan Ukrayna Uruguay Umman Uganda Ürdün Venezuela Vietnam Vatikan Yunanistan Yemen Yeni_Zelanda Zambiya Zimbabve',
    job: 'Avukat Aşçı Astronot Arkeolog Berber Bakkal Bahçıvan Bankacı Cerrah Camcı Cankurtaran Çiftçi Çoban Çilingir Çevirmen Doktor Dişçi Dalgıç Dansçı Eczacı Elektrikçi Emlakçı Editör Fotoğrafçı Fırıncı Futbolcu Garson Gazeteci Gemici Grafiker Hemşire Hakim Heykeltıraş Hamal İtfaiyeci İşçi İmam İnşaatçı Kasap Kaptan Kuaför Kasiyer Lokantacı Laborant Lojistikçi Mimar Marangoz Mühendis Manav Noter Nalbant Nakliyeci Oyuncu Otelci Orman bekçisi Öğretmen Öğretim üyesi Örgücü Polis Pilot Postacı Psikolog Ressam Rehber Reklamcı Radyocu Şoför Şarkıcı Şair Savcı Sekreter Sporcu Terzi Tesisatçı Tamirci Turizmci Uzman Uçuş görevlisi Ustabaşı Üretici Ütücü Veteriner Vinç operatörü Vergi memuru Yazar Yazılımcı Yönetmen Yargıç Zabıta Ziraatçı Zanaatkar',
    food: 'Aşure Ayran aşı Ayva tatlısı Baklava Börek Bulgur pilavı Bazlama Cacık Cevizli sucuk Cağ kebabı Çorba Çiğ köfte Çılbır Çökelek Dolma Döner Dondurma Düğün çorbası Ekmek Ezogelin çorbası Erişte Etli ekmek Fava Fırın makarna Fasulye Fındık ezmesi Gözleme Güveç Güllaç Gavurdağı salatası Hamburger Humus Helva Hoşaf Ispanaklı börek Ispanak Islak kek Izgara köfte İskender İçli köfte İmam bayıldı İrmik helvası Kebap Künefe Karnıyarık Köfte Lahmacun Lokum Lokma Levrek buğulama Mantı Menemen Makarna Musakka Nohut Noodle Nar ekşili salata Omlet Orman kebabı Oğlak tandır Ördek kızartması Pilav Pizza Pide Pişmaniye Revani Ravioli Risotto Rosto Sarma Simit Sütlaç Salata Şiş kebap Şakşuka Şekerpare Şehriye çorbası Tantuni Tarhana Tiramisu Tulumba Un helvası Un kurabiyesi Üzüm hoşafı Üzümlü kek Vişneli ekmek kadayıfı Vezir parmağı Yaprak sarma Yahni Yoğurt Yumurta Zeytin Zeytinyağlı fasulye Zerde',
  },
  en: {
    name: 'Alice Adam Amy Aaron Ben Bella Brian Beth Chloe Charlie Clara Chris Daniel Daisy David Diana Emma Ethan Ella Eric Fiona Frank Freya Felix George Grace Gina Gary Hannah Henry Harry Holly Isaac Isla Ian Ivy Jack Julia James Jane Kate Kevin Kyle Kim Liam Lucy Leo Laura Mia Mark Maria Max Noah Nora Nathan Nina Oliver Olivia Oscar Owen Paul Penny Peter Poppy Rachel Ryan Rose Robert Sarah Sam Sophia Simon Thomas Tina Toby Tara Ursula Uma Uri Victor Vera Violet Vincent William Wendy Walter Willow Yvonne Yasmin York Yuri',
    city: 'Athens Amsterdam Austin Ankara Berlin Boston Barcelona Bristol Cairo Chicago Copenhagen Cardiff Dublin Dallas Delhi Denver Edinburgh Essen Eindhoven Florence Frankfurt Fresno Geneva Glasgow Granada Helsinki Houston Hamburg Hanoi Istanbul Izmir Indianapolis Jakarta Jerusalem Johannesburg Kyoto Kiev Kraków London Lisbon Liverpool Lyon Madrid Miami Munich Milan Naples Nairobi Nashville Nice Oslo Oxford Orlando Osaka Paris Prague Phoenix Porto Rome Riga Rotterdam Reykjavik Seoul Sydney Seattle Stockholm Tokyo Toronto Tunis Turin Utrecht Ulm Udine Vienna Venice Valencia Vancouver Warsaw Wellington Washington York Yokohama Yerevan',
    animal: 'Ant Alligator Antelope Bear Bat Beaver Buffalo Cat Camel Cow Cheetah Dog Dolphin Duck Deer Elephant Eagle Eel Emu Fox Frog Falcon Flamingo Goat Giraffe Gorilla Goose Horse Hippo Hamster Hawk Iguana Impala Ibex Jaguar Jellyfish Jackal Kangaroo Koala Kingfisher Kiwi Lion Leopard Lizard Lobster Monkey Moose Mouse Mole Newt Narwhal Nightingale Octopus Owl Otter Ostrich Panda Penguin Parrot Pig Rabbit Raccoon Rhino Rat Snake Shark Seal Swan Tiger Turtle Toad Turkey Urchin Uakari Vulture Viper Vole Whale Wolf Walrus Wombat Yak Yellowhammer',
    plant: 'Apple Aloe Acacia Asparagus Basil Bamboo Birch Banana Cactus Carrot Cherry Clover Daisy Daffodil Dill Date palm Elm Eucalyptus Eggplant Fern Fig Fir Foxglove Garlic Grape Ginger Geranium Hazel Holly Hyacinth Hemp Iris Ivy Ironwood Jasmine Juniper Jackfruit Kale Kelp Kiwi Lavender Lily Lemon Lettuce Maple Mint Moss Mango Nettle Narcissus Nutmeg Oak Orchid Olive Onion Palm Pine Poppy Potato Rose Rosemary Rice Radish Sunflower Spinach Sage Strawberry Tulip Tomato Thyme Turnip Umbrella plant Umbrella pine Violet Vanilla Vine Willow Wheat Walnut Watermelon Yew Yam Yucca',
    thing: 'Anchor Apron Alarm clock Axe Bag Bottle Book Brush Chair Clock Cup Candle Desk Door Drum Dice Envelope Eraser Earring Engine Fork Flag Fan Flute Glass Guitar Glove Globe Hammer Hat Helmet Harp Iron Ink Icebox Jar Jacket Jug Jewel Key Kettle Knife Kite Lamp Ladder Lock Lens Mirror Mug Map Mop Needle Notebook Net Napkin Oven Oar Oboe Organ Pen Plate Pillow Pan Ring Rope Radio Ruler Spoon Scissors Sofa Soap Table Towel Tent Torch Umbrella Ukulele Urn Vase Violin Vest Van Wallet Watch Wheel Whistle Yo-yo Yarn Yoga mat',
    country: 'Argentina Austria Australia Albania Brazil Belgium Bulgaria Bolivia Canada China Croatia Cuba Denmark Dominica Djibouti Egypt Estonia Ecuador Ethiopia France Finland Fiji Germany Greece Ghana Georgia Hungary Honduras Haiti India Italy Ireland Iceland Japan Jamaica Jordan Kenya Kuwait Kazakhstan Lebanon Latvia Libya Lithuania Mexico Morocco Malta Mongolia Norway Nepal Nigeria Netherlands Oman Portugal Poland Peru Pakistan Romania Russia Rwanda Spain Sweden Serbia Senegal Turkey Thailand Tunisia Tanzania Ukraine Uruguay Uganda Uzbekistan Vietnam Venezuela Vanuatu Wales Yemen',
    job: 'Actor Architect Astronaut Accountant Baker Barber Butcher Builder Chef Carpenter Cashier Captain Doctor Dentist Driver Dancer Engineer Electrician Editor Farmer Firefighter Florist Fisherman Gardener Guard Guide Hairdresser Historian Hotelier Illustrator Inspector Interpreter Journalist Judge Jeweller Joiner Knitter Kitchen porter Lawyer Librarian Lifeguard Lecturer Musician Mechanic Model Miner Nurse Nanny Novelist Optician Officer Office clerk Pilot Painter Plumber Police officer Reporter Receptionist Referee Ranger Singer Scientist Sailor Soldier Teacher Tailor Translator Taxi driver Usher Undertaker Vet Violinist Vicar Waiter Writer Welder Weaver Yoga teacher Youth worker',
    food: 'Apple pie Avocado toast Almonds Burger Bread Bacon Brownie Cheese Cake Curry Cereal Doughnut Dumplings Dates Dal Eggs Eclair Enchilada Fries Fish Fudge Falafel Granola Gnocchi Garlic bread Goulash Honey Hummus Hot dog Ham Ice cream Irish stew Icing Jam Jelly Jambalaya Kebab Ketchup Korma Kimchi Lasagne Lentil soup Lobster Lamb Meatballs Muffin Mashed potatoes Moussaka Noodles Nachos Nuggets Omelette Olives Onion rings Oatmeal Pizza Pasta Pancakes Paella Rice Ravioli Risotto Ramen Soup Salad Sushi Sandwich Taco Toast Tiramisu Tofu Udon Upside-down cake Vegetable soup Vanilla custard Veal Waffles Wrap Walnuts Watermelon Yogurt Yorkshire pudding Yam fries',
  },
};

/** Entries are separated by spaces; a word in lower case belongs to the entry before it, `_` joins two capitalised words. */
export function entries(lang: 'tr' | 'en', column: Column): string[] {
  const out: string[] = [];
  const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
  for (const w of BOOK[lang][column].split(' ')) {
    const first = w.charAt(0);
    if (out.length > 0 && first === first.toLocaleLowerCase(locale)) out[out.length - 1] += ` ${w}`;
    else out.push(w.replace(/_/g, ' '));
  }
  return out;
}

const index = new Map<string, { all: Set<string>; byLetter: Map<string, string[]> }>();

function indexOf(lang: 'tr' | 'en', column: Column) {
  const key = `${lang}.${column}`;
  let e = index.get(key);
  if (!e) {
    const locale = lang === 'tr' ? 'tr-TR' : 'en-US';
    const list = entries(lang, column);
    const byLetter = new Map<string, string[]>();
    for (const w of list) {
      const l = w.charAt(0).toLocaleUpperCase(locale);
      byLetter.set(l, [...(byLetter.get(l) ?? []), w]);
    }
    e = { all: new Set(list.map((w) => w.normalize('NFC').toLocaleLowerCase(locale))), byLetter };
    index.set(key, e);
  }
  return e;
}

/** Known answers of a column for a letter (upper case, as in `LETTERS`). */
export const bookWords = (lang: 'tr' | 'en', column: Column, letter: string): readonly string[] => indexOf(lang, column).byLetter.get(letter) ?? [];

/** `word` must already be normalised (`normal`). */
export const inBook = (lang: 'tr' | 'en', column: Column, word: string): boolean => word !== '' && indexOf(lang, column).all.has(word);
