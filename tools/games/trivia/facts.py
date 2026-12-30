"""Facts for Bil Bakalım that a machine can check: tools/games/trivia/facts.json, from Wikidata (CC0).

  python3 tools/games/trivia/facts.py       asks Wikidata again and writes the file; tools/games/content.py makes the questions out of it

What is asked about is chosen here by hand, by how well it is known (1 easy .. 3 hard); the answer and both languages come from Wikidata. A thing with no answer, or with
more than one, is left out and named, so nothing doubtful is asked.
"""
import concurrent.futures
import json
import pathlib
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
API = "https://query.wikidata.org/sparql"

CAPITALS = {
    1: "Germany;France;Italy;Spain;Greece;United Kingdom;Russia;Japan;China;Egypt;Azerbaijan;Portugal;Bulgaria;Austria;Hungary;Netherlands;Belgium;Sweden;Norway;Denmark;Iran;Iraq;Syria;Ukraine;Romania;Poland;Argentina;Mexico;South Korea",
    2: "Georgia (country);Armenia;Serbia;Croatia;Albania;North Macedonia;Bosnia and Herzegovina;Finland;Republic of Ireland;Iceland;Czech Republic;Slovakia;Slovenia;Estonia;Latvia;Lithuania;Belarus;Moldova;Lebanon;Jordan;Saudi Arabia;Qatar;Pakistan;Afghanistan;India;Thailand;Vietnam;Indonesia;Philippines;Canada;Cuba;Brazil;Peru;Chile;Colombia;Venezuela;Morocco;Tunisia;Algeria;Libya;Kenya;Ethiopia;Nigeria;Australia;New Zealand;Uzbekistan;Turkmenistan;Kyrgyzstan;Kazakhstan;North Korea;Montenegro;Kosovo;Cyprus;Malta;Switzerland",
    3: "Mongolia;Nepal;Bangladesh;Cambodia;Laos;Myanmar;Bhutan;Tajikistan;Ecuador;Uruguay;Paraguay;Costa Rica;Panama;Jamaica;Dominican Republic;Haiti;Honduras;Guatemala;Nicaragua;Senegal;Ghana;Uganda;Rwanda;Zambia;Zimbabwe;Namibia;Botswana;Madagascar;Mozambique;Angola;Mali;Somalia;Sudan;Chad;Oman;Yemen;Kuwait;Bahrain;Fiji;Papua New Guinea;Cameroon;Liberia",
}
CURRENCY = {1: "United States;United Kingdom;Japan;Germany;Russia", 2: "China;India;Switzerland;Mexico;South Korea;Azerbaijan;Poland;Hungary;Czech Republic;Sweden;Israel;Brazil;Ukraine;Romania", 3: "Thailand;Vietnam;South Africa;Morocco;Georgia (country);Armenia;Albania;Indonesia;Malaysia;Peru;Mongolia;Nigeria;Bangladesh;Kazakhstan"}
PLACES = {
    1: "Eiffel Tower;Colosseum;Big Ben;Statue of Liberty;Great Wall of China;Taj Mahal;Leaning Tower of Pisa;Great Pyramid of Giza;Acropolis of Athens;Sagrada Família;Mount Fuji;Sydney Opera House;Christ the Redeemer (statue);Louvre;Brandenburg Gate;Saint Basil's Cathedral;Grand Canyon;Stonehenge;Buckingham Palace;Burj Khalifa",
    2: "Machu Picchu;Petra;Chichen Itza;Angkor Wat;Alhambra;Neuschwanstein Castle;Golden Gate Bridge;Mount Kilimanjaro;Mont-Saint-Michel;Prague Castle;Niagara-on-the-Lake;Charles Bridge;Edinburgh Castle;Uluru;Table Mountain;Petronas Towers;Forbidden City;Hermitage Museum;Rijksmuseum;Uffizi;Museo del Prado;Mount Etna;Mount Vesuvius;Matterhorn;Lake Como;Loch Ness;Atomium;Schönbrunn Palace;Hungarian Parliament Building;Plitvice Lakes National Park;Mount Rushmore;Alcatraz Island;Pompeii;Mount Ararat;Santorini;Ibiza;Bali;Persepolis;Abu Simbel;Space Needle",
    3: "Borobudur;Tikal;Lalibela;Moai;Nazca Lines;Bagan;Sigiriya;Potala Palace;Meteora;Blue Lagoon (geothermal spa);Geirangerfjord;Cliffs of Moher;Giant's Causeway;Preikestolen;Salar de Uyuni;Angel Falls;Torres del Paine National Park;Carthage;Leptis Magna;Palmyra;Baalbek;Hampi;Hashima Island;Ha Long Bay;Milford Sound;Kakadu National Park;Timbuktu;Zanzibar;Gyeongbokgung;Bran Castle;Rila Monastery;Stari Most;Trakai Island Castle;Wawel Castle;Dead Vlei;Registan",
}
ELEMENTS = {1: "Oxygen;Hydrogen;Iron;Gold;Silver;Carbon;Nitrogen;Calcium;Helium;Sodium;Copper", 2: "Potassium;Mercury (element);Lead;Tin;Zinc;Magnesium;Chlorine;Aluminium;Silicon;Phosphorus;Sulfur;Iodine;Uranium;Neon;Fluorine;Platinum;Nickel;Lithium;Titanium", 3: "Tungsten;Antimony;Manganese;Arsenic;Bismuth;Krypton;Xenon;Boron;Beryllium;Cobalt;Chromium;Barium;Strontium;Radium;Plutonium;Bromine;Selenium;Argon;Gallium;Germanium;Palladium"}
PAINTINGS = {
    1: "Mona Lisa;The Starry Night;Guernica (Picasso);The Last Supper (Leonardo);The Scream;The Persistence of Memory",
    2: "Girl with a Pearl Earring;The Night Watch;The Birth of Venus;The Kiss (Klimt);Las Meninas;The Creation of Adam;Sunflowers (Van Gogh series);Impression, Sunrise;The School of Athens;The Tortoise Trainer;Les Demoiselles d'Avignon;Liberty Leading the People;Café Terrace at Night;American Gothic;The Son of Man;The Potato Eaters;Whistler's Mother;The Milkmaid (Vermeer)",
    3: "The Garden of Earthly Delights;Arnolfini Portrait;Nighthawks (Hopper);The Raft of the Medusa;Wanderer above the Sea of Fog;A Sunday on La Grande Jatte;The Third of May 1808;Saturn Devouring His Son;Primavera (Botticelli);Olympia (Manet);Le Déjeuner sur l'herbe;Bal du moulin de la Galette;The Swing (Fragonard);The Anatomy Lesson of Dr. Nicolaes Tulp;The Calling of Saint Matthew (Caravaggio);Judith Slaying Holofernes (Artemisia Gentileschi, Florence);Luncheon of the Boating Party;The Card Players;Portrait of Adele Bloch-Bauer I;Black Square (painting);Composition VIII;The Ambassadors (Holbein);The Hay Wain;The Fighting Temeraire;Christina's World;The Two Fridas;Campbell's Soup Cans;The Treachery of Images;Lady with an Ermine;Sistine Madonna;The Gleaners;The Dream (Rousseau)",
}
BOOKS = {
    1: "Romeo and Juliet;Hamlet;Les Misérables;The Little Prince;Crime and Punishment;Don Quixote;Animal Farm;Harry Potter and the Philosopher's Stone;The Lord of the Rings;War and Peace;My Name Is Red;Madonna in a Fur Coat;Memed, My Hawk",
    2: "Nineteen Eighty-Four;Anna Karenina;The Brothers Karamazov;The Metamorphosis;The Stranger (Camus novel);Pride and Prejudice;The Great Gatsby;Moby-Dick;Dracula;Frankenstein;The Hobbit;The Adventures of Tom Sawyer;Gulliver's Travels;Robinson Crusoe;Oliver Twist;Around the World in Eighty Days;Twenty Thousand Leagues Under the Seas;The Hunchback of Notre-Dame;The Count of Monte Cristo;The Three Musketeers;Alice's Adventures in Wonderland;The Picture of Dorian Gray;Of Mice and Men;The Grapes of Wrath;The Old Man and the Sea;The Alchemist (novel);The Name of the Rose;One Hundred Years of Solitude;The Da Vinci Code;Snow (Pamuk novel);The Museum of Innocence;The White Castle;Wuthering Heights;Jane Eyre;Little Women;To Kill a Mockingbird;The Catcher in the Rye;Lord of the Flies;Brave New World;Fahrenheit 451;The Hunger Games (novel);Twilight (Meyer novel);The Time Regulation Institute;A Mind at Peace;The Disconnected;Macbeth;Othello;Faust;The Trial;White Nights (short story);The Idiot;Dead Souls;Fathers and Sons (novel);The Cherry Orchard",
    3: "Ulysses (novel);In Search of Lost Time;The Magic Mountain;Steppenwolf (novel);Siddhartha (novel);The Plague (novel);Nausea (novel);Love in the Time of Cholera;The Sound and the Fury;Mrs Dalloway;Heart of Darkness;The Master and Margarita;Doctor Zhivago (novel);Lolita;The Unbearable Lightness of Being;The Tin Drum;Blindness (novel);Invisible Cities;If on a winter's night a traveler;The Kite Runner;Life of Pi;The Handmaid's Tale;Norwegian Wood (novel);Kafka on the Shore;Dune (novel);Foundation (Asimov novel);Slaughterhouse-Five;A Clockwork Orange (novel);Catch-22;On the Road;The Bell Jar;Things Fall Apart;The Divine Comedy;The Decameron;Paradise Lost;The Canterbury Tales;The Aeneid;Candide;The Sorrows of Young Werther;Madame Bovary;The Red and the Black;Germinal (novel);Waiting for Godot;A Doll's House;Death of a Salesman;A Streetcar Named Desire;Middlemarch;Great Expectations;The War of the Worlds;Treasure Island;The Shining (novel)",
}
FILMS = {
    1: "Titanic (1997 film);Jurassic Park (film);E.T. the Extra-Terrestrial;Avatar (2009 film);Inception;Pulp Fiction;The Godfather;Jaws (film);Star Wars (film);Psycho (1960 film);Interstellar (film);Home Alone",
    2: "The Dark Knight;Schindler's List;Fight Club;Forrest Gump;Gladiator (2000 film);The Matrix;Back to the Future;The Lord of the Rings: The Fellowship of the Ring;The Shining (film);2001: A Space Odyssey;Kill Bill: Volume 1;Django Unchained;Goodfellas;Taxi Driver;The Wolf of Wall Street (2013 film);Shutter Island (film);Saving Private Ryan;Alien (film);Blade Runner;Edward Scissorhands;Spirited Away;Life Is Beautiful;The Pianist (2002 film);Once Upon a Time in Anatolia;Winter Sleep (film);Oldboy (2003 film);Parasite (2019 film);Oppenheimer (film);Dunkirk (2017 film);Memento (film);Se7en;The Truman Show;The Shawshank Redemption;The Green Mile (film);A Beautiful Mind (film);Mad Max: Fury Road;Get Out;La La Land;Whiplash (2014 film);Joker (2019 film);The Sixth Sense;Barbie (film);The Grand Budapest Hotel;Reservoir Dogs;Rear Window;Vertigo (film);The Birds (film);City Lights;Modern Times (film);My Neighbor Totoro;The Terminator;Terminator 2: Judgment Day;Aliens (film);The Silence of the Lambs (film);Black Swan (film);Requiem for a Dream;Coraline (film);Pan's Labyrinth",
    3: "Citizen Kane;Seven Samurai;Rashomon;The Seventh Seal;Persona (1966 film);8½;La Dolce Vita;Bicycle Thieves;Breathless (1960 film);The 400 Blows;Metropolis (1927 film);Stalker (1979 film);Solaris (1972 film);Andrei Rublev (film);Battleship Potemkin;Amélie;Trainspotting (film);Fargo (1996 film);No Country for Old Men;The Big Lebowski;Mulholland Drive (film);Blue Velvet (film);Chinatown (1974 film);Apocalypse Now;Platoon (film);Full Metal Jacket;Barry Lyndon;Dr. Strangelove;Raging Bull;There Will Be Blood;Magnolia (film);In the Mood for Love;Chungking Express;Crouching Tiger, Hidden Dragon;Amores perros;Birdman (film);The Revenant (2015 film);Gravity (2013 film);Roma (2018 film);Close-Up (1990 film);Taste of Cherry;A Separation;Head-On (film);Yol;Three Monkeys;Distant (film);Dogville;Dancer in the Dark;The White Ribbon;Amour (2012 film);Good Bye, Lenin!;Run Lola Run;Sunset Boulevard (film);Some Like It Hot;Casablanca (film);Lawrence of Arabia (film);West Side Story (1961 film);Singin' in the Rain",
}
WORKS = {
    1: "The Four Seasons (Vivaldi);Swan Lake;Für Elise;The Nutcracker",
    2: "The Magic Flute;Don Giovanni;The Marriage of Figaro;Carmen;La traviata;Aida;The Barber of Seville;Boléro;Peter and the Wolf;The Blue Danube;Ride of the Valkyries;Symphony No. 9 (Beethoven);Moonlight Sonata;Rondo alla turca;Romeo and Juliet (Prokofiev);Scheherazade (Rimsky-Korsakov);Flight of the Bumblebee;Turandot;La bohème;Tosca;Madama Butterfly",
    3: "The Rite of Spring;The Planets;Carmina Burana (Orff);Pictures at an Exhibition;Peer Gynt (Grieg);Rhapsody in Blue;Brandenburg Concertos;Messiah (Handel);The Creation (Haydn);Symphonie fantastique;Finlandia;Má vlast;New World Symphony;Clair de lune (Debussy);Gymnopédies;Nabucco;Rigoletto;Tristan und Isolde;The Firebird;Water Music;Radetzky March;Canon in D;Sabre Dance;Enigma Variations;Also sprach Zarathustra;Danse macabre (Saint-Saëns);The Carnival of the Animals;Adagio for Strings;The Tales of Hoffmann;Fidelio",
}
GAMES = {
    1: "Minecraft;Grand Theft Auto V;Fortnite;Super Mario Bros.;Pac-Man;Candy Crush Saga;Angry Birds;League of Legends",
    2: "The Witcher 3: Wild Hunt;Red Dead Redemption 2;The Legend of Zelda: Breath of the Wild;Half-Life (video game);Counter-Strike: Global Offensive;Portal (video game);World of Warcraft;Overwatch (video game);Diablo III;Assassin's Creed (video game);Fallout 3;The Elder Scrolls V: Skyrim;The Last of Us;God of War (2018 video game);Resident Evil (1996 video game);Street Fighter II;Space Invaders;Pong;Valorant;Among Us;Clash of Clans;The Sims (video game);Elden Ring;Dark Souls (video game);Cyberpunk 2077;Metal Gear Solid (1998 video game);Final Fantasy VII;Doom (1993 video game);Mass Effect (video game);Rocket League;Dota 2;Mount & Blade;Terraria;Stardew Valley;Hollow Knight",
    3: "BioShock;Dishonored;Shadow of the Colossus;Journey (2012 video game);Disco Elysium;Hades (video game);Celeste (video game);Undertale;Limbo (video game);Cuphead;Baldur's Gate 3;Death Stranding;Bloodborne;Myst;Prince of Persia (1989 video game);Lemmings (video game);Command & Conquer (1995 video game);Civilization (video game);Outer Wilds;Control (video game)",
}
CLUBS = {
    1: "FC Barcelona;Real Madrid CF;Manchester United F.C.;Liverpool F.C.;FC Bayern Munich;Juventus FC;Paris Saint-Germain FC;AC Milan;AFC Ajax;Borussia Dortmund",
    2: "SL Benfica;FC Porto;Sporting CP;PSV Eindhoven;Feyenoord;Celtic F.C.;Olympiacos F.C.;Panathinaikos F.C.;FC Shakhtar Donetsk;FC Dynamo Kyiv;Boca Juniors;Club Atlético River Plate;Santos FC;Atlético Madrid;SSC Napoli;Olympique de Marseille;FC Basel;Club Brugge KV;R.S.C. Anderlecht;SK Slavia Prague;AC Sparta Prague;FC Red Bull Salzburg;GNK Dinamo Zagreb;Red Star Belgrade;Al Ahly SC;Qarabağ FK",
    3: "Malmö FF;Rosenborg BK;F.C. Copenhagen;IFK Göteborg;Ferencvárosi TC;Legia Warsaw;FC Steaua București;Ludogorets Razgrad;PFC CSKA Sofia;ŠK Slovan Bratislava;NK Maribor;HJK Helsinki;BATE Borisov;Maccabi Tel Aviv F.C.;Al Hilal SFC;Zamalek SC;Wydad AC;Esperance Sportive de Tunis;Kaizer Chiefs F.C.;Club América;C.D. Guadalajara;LA Galaxy;Colo-Colo;Peñarol;Olimpia Asunción;Alianza Lima;Atlético Nacional;Urawa Red Diamonds;Jeonbuk Hyundai Motors",
}
BANDS = {
    1: "The Beatles;Queen (band);ABBA;BTS;Rammstein;Coldplay;Shakira;Rihanna;Adele;Justin Bieber",
    2: "U2;AC/DC;Scorpions (band);Metallica;Pink Floyd;Led Zeppelin;The Rolling Stones;Daft Punk;A-ha;Roxette;Nirvana (band);Radiohead;Bob Marley;Björk;Enrique Iglesias;Céline Dion;Edith Piaf;Luciano Pavarotti;Andrea Bocelli;Eros Ramazzotti;Julio Iglesias;The Weeknd;Drake (musician);Dua Lipa;Ed Sheeran;Bad Bunny;Blackpink;Måneskin;Iron Maiden;Muse (band);Julio Iglesias;Umm Kulthum;Fairuz;Avicii;David Guetta;Tiësto;Kraftwerk;Stromae;Lorde;Sia",
    3: "Sigur Rós;Nightwish;Sepultura;Opeth;Dimmu Borgir;Gojira (band);Angra (band);Phoenix (band);Air (French band);Tame Impala;Arcade Fire;Rush (band);The Cranberries;Tokio Hotel;Modern Talking;Boney M.;Ace of Base;Europe (band);The Cardigans;Kings of Convenience;Cesária Évora;Fela Kuti;Miriam Makeba;Rodrigo y Gabriela;Buena Vista Social Club;Gipsy Kings;Vangelis;Astor Piazzolla;Zaz (singer);Manu Chao;In Flames;HIM (Finnish band);Lordi;Bathory (band);Kreator",
}
COMPANIES = {
    1: "Samsung;Apple Inc.;Toyota;BMW;Volkswagen;Google;Microsoft;Nokia;IKEA;Sony;Mercedes-Benz;Ferrari",
    2: "Huawei;Xiaomi;LG;Nintendo;Philips;Spotify;Siemens;Bosch (company);Hyundai Motor Company;Renault;Volvo;Skype;Adidas;Nike, Inc.;Canon Inc.;Panasonic;Lenovo;Asus;TikTok;Telegram (software);SAP;Ericsson;Intel;Nvidia;Peugeot;Fiat;Škoda Auto;Dacia;Lego;Nestlé;Zara (retailer);H&M;Rolex;Logitech;Arçelik;Vestel;Kia;Honda;Lamborghini;Porsche",
    3: "BlackBerry Limited;ASML Holding;TSMC;Acer Inc.;HTC;Foxconn;Kaspersky Lab;Avast;ESET;Bitdefender;Shopify;Ubisoft;CD Projekt;Rovio Entertainment;Supercell (company);SEAT;Tata Motors;Infosys;Opera (company);Bang & Olufsen;Garmin;Husqvarna;TomTom;Wise (company);Bolt (company);SoundCloud;Deezer;Unity Technologies;Mojang Studios;Yandex",
}
EVENTS = {
    1: "Fall of the Berlin Wall;Apollo 11;Sinking of the Titanic;Proclamation of the Republic of Turkey;Fall of Constantinople;Battle of Manzikert;Chernobyl disaster",
    2: "Storming of the Bastille;Assassination of John F. Kennedy;Assassination of Archduke Franz Ferdinand;Battle of Waterloo;Attack on Pearl Harbor;Normandy landings;Battle of Mohács;United States Declaration of Independence;Treaty of Lausanne;Assassination of Julius Caesar;Magna Carta;Assassination of Abraham Lincoln;Battle of Ankara;Battle of Lepanto;Battle of Kosovo;Battle of Nicopolis;Battle of Stalingrad;Great Fire of London;September 11 attacks;Atomic bombings of Hiroshima and Nagasaki;October Revolution;Battle of the Sakarya;Battle of Varna;Battle of Chaldiran;Battle of Preveza;Wall Street crash of 1929;Suez Crisis;Cuban Missile Crisis;Boston Tea Party",
    3: "Battle of Hastings;Battle of Trafalgar;Battle of Gettysburg;Battle of Austerlitz;Defenestrations of Prague;Peace of Westphalia;Treaty of Karlowitz;Treaty of Küçük Kaynarca;Battle of Agincourt;Battle of Poitiers;Battle of Tours;Battle of Marathon;Battle of Thermopylae;Battle of Gaugamela;Battle of Cannae;Battle of Actium;Battle of Kosovo (1448);Battle of Ayn Jalut;Battle of Köse Dağ;Battle of Myriokephalon;Edict of Nantes;St. Bartholomew's Day massacre;Congress of Berlin;Battle of Marj Dabiq;Battle of Ridaniya;Auspicious Incident;Edict of Gülhane;1755 Lisbon earthquake;Berlin Conference;Tunguska event;Battle of Verdun;Munich Agreement;Bandung Conference;Prague Spring;Carnation Revolution;1980 Turkish coup d'état;Good Friday Agreement;Hindenburg disaster;Battle of Pavia;Diet of Worms",
}
SONGS = {
    1: "Bohemian Rhapsody;Billie Jean;Imagine (song);Smells Like Teen Spirit;Shape of You;Despacito;Gangnam Style;Hey Jude;Let It Be (song);We Will Rock You;Rolling in the Deep;Someone like You (Adele song);Waka Waka (This Time for Africa);Happy (Pharrell Williams song);Believer (Imagine Dragons song);Bad Guy (song);Blinding Lights;Poker Face (song);Umbrella (song);Baby (Justin Bieber song)",
    2: "Hotel California;Stairway to Heaven;Purple Rain (song);Like a Virgin (song);Like a Rolling Stone;(I Can't Get No) Satisfaction;Yesterday (song);Wonderwall (song);Creep (Radiohead song);Zombie (The Cranberries song);Losing My Religion;Nothing Else Matters;Wind of Change (Scorpions song);Still Loving You;The Final Countdown (song);Take On Me;Africa (Toto song);Sweet Child o' Mine;November Rain;Back in Black (song);Highway to Hell (song);Paranoid (Black Sabbath song);Smoke on the Water;Another Brick in the Wall;Wish You Were Here (Pink Floyd song);Viva la Vida;Yellow (Coldplay song);Seven Nation Army;Numb (Linkin Park song);In the End;Lose Yourself;Without Me (Eminem song);Crazy in Love;Single Ladies (Put a Ring on It);Halo (Beyoncé song);Toxic (song);...Baby One More Time (song);Wannabe (song);Barbie Girl;Dancing Queen;Mamma Mia (ABBA song);My Heart Will Go On;I Will Survive;Stayin' Alive;Thriller (song);Beat It;Wake Me Up (Avicii song);Titanium (song);Get Lucky (Daft Punk song);Uptown Funk;Royals (song);Chandelier (song);Shake It Off;Blank Space;Wrecking Ball (Miley Cyrus song);Firework (song);Dynamite (BTS song);Levitating (song);Flowers (Miley Cyrus song);As It Was;Take Me to Church;Counting Stars;Radioactive (Imagine Dragons song);Viva la Vida;Somebody That I Used to Know;Pumped Up Kicks;Clint Eastwood (song);Feel Good Inc.;Sweet Dreams (Are Made of This);Personal Jesus;Enjoy the Silence;Every Breath You Take;Roxanne (The Police song);With or Without You;One (U2 song);No Woman, No Cry;La Vie en rose;Space Oddity;Life on Mars (song);Go Your Own Way;Livin' on a Prayer;It's My Life (Bon Jovi song);Time to Say Goodbye;Careless Whisper;Last Christmas;Wake Me Up When September Ends;Boulevard of Broken Dreams (Green Day song)",
}
ATHLETES = {
    1: "Cristiano Ronaldo;Lionel Messi;Michael Jordan;LeBron James;Roger Federer;Rafael Nadal;Usain Bolt;Muhammad Ali;Mike Tyson;Michael Schumacher;Naim Süleymanoğlu;Serena Williams;Tiger Woods;Diego Maradona;Garry Kasparov;Michael Phelps;Novak Djokovic;Lewis Hamilton;Kobe Bryant;Arda Güler",
    2: "Magnus Carlsen;Ayrton Senna;Valentino Rossi;Nadia Comăneci;Simone Biles;Katie Ledecky;Maria Sharapova;Andre Agassi;Pete Sampras;Steffi Graf;Carl Lewis;Mo Farah;Eliud Kipchoge;Yelena Isinbayeva;Sergey Bubka;Lance Armstrong;Eddy Merckx;Tadej Pogačar;Wayne Gretzky;Tom Brady;Babe Ruth;Hidayet Türkoğlu;Mehmet Okur;Alperen Şengün;Shaquille O'Neal;Stephen Curry;Giannis Antetokounmpo;Halil Mutlu;Hamza Yerlikaya;Taha Akgül;Rıza Kayaalp;Kenan Sofuoğlu;Toprak Razgatlıoğlu;Eda Erdem Dündar;Vargas Melissa;Mete Gazoz;Buse Naz Çakıroğlu;Buse Tosun Çavuşoğlu;Kübra Dağlı;Floyd Mayweather Jr.;Manny Pacquiao;Jack Nicklaus;Tony Hawk;Shaun White;Lindsey Vonn;Alberto Tomba;Yuzuru Hanyu;Ronnie O'Sullivan;Semih Saygıner;Sachin Tendulkar;Jonah Lomu;Kelly Slater;Teddy Riner;Mark Spitz;Ian Thorpe;Bobby Fischer;Judit Polgár;Niki Lauda;Max Verstappen;Sebastian Vettel;Boris Becker;Björn Borg;Martina Navratilova;Billie Jean King;Joe Frazier;George Foreman;Hakan Şükür;Zinedine Zidane;Pelé;Johan Cruyff",
    3: "Jesse Owens;Emil Zátopek;Paavo Nurmi;Haile Gebrselassie;Florence Griffith Joyner;Abebe Bikila;Dick Fosbury;Jan Železný;Yaşar Doğu;Ahmet Ayık;Aleksandr Karelin;Vasily Alekseyev;Larisa Latynina;Věra Čáslavská;Greg Louganis;Johnny Weissmuller;Fausto Coppi;Miguel Induráin;Marianne Vos;Phil Taylor (darts player);Stephen Hendry;Efren Reyes;Jahangir Khan;Lin Dan;Ma Long;Jan-Ove Waldner;Mario Lemieux;Jaromír Jágr;Jerry Rice;Hank Aaron;Shohei Ohtani;Don Bradman;Shane Warne;Dan Carter;Ole Einar Bjørndalen;Marit Bjørgen;Eric Heiden;Sonja Henie;Dražen Petrović;Arvydas Sabonis;Giba;Karch Kiraly;Nikola Karabatić;Anatoly Karpov;Mikhail Tal;José Raúl Capablanca;Giacomo Agostini;Marc Márquez;Sébastien Loeb;Juan Manuel Fangio",
}
FOUND = {
    1: "Penicillin;Radium;Polonium;X-ray;Electron",
    2: "Neutron;Oxygen;Uranus;Neptune;Pluto;Insulin;Dynamite;Hydrogen;Stethoscope;Smallpox vaccine;Titan (moon);Troy;Machu Picchu;Barometer;Polio vaccine;Braille;Esperanto;Periodic table;Rubik's Cube;Telephone;Lightning rod;Halley's Comet;Aspirin;Vulcanization;Pasteurization;Kevlar",
    3: "Ceres (dwarf planet);Proton;Deuterium;Helium;Argon;Uranium;Phosphorus;Mitosis;Triton (moon);Phobos (moon);Europa (moon);Io (moon);Enceladus;Titania (moon);Benzene;Morphine;Brownian motion;Superconductivity;Photoelectric effect;Mycobacterium tuberculosis;Vitamin C;Nylon;Teflon;Velcro;Theremin;Saxophone;Logarithm;Fullerene;Cosmic ray;Positron;Mendelevium;Streptomycin;Morse code",
}
RIVERS = {2: "Danube;Nile;Volga;Rhine;Amazon River;Dnieper;Don (river);Seine;Po (river);Rhône;Kızılırmak River;Yeşilırmak River;Sakarya River;Ganges;Mississippi River;Dniester;Thames;River Thames;Ebro;Loire;Elbe;Tagus", 3: "Ural (river);Vistula;Oder;Congo River;Niger River;Zambezi;Orange River;Murray River;Yangtze;Yellow River;Mekong;Irrawaddy River;Indus River;Lena (river);Ob (river);Yenisey;Amur;Mackenzie River;Yukon River;Rio Grande;Colorado River;Saint Lawrence River;Orinoco;Guadalquivir;Maritsa;Seyhan River;Ceyhan River;Göksu;Neva (river);Jordan River;Senegal River;Limpopo River;Garonne;Tiber"}
PEAKS = {2: "Turkey;Greece;France;Japan;Tanzania;Italy;Spain;United States;Argentina;Germany;Switzerland;Russia;Austria;Iran", 3: "Kenya;Morocco;Norway;Sweden;Canada;Mexico;Bulgaria;Poland;Slovenia;Indonesia;New Zealand;Australia;Peru;Romania;Portugal;Colombia;Bolivia;Ecuador;Ethiopia;Cyprus;Georgia (country);Armenia;United Kingdom;Pakistan"}
DOMAINS = {1: "Turkey;Germany;France;Italy;United Kingdom;Russia", 2: "Spain;Netherlands;Greece;Japan;China;Canada;Australia;Brazil;Sweden;Norway;Denmark;Poland;Azerbaijan;Portugal;Belgium;Austria;India;Mexico;Hungary;Bulgaria;Romania", 3: "Switzerland;Croatia;Estonia;South Africa;Tuvalu;Montenegro;Colombia;Iceland;South Korea;Ukraine;Czech Republic;Finland;Ireland;Republic of Ireland;Slovakia;Slovenia;Latvia;Lithuania;Serbia;Morocco;Chile;Saudi Arabia;United Arab Emirates;Federated States of Micronesia;British Indian Ocean Territory;Libya;Anguilla"}
SOFTWARE = {
    1: "Microsoft Windows;Android (operating system);MacOS;IOS;Google Chrome;Adobe Photoshop;WhatsApp;YouTube;Microsoft Excel;Gmail;PlayStation 5;Xbox (console);Nintendo Switch;Firefox",
    2: "Safari (web browser);Microsoft Edge;Final Cut Pro;Visual Studio Code;Steam (service);Java (programming language);Swift (programming language);Go (programming language);C Sharp (programming language);TypeScript;Adobe Illustrator;AutoCAD;Google Maps;Siri;Amazon Alexa;Microsoft Teams;PlayStation 2;Game Boy;Wii;Dreamcast;Sega Genesis;Walkman;IPod;Kindle;ChatGPT;Unreal Engine;Blender (software);React (software);Kotlin (programming language);Xcode;MS-DOS;Outlook.com;Skype;OneDrive;ICloud;PageMaker;Adobe Premiere Pro",
    3: "TensorFlow;PyTorch;Angular (web framework);Docker (software);Kubernetes;Node.js;MATLAB;Oracle Database;IBM Watson;Deep Blue (chess computer);AlphaGo;ThinkPad;Commodore 64;ZX Spectrum;Apple II;Neo Geo (system);Atari 2600;TurboGrafx-16;Rust (programming language);Lua (programming language);Unity (game engine);Tizen;HarmonyOS;Symbian;WebOS;BlackBerry 10;IntelliJ IDEA;Flash (Adobe);LimeWire;ICQ;Winamp;Netscape Navigator;Opera (web browser);Bootstrap (front-end framework);Flutter (software);VirtualBox;VMware Workstation;UNIX;Unix;Solaris (operating system)",
}
LANGUAGES = {
    2: "Python (programming language);Linux kernel;C (programming language);C++;JavaScript;PHP;Ruby (programming language);World Wide Web;Pascal (programming language);Perl;Git;Lisp (programming language)",
    3: "Haskell;Java (programming language);Bitcoin;TeX;Smalltalk;Erlang (programming language);Lua (programming language);BASIC;Prolog;Fortran;R (programming language);Objective-C;Scala (programming language);C Sharp (programming language);Julia (programming language);Vim (text editor);Swift (programming language);Bash (Unix shell);Awk;Turbo Pascal;Delphi (software)",
}
OLYMPICS = {
    1: "2008 Summer Olympics;2012 Summer Olympics;2016 Summer Olympics;2024 Summer Olympics;2004 Summer Olympics",
    2: "2000 Summer Olympics;1996 Summer Olympics;1992 Summer Olympics;1988 Summer Olympics;1984 Summer Olympics;1980 Summer Olympics;1976 Summer Olympics;1972 Summer Olympics;1936 Summer Olympics;1896 Summer Olympics;2014 Winter Olympics;2010 Winter Olympics;2006 Winter Olympics;2018 Winter Olympics;2022 Winter Olympics",
    3: "1968 Summer Olympics;1964 Summer Olympics;1960 Summer Olympics;1956 Summer Olympics;1952 Summer Olympics;1948 Summer Olympics;1932 Summer Olympics;1928 Summer Olympics;1924 Summer Olympics;1920 Summer Olympics;1912 Summer Olympics;1908 Summer Olympics;1904 Summer Olympics;1900 Summer Olympics;2002 Winter Olympics;1998 Winter Olympics;1994 Winter Olympics;1992 Winter Olympics;1988 Winter Olympics;1984 Winter Olympics;1980 Winter Olympics;1976 Winter Olympics;1972 Winter Olympics;1968 Winter Olympics",
}
CUPS = {
    1: "2022 FIFA World Cup;2018 FIFA World Cup;2014 FIFA World Cup;2002 FIFA World Cup;2006 FIFA World Cup;2010 FIFA World Cup",
    2: "1998 FIFA World Cup;1994 FIFA World Cup;1990 FIFA World Cup;1986 FIFA World Cup;1982 FIFA World Cup;1974 FIFA World Cup;UEFA Euro 2004;UEFA Euro 2008;UEFA Euro 2012;UEFA Euro 2016;UEFA Euro 2020;UEFA Euro 2000;UEFA Euro 1996;UEFA Euro 1992;UEFA Euro 2024",
    3: "1978 FIFA World Cup;1970 FIFA World Cup;1966 FIFA World Cup;1962 FIFA World Cup;1958 FIFA World Cup;1954 FIFA World Cup;1950 FIFA World Cup;1938 FIFA World Cup;1934 FIFA World Cup;1930 FIFA World Cup;UEFA Euro 1988;UEFA Euro 1984;UEFA Euro 1976;UEFA Euro 1968;UEFA Euro 1964;1960 European Nations' Cup",
}
TRBOOKS = {
    1: "Çalıkuşu;Kuyucaklı Yusuf;İçimizdeki Şeytan (roman);Tutunamayanlar;Aşk-ı Memnu;Sinekli Bakkal;Safahat;Dede Korkut Kitabı;Divan-ı Hikmet;Nutuk;Yaprak Dökümü (roman);Ateşten Gömlek",
    2: "Mai ve Siyah;Eylül (roman);Araba Sevdası;İntibah (roman);Yaban (roman);Kiralık Konak;Vatan yahut Silistre;Kutadgu Bilig;Seyahatname (Evliya Çelebi);Mesnevî;Dokuzuncu Hariciye Koğuşu;Fatih-Harbiye;Şair Evlenmesi;Cevdet Bey ve Oğulları;Kara Kitap;Devlet Ana;Esir Şehrin İnsanları;Yorgun Savaşçı;Hababam Sınıfı (roman);Vurun Kahpeye;Aylak Adam;Anayurt Oteli;Puslu Kıtalar Atlası;Masumiyet Müzesi;Yer Demir Gök Bakır;Ağrı Dağı Efsanesi;Memleketimden İnsan Manzaraları;Otuz Beş Yaş;Han Duvarları;Çile (kitap);Baba Evi;Bereketli Topraklar Üzerinde;Murtaza;72. Koğuş;Eskici ve Oğulları;Acımak;Dudaktan Kalbe;Kırık Hayatlar;Handan;Türkün Ateşle İmtihanı;Sergüzeşt;Taaşşuk-ı Talat ve Fitnat;Felatun Bey ile Rakım Efendi;Karabibik;Şıpsevdi;Mürebbiye;Gulyabani (roman);Kuyruklu Yıldız Altında Bir İzdivaç",
    3: "Harnâme;Hüsn ü Aşk;Leyla ile Mecnun (Fuzûlî);Dîvânu Lugâti't-Türk;Atabetü'l-Hakayık;Keşfü'z-Zünûn;Cihannümâ;Kitab-ı Bahriye;Matmazel Noraliya'nın Koltuğu;Sodom ve Gomore (roman);Nur Baba;Ankara (roman);Huzur (roman);Sahnenin Dışındakiler;Beş Şehir;Tehlikeli Oyunlar;Bir Bilim Adamının Romanı;Korkuyu Beklerken;Kaplumbağalar;Yılanların Öcü (roman);Tırpan (roman);Yılkı Atı;Küçük Ağa;İbiş'in Rüyası;Sessiz Ev;Yeni Hayat;Kırmızı Saçlı Kadın;Gece (roman);Suskunlar;Amat;Zübük;Yaşar Ne Yaşar Ne Yaşamaz;Şu Çılgın Türkler;Bir Düğün Gecesi;Ölmeye Yatmak;Sevgili Arsız Ölüm;Bit Palas;Baba ve Piç;Aşk (roman)",
}
TRFILMS = {
    1: "Babam ve Oğlum;Hababam Sınıfı (film, 1975);G.O.R.A.;A.R.O.G;Recep İvedik (film);Eşkıya (film);Vizontele;Organize İşler;Selvi Boylum Al Yazmalım;Kış Uykusu (film);Ayla (film)",
    2: "Ahlat Ağacı (film);Üç Maymun (film);Uzak (film);İklimler (film);Mayıs Sıkıntısı;Kuru Otlar Üstüne;Yol (film);Sürü (film);Umut (film);Susuz Yaz (film);Neşeli Günler;Gülen Gözler;Tosun Paşa;Süt Kardeşler;Kibar Feyzo;Çöpçüler Kralı;Kapıcılar Kralı;Davaro;Züğürt Ağa;Muhsin Bey;Şaban Oğlu Şaban;Bizim Aile;Mutluluk (film);Issız Adam;Dondurmam Gaymak;Beynelmilel;Yahşi Batı;Hokkabaz (film);Kelebekler (film);Mustang (film);Masumiyet (film);Kader (film);Tabutta Rövaşata;Dağ (film);Fetih 1453;Neredesin Firuze;Her Şey Çok Güzel Olacak;Ah Güzel İstanbul (film, 1966);Vesikalı Yarim;Sevmek Zamanı;Gelin (film);Düğün;Diyet (film)",
    3: "Yusuf Üçlemesi;Bal (film);Süt (film);Yumurta (film);Gölgesizler;Sonbahar (film);Tepenin Ardı;Abluka (film);Sivas (film);Pandora'nın Kutusu (film);Güneşe Yolculuk;Yılanların Öcü (film, 1962);Kuyu (film);Hudutların Kanunu;Ağıt (film);Arkadaş (film);Duvar (film, 1983);Anayurt Oteli (film);Adı Vasfiye;Aaahh Belinda;Kırık Bir Aşk Hikayesi;Hakkâri'de Bir Mevsim;Gizli Yüz;Akrebin Yolculuğu;Usta Beni Öldürsene;Bekleme Odası;Yeraltı (film);Kosmos (film);Beş Vakit;Reha Erdem;Korkuyorum Anne;Kaç Para Kaç",
}
# name: entities, property, what kind of answer (and the language of the Wikipedia the names are titles of)
TABLES = {
    "song": (SONGS, "P175", "item"), "athlete": (ATHLETES, "P641", "item"), "found": (FOUND, "P61", "item"), "river": (RIVERS, "P403", "item"), "peak": (PEAKS, "P610", "item"),
    "domain": (DOMAINS, "P78", "item"), "software": (SOFTWARE, "P178", "item"), "language": (LANGUAGES, "P287|P61|P178", "item"), "olympics": (OLYMPICS, "P276|P17", "item"), "cup": (CUPS, "P1346|P17", "item"),
    "trbook": (TRBOOKS, "P50", "item", "tr"), "trfilm": (TRFILMS, "P57", "item", "tr"), "number": (ELEMENTS, "P1086", "number"),
    "capital": (CAPITALS, "P36", "item"), "currency": (CURRENCY, "P38", "item"), "place": (PLACES, "P17", "item"), "element": (ELEMENTS, "P246", "text"), "painting": (PAINTINGS, "P170", "item"),
    "book": (BOOKS, "P50", "item"), "film": (FILMS, "P57", "item"), "work": (WORKS, "P86", "item"), "game": (GAMES, "P178", "item"), "club": (CLUBS, "P17", "item"),
    "band": (BANDS, "P495|P27", "item"), "company": (COMPANIES, "P17", "item"), "event": (EVENTS, "P585", "year"),
}


def ask(query):
    """One question to the query service of Wikidata (one per table: many small requests are not welcome there)."""
    req = urllib.request.Request(API, data=urllib.parse.urlencode({"query": query, "format": "json"}).encode(), headers={"User-Agent": "trivia-content-builder/1.0", "Accept": "application/sparql-results+json"})
    for i in range(4):
        try:
            with urllib.request.urlopen(req, timeout=70) as r:
                return [{k: v["value"] for k, v in b.items()} for b in json.load(r)["results"]["bindings"]]
        except urllib.error.HTTPError as e:
            err = e
            if e.code not in (429, 502, 503):
                raise
            time.sleep(int(e.headers.get("Retry-After") or 20))
    raise err


def query(titles, prop, kind, wiki):
    values = " ".join(json.dumps(t, ensure_ascii=False) + "@" + wiki for t in titles)
    answer = "" if kind != "item" else 'OPTIONAL { ?a rdfs:label ?atr FILTER(LANG(?atr) = "tr") } OPTIONAL { ?a rdfs:label ?ae1 FILTER(LANG(?ae1) = "en") } OPTIONAL { ?a rdfs:label ?ae2 FILTER(LANG(?ae2) = "mul") } BIND(COALESCE(?ae1, ?ae2) AS ?aen)'
    return f"""SELECT ?t ?i ?tr ?trwiki ?en ?a ?atr ?aen WHERE {{ VALUES ?t {{ {values} }}
      ?page schema:name ?t; schema:isPartOf <https://{wiki}.wikipedia.org/>; schema:about ?i.
      OPTIONAL {{ ?i p:{prop} ?s. ?s ps:{prop} ?a; a wikibase:BestRank. FILTER NOT EXISTS {{ ?s pq:P582 ?end }} {answer} }}
      OPTIONAL {{ ?i rdfs:label ?tr FILTER(LANG(?tr) = "tr") }} OPTIONAL {{ ?i rdfs:label ?e1 FILTER(LANG(?e1) = "en") }} OPTIONAL {{ ?i rdfs:label ?e2 FILTER(LANG(?e2) = "mul") }} BIND(COALESCE(?e1, ?e2) AS ?en)
      OPTIONAL {{ ?w schema:about ?i; schema:isPartOf <https://tr.wikipedia.org/>; schema:name ?trwiki }} }}"""


def table(name):
    levels, props, kind, *wiki = TABLES[name]
    rows, lost = {}, []
    level = {t: lv for lv, names in levels.items() for t in names.split(";")}
    for prop in props.split("|"):
        left = [t for t in level if t not in rows]
        by = {}
        for r in ask(query(left, prop, kind, *(wiki or ["en"]))):
            by.setdefault(r["t"], []).append(r)
        for t in left:
            said = by.get(t, [])
            a = list(dict.fromkeys(r["a"] for r in said if "a" in r))
            if len(a) == 1:
                r = next(x for x in said if "a" in x)
                answer = {"tr": r.get("atr") or r.get("aen"), "en": r.get("aen") or r.get("atr")} if kind == "item" else r["a"] if kind == "text" else int(float(r["a"])) if kind == "number" else int(r["a"].split("T")[0].rsplit("-", 2)[0])
                rows[t] = {"id": r["i"].rsplit("/", 1)[1], "title": t, "tr": r.get("trwiki") or r.get("tr"), "en": r.get("en"), "level": level[t], "a": answer}
            elif prop == props.split("|")[-1]:
                lost.append(f"{name}: {t}: " + ("not found" if not said else f"{len(a)} answers"))
    return [rows[t] for t in level if t in rows], lost


def main():
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        got = dict(zip(TABLES, pool.map(table, TABLES)))
    out = {k: v[0] for k, v in got.items()}
    (HERE / "facts.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", "utf8")
    print({k: len(v) for k, v in out.items()}, sum(len(v) for v in out.values()))
    print("; ".join(x for v in got.values() for x in v[1]))


if __name__ == "__main__":
    main()
