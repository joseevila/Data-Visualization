// History & geography question engine.
// One fact base + templates → millions of possible questions, each with a
// difficulty (1 easy · 2 medium · 3 hard) computed from the data itself:
// how famous the items are and how close the answer is to the distractors.
// Used live by the game (index.html) and by build-db.mjs to export 1,000,000 rows.

// ── Fact base ────────────────────────────────────────────────────────────────
// [id, name, capital, continent, area km², currency, capital latitude, fame tier 1–3]
// null = left out of that template on purpose (disputed, ambiguous or trivial).
const C = [
  ['ru','Russia','Moscow',null,17098000,'Ruble',55.8,1],
  ['ca','Canada','Ottawa','North America',9985000,'Dollar',45.4,1],
  ['us','the United States','Washington, D.C.','North America',9834000,'Dollar',38.9,1],
  ['cn','China','Beijing','Asia',9597000,'Yuan',39.9,1],
  ['br','Brazil','Brasília','South America',8516000,'Real',-15.8,1],
  ['au','Australia','Canberra','Oceania',7692000,'Dollar',-35.3,1],
  ['in','India','New Delhi','Asia',3287000,'Rupee',28.6,1],
  ['ar','Argentina','Buenos Aires','South America',2780000,'Peso',-34.6,1],
  ['kz','Kazakhstan','Astana',null,2725000,'Tenge',51.2,2],
  ['dz','Algeria','Algiers','Africa',2382000,'Dinar',36.8,2],
  ['cd','DR Congo','Kinshasa','Africa',2345000,'Franc',-4.3,2],
  ['sa','Saudi Arabia','Riyadh','Asia',2150000,'Riyal',24.7,1],
  ['mx','Mexico','Mexico City','North America',1964000,'Peso',19.4,1],
  ['id','Indonesia',null,'Asia',1905000,'Rupiah',null,1],
  ['sd','Sudan','Khartoum','Africa',1886000,null,15.6,2],
  ['ly','Libya','Tripoli','Africa',1760000,'Dinar',32.9,2],
  ['ir','Iran','Tehran','Asia',1648000,'Rial',35.7,1],
  ['mn','Mongolia','Ulaanbaatar','Asia',1564000,'Tögrög',47.9,2],
  ['pe','Peru','Lima','South America',1285000,'Sol',-12.0,1],
  ['td','Chad',"N'Djamena",'Africa',1284000,null,12.1,3],
  ['ne','Niger','Niamey','Africa',1267000,null,13.5,3],
  ['ao','Angola','Luanda','Africa',1247000,'Kwanza',-8.8,3],
  ['ml','Mali','Bamako','Africa',1240000,null,12.6,3],
  ['za','South Africa','Pretoria','Africa',1221000,'Rand',-25.7,1],
  ['co','Colombia','Bogotá','South America',1142000,'Peso',4.7,1],
  ['et','Ethiopia','Addis Ababa','Africa',1104000,'Birr',9.0,2],
  ['bo','Bolivia',null,'South America',1099000,'Boliviano',null,2],
  ['mr','Mauritania','Nouakchott','Africa',1031000,null,18.1,3],
  ['eg','Egypt','Cairo',null,1002000,'Pound',30.0,1],
  ['tz','Tanzania','Dodoma','Africa',947000,'Shilling',-6.2,3],
  ['ng','Nigeria','Abuja','Africa',924000,'Naira',9.1,2],
  ['ve','Venezuela','Caracas','South America',916000,'Bolívar',10.5,2],
  ['na','Namibia','Windhoek','Africa',825000,null,-22.6,3],
  ['mz','Mozambique','Maputo','Africa',801000,'Metical',-26.0,3],
  ['tr','Turkey','Ankara',null,784000,'Lira',39.9,1],
  ['cl','Chile','Santiago','South America',756000,'Peso',-33.4,1],
  ['zm','Zambia','Lusaka','Africa',753000,'Kwacha',-15.4,3],
  ['mm','Myanmar','Naypyidaw','Asia',677000,'Kyat',19.8,3],
  ['af','Afghanistan','Kabul','Asia',653000,'Afghani',34.5,2],
  ['so','Somalia','Mogadishu','Africa',638000,null,2.0,3],
  ['ua','Ukraine','Kyiv','Europe',604000,'Hryvnia',50.5,1],
  ['mg','Madagascar','Antananarivo','Africa',587000,'Ariary',-18.9,2],
  ['ke','Kenya','Nairobi','Africa',580000,'Shilling',-1.3,1],
  ['fr','France','Paris','Europe',552000,'Euro',48.9,1],
  ['ye','Yemen',"Sana'a",'Asia',528000,null,15.4,3],
  ['th','Thailand','Bangkok','Asia',513000,'Baht',13.8,1],
  ['es','Spain','Madrid','Europe',506000,'Euro',40.4,1],
  ['se','Sweden','Stockholm','Europe',450000,'Krona',59.3,1],
  ['ma','Morocco','Rabat','Africa',447000,'Dirham',34.0,1],
  ['iq','Iraq','Baghdad','Asia',438000,'Dinar',33.3,2],
  ['py','Paraguay','Asunción','South America',407000,'Guaraní',-25.3,2],
  ['zw','Zimbabwe','Harare','Africa',391000,null,-17.8,2],
  ['jp','Japan','Tokyo','Asia',378000,'Yen',35.7,1],
  ['de','Germany','Berlin','Europe',357000,'Euro',52.5,1],
  ['fi','Finland','Helsinki','Europe',338000,'Euro',60.2,2],
  ['vn','Vietnam','Hanoi','Asia',331000,'Đồng',21.0,1],
  ['my','Malaysia','Kuala Lumpur','Asia',330000,'Ringgit',3.1,2],
  ['no','Norway','Oslo','Europe',324000,'Krone',59.9,1],
  ['pl','Poland','Warsaw','Europe',313000,'Złoty',52.2,1],
  ['om','Oman','Muscat','Asia',310000,'Rial',23.6,3],
  ['it','Italy','Rome','Europe',301000,'Euro',41.9,1],
  ['ph','the Philippines','Manila','Asia',300000,'Peso',14.6,2],
  ['ec','Ecuador','Quito','South America',256000,'Dollar',-0.2,2], // was 284,000 (pre-1998 border); World Bank 256,370 · Wikidata ~256,000
  ['nz','New Zealand','Wellington','Oceania',268000,'Dollar',-41.3,1],
  ['gb','the United Kingdom','London','Europe',243000,'Pound',51.5,1],
  ['gh','Ghana','Accra','Africa',239000,'Cedi',5.6,2],
  ['ro','Romania','Bucharest','Europe',238000,'Leu',44.4,2],
  ['la','Laos','Vientiane','Asia',237000,'Kip',18.0,3],
  ['uy','Uruguay','Montevideo','South America',176000,'Peso',-34.9,2],
  ['sy','Syria','Damascus','Asia',185000,null,33.5,2],
  ['kh','Cambodia','Phnom Penh','Asia',181000,'Riel',11.6,2],
  ['tn','Tunisia','Tunis','Africa',164000,'Dinar',36.8,2],
  ['bd','Bangladesh','Dhaka','Asia',148000,'Taka',23.8,2],
  ['np','Nepal','Kathmandu','Asia',147000,'Rupee',27.7,2],
  ['gr','Greece','Athens','Europe',132000,'Euro',38.0,1],
  ['ni','Nicaragua','Managua','North America',130000,'Córdoba',12.1,3],
  ['kp','North Korea','Pyongyang','Asia',121000,'Won',39.0,2],
  ['mw','Malawi','Lilongwe','Africa',118000,'Kwacha',-14.0,3],
  ['cu','Cuba','Havana','North America',110000,'Peso',23.1,1],
  ['is','Iceland','Reykjavík','Europe',103000,'Króna',64.1,1],
  ['kr','South Korea','Seoul','Asia',100000,'Won',37.6,1],
  ['hu','Hungary','Budapest','Europe',93000,'Forint',47.5,2],
  ['pt','Portugal','Lisbon','Europe',92000,'Euro',38.7,1],
  ['jo','Jordan','Amman','Asia',89000,'Dinar',31.9,2],
  ['at','Austria','Vienna','Europe',84000,'Euro',48.2,1],
  ['ae','the United Arab Emirates','Abu Dhabi','Asia',83600,'Dirham',24.5,2],
  ['cz','Czechia','Prague','Europe',79000,'Koruna',50.1,2],
  ['ie','Ireland','Dublin','Europe',70000,'Euro',53.3,1],
  ['ge','Georgia','Tbilisi',null,69700,'Lari',41.7,3],
  ['hr','Croatia','Zagreb','Europe',56600,'Euro',45.8,2],
  ['cr','Costa Rica','San José','North America',51100,'Colón',9.9,2],
  ['dk','Denmark','Copenhagen','Europe',42900,'Krone',55.7,1], // Denmark proper, without Greenland: World Bank 42,920 · Wikidata 42,925
  ['nl','the Netherlands','Amsterdam','Europe',41900,'Euro',52.4,1],
  ['ch','Switzerland','Bern','Europe',41300,'Franc',46.9,1],
  ['be','Belgium','Brussels','Europe',30700,'Euro',50.8,1],
  ['si','Slovenia','Ljubljana','Europe',20300,'Euro',46.1,3],
  ['qa','Qatar','Doha','Asia',11600,'Riyal',25.3,2],
  ['jm','Jamaica','Kingston','North America',11000,'Dollar',18.0,2],
  ['lb','Lebanon','Beirut','Asia',10450,'Pound',33.9,2],
  ['cy','Cyprus','Nicosia',null,9250,'Euro',35.2,2],
  ['lu','Luxembourg',null,'Europe',2590,'Euro',null,2],
  ['ad','Andorra','Andorra la Vella','Europe',468,'Euro',42.5,3],
  ['mt','Malta','Valletta','Europe',316,'Euro',35.9,2],
  ['li','Liechtenstein','Vaduz','Europe',160,'Franc',47.1,3],
  ['sm','San Marino',null,'Europe',61,'Euro',null,3],
  ['mc','Monaco',null,'Europe',2,'Euro',null,2],
  ['va','Vatican City',null,'Europe',0.44,'Euro',null,1],
].map(([id, name, capital, continent, area, currency, lat, tier]) => ({ id, name, capital, continent, area, currency, lat, tier }));

// [id, what happened (reads after "Which century saw …"), year (negative = BC), fame tier, approximate?]
const E = [
  ['giza','the completion of the Great Pyramid of Giza',-2560,1,true],
  ['olymp0','the first recorded ancient Olympic Games',-776,2],
  ['rome','the legendary founding of Rome',-753,2],
  ['marathon','the Battle of Marathon',-490,3],
  ['parthenon','the start of construction of the Parthenon',-447,3],
  ['alexander','the death of Alexander the Great',-323,2],
  ['qin','the unification of China under Qin Shi Huang',-221,3],
  ['caesar','the assassination of Julius Caesar',-44,1],
  ['pompeii','the eruption of Vesuvius that buried Pompeii',79,1],
  ['hadrian','the start of construction of Hadrian’s Wall',122,3],
  ['milan','the Edict of Milan, tolerating Christianity in the Roman Empire',313,3],
  ['romefall','the fall of the Western Roman Empire',476,1],
  ['hijra','the Hijra, Muhammad’s journey from Mecca to Medina',622,3],
  ['iberia','the start of the Muslim conquest of the Iberian Peninsula',711,3],
  ['tours','the Battle of Tours',732,3],
  ['charlemagne','Charlemagne’s coronation as emperor',800,2],
  ['hastings','the Battle of Hastings',1066,1],
  ['crusade1','the start of the First Crusade',1096,2],
  ['magna','the sealing of Magna Carta',1215,1],
  ['genghis','the death of Genghis Khan',1227,3],
  ['hundred','the start of the Hundred Years’ War',1337,3],
  ['plague','the arrival of the Black Death in Europe',1347,2],
  ['constantinople','the fall of Constantinople to the Ottomans',1453,1],
  ['columbus','Columbus’s first voyage to the Americas',1492,1],
  ['tordesillas','the Treaty of Tordesillas',1494,3],
  ['gama','Vasco da Gama’s arrival in India by sea',1498,2],
  ['luther','Luther’s Ninety-five Theses',1517,2],
  ['tenochtitlan','the fall of Tenochtitlan to Cortés',1521,3],
  ['elcano','the completion of the first circumnavigation of the globe',1522,2],
  ['lepanto','the Battle of Lepanto',1571,3],
  ['armada','the defeat of the Spanish Armada',1588,2],
  ['shakespeare','the death of William Shakespeare',1616,2],
  ['mayflower','the Mayflower’s arrival in America',1620,2],
  ['taj','the start of construction of the Taj Mahal',1632,3],
  ['westphalia','the Peace of Westphalia',1648,3],
  ['londonfire','the Great Fire of London',1666,2],
  ['principia','the publication of Newton’s Principia',1687,3],
  ['lisbon','the great Lisbon earthquake',1755,3],
  ['usindep','the US Declaration of Independence',1776,1],
  ['bastille','the storming of the Bastille',1789,1],
  ['haiti','the start of the Haitian Revolution',1791,3],
  ['napoleon','Napoleon’s coronation as emperor',1804,2],
  ['dolores','the Grito de Dolores, starting Mexico’s War of Independence',1810,3],
  ['waterloo','the Battle of Waterloo',1815,1],
  ['brazil','Brazil’s declaration of independence',1822,3],
  ['railway','the opening of the Stockton and Darlington Railway',1825,3],
  ['opium','the start of the First Opium War',1839,3],
  ['1848','the wave of European revolutions known as the Springtime of Nations',1848,3],
  ['darwin','the publication of Darwin’s On the Origin of Species',1859,2],
  ['civilwar','the start of the American Civil War',1861,1],
  ['meiji','the Meiji Restoration in Japan',1868,3],
  ['suez','the opening of the Suez Canal',1869,2],
  ['germany','the proclamation of the German Empire',1871,2],
  ['telephone','Bell’s patent for the telephone',1876,2],
  ['eiffel','the completion of the Eiffel Tower',1889,1],
  ['olymp1','the first modern Olympic Games, in Athens',1896,2],
  ['wright','the Wright brothers’ first powered flight',1903,1],
  ['titanic','the sinking of the Titanic',1912,1],
  ['ww1','the outbreak of the First World War',1914,1],
  ['october','the October Revolution in Russia',1917,1],
  ['versailles','the signing of the Treaty of Versailles',1919,2],
  ['lindbergh','Lindbergh’s solo nonstop flight across the Atlantic',1927,3],
  ['crash','the Wall Street Crash',1929,2],
  ['spaincw','the start of the Spanish Civil War',1936,2],
  ['ww2','the outbreak of the Second World War',1939,1],
  ['pearl','the attack on Pearl Harbor',1941,2],
  ['dday','the D-Day landings in Normandy',1944,1],
  ['hiroshima','the atomic bombing of Hiroshima',1945,1],
  ['indiaind','the independence of India',1947,1],
  ['prc','the founding of the People’s Republic of China',1949,2],
  ['korea','the start of the Korean War',1950,2],
  ['sputnik','the launch of Sputnik 1',1957,2],
  ['wallup','the construction of the Berlin Wall',1961,2],
  ['cuba','the Cuban Missile Crisis',1962,2],
  ['jfk','the assassination of John F. Kennedy',1963,1],
  ['moon','the first Moon landing',1969,1],
  ['saigon','the fall of Saigon',1975,2],
  ['chernobyl','the Chernobyl disaster',1986,2],
  ['walldown','the fall of the Berlin Wall',1989,1],
  ['mandela','Nelson Mandela’s release from prison',1990,2],
  ['ussr','the dissolution of the Soviet Union',1991,1],
  ['euro','the introduction of euro notes and coins',2002,2],
].map(([id, what, year, tier, approx]) => ({ id, what, year, tier, approx: !!approx }));

const CONTINENTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];

// Hand-written questions. The NenQuiz static bank is in here, improved:
// 4 options instead of 3, a difficulty and category on each, and the
// time-sensitive "most visited country" question swapped for stable facts.
// [category, difficulty, question, correct answer, [3 wrong answers], fact]
const CURATED = [
  // ── From NenQuiz, improved ──
  ['geography',1,'Which city sits on two continents?','Istanbul',['Cairo','Moscow','Athens'],'Istanbul straddles the Bosphorus strait: one shore is in Europe, the other in Asia.'],
  ['geography',3,'Counting overseas territories, which country spans the most time zones?','France',['Russia','the United States','the United Kingdom'],'Thanks to territories from the Pacific to the Indian Ocean, France uses 12 time zones, more than Russia’s 11.'],
  ['geography',3,'Which country is usually credited with the most islands?','Sweden',['Indonesia','the Philippines','Norway'],'Sweden counts over 260,000 islands, though most are tiny and uninhabited.'],
  ['geography',2,'Which city opened the world’s first underground railway?','London',['Paris','New York','Budapest'],'The London Underground opened in 1863, with steam trains running below the streets. Budapest’s 1896 line was the first in continental Europe.'],
  ['geography',1,'What is the smallest country in the world by area?','Vatican City',['Monaco','San Marino','Liechtenstein'],'Vatican City covers about 0.44 km², small enough to fit inside Central Park eight times.'],
  ['history',1,'Which country gave the Statue of Liberty to the United States?','France',['the United Kingdom','Spain','Italy'],'It was a gift from France, dedicated in 1886. Gustave Eiffel engineered its iron frame.'],
  // ── Geography ──
  ['geography',1,'What is the longest river in Africa?','The Nile',['The Congo','The Niger','The Zambezi'],'The Nile runs about 6,650 km through eleven countries before reaching the Mediterranean.'],
  ['geography',1,'What is the highest mountain above sea level?','Mount Everest',['K2','Kangchenjunga','Aconcagua'],'Everest rises 8,849 m on the border of Nepal and China.'],
  ['geography',1,'What is the largest hot desert in the world?','The Sahara',['The Arabian Desert','The Gobi','The Kalahari'],'The Sahara covers roughly 9 million km², almost the size of the United States.'],
  ['geography',2,'Which river flows through Vienna, Budapest and Belgrade?','The Danube',['The Rhine','The Vltava','The Elbe'],'The Danube passes through more capitals than any other river: Vienna, Bratislava, Budapest and Belgrade.'],
  ['geography',2,'What is the deepest lake in the world?','Lake Baikal',['Lake Tanganyika','Lake Superior','The Caspian Sea'],'Baikal reaches about 1,640 m deep and holds around a fifth of the world’s unfrozen fresh surface water.'],
  ['geography',1,'Which strait separates Spain from Morocco?','The Strait of Gibraltar',['The Bosphorus','The Strait of Hormuz','The Strait of Messina'],'At its narrowest the Strait of Gibraltar is only about 14 km wide.'],
  ['geography',1,'What is the highest mountain in Africa?','Kilimanjaro',['Mount Kenya','Toubkal','Mount Stanley'],'Kilimanjaro, in Tanzania, is a dormant volcano 5,895 m high.'],
  ['geography',1,'In which country is Machu Picchu?','Peru',['Bolivia','Ecuador','Chile'],'The Inca citadel sits at about 2,430 m above the Urubamba valley.'],
  ['geography',2,'In which country is Angkor Wat?','Cambodia',['Thailand','Laos','Vietnam'],'Angkor Wat is the largest religious monument in the world and appears on Cambodia’s flag.'],
  ['geography',2,'The Equator passes through which of these countries?','Kenya',['Egypt','Mexico','India'],'The Equator crosses Kenya just north of Nairobi, as well as Ecuador, Brazil, Indonesia and others.'],
  ['geography',2,'What is the driest non-polar desert on Earth?','The Atacama',['The Sahara','The Gobi','The Namib'],'Some weather stations in Chile’s Atacama have never recorded rain.'],
  ['geography',3,'In which country is Aconcagua, the highest peak outside Asia?','Argentina',['Chile','Peru','Bolivia'],'Aconcagua rises about 6,960 m in the Argentine Andes, close to the border with Chile.'],
  ['geography',3,'Which sea has no coastline at all?','The Sargasso Sea',['The Caribbean Sea','The Coral Sea','The Arabian Sea'],'The Sargasso Sea is bounded only by ocean currents, in the middle of the North Atlantic.'],
  ['geography',2,'Which two countries share Lake Titicaca?','Peru and Bolivia',['Chile and Peru','Bolivia and Argentina','Ecuador and Peru'],'At about 3,810 m, Titicaca is often called the highest navigable lake in the world.'],
  ['geography',2,'In which country is the ancient city of Petra?','Jordan',['Egypt','Israel','Lebanon'],'The Nabataeans carved Petra into rose-coloured sandstone more than 2,000 years ago.'],
  ['geography',1,'Which country holds the largest share of the Amazon rainforest?','Brazil',['Peru','Colombia','Venezuela'],'Around 60% of the Amazon rainforest lies inside Brazil.'],
  // ── History ──
  ['history',3,'Who was the first emperor of a unified China?','Qin Shi Huang',['Liu Bang','Kublai Khan','Wu Zetian'],'Qin Shi Huang unified China in 221 BC and was buried with the Terracotta Army.'],
  ['history',1,'Which civilisation built Machu Picchu?','The Inca',['The Aztecs','The Maya','The Olmecs'],'It was probably built as an estate for the Inca emperor Pachacuti in the 15th century.'],
  ['history',1,'Who was the first person to travel into space?','Yuri Gagarin',['Neil Armstrong','John Glenn','Alan Shepard'],'Gagarin orbited the Earth once aboard Vostok 1 on 12 April 1961.'],
  ['history',2,'Which Roman emperor founded Constantinople as a new capital in 330?','Constantine the Great',['Justinian','Augustus','Theodosius'],'The city kept his name for more than 1,500 years; today it is Istanbul.'],
  ['history',2,'Who was the English monarch when the Spanish Armada was defeated?','Elizabeth I',['Mary I','Victoria','Anne'],'The defeat of the Armada in 1588 became a defining moment of Elizabeth I’s reign.'],
  ['history',2,'Which Wonder of the Ancient World stood in Alexandria?','The Lighthouse (Pharos)',['The Colossus','The Hanging Gardens','The Temple of Artemis'],'The Pharos of Alexandria stood for centuries until earthquakes brought it down in the Middle Ages.'],
  ['history',1,'Which ship carried the Pilgrims to America in 1620?','The Mayflower',['The Santa María','The Endeavour','The Beagle'],'The Mayflower landed at Plymouth, in present-day Massachusetts.'],
  ['history',2,'Which general led an army with elephants across the Alps?','Hannibal',['Hamilcar','Scipio Africanus','Spartacus'],'Hannibal of Carthage crossed the Alps in 218 BC to invade Italy.'],
  ['history',1,'Which treaty formally ended the First World War with Germany?','The Treaty of Versailles',['The Peace of Westphalia','The Treaty of Utrecht','The Treaty of Tordesillas'],'It was signed in the Hall of Mirrors at Versailles in June 1919.'],
  ['history',1,'Who was the first President of the United States?','George Washington',['Thomas Jefferson','John Adams','Abraham Lincoln'],'Washington took office in 1789 and stepped down after two terms.'],
  ['history',3,'Which dynasty built most of the Great Wall that stands today?','The Ming',['The Qin','The Han','The Tang'],'Earlier walls existed, but most of the brick-and-stone sections tourists see were built under the Ming.'],
  ['history',2,'The Rosetta Stone was the key to deciphering which script?','Egyptian hieroglyphs',['Cuneiform','Linear B','Maya glyphs'],'Champollion cracked hieroglyphs in 1822 by comparing them with the Greek text on the stone.'],
  ['history',2,'Which explorer’s expedition made the first voyage around the world?','Ferdinand Magellan',['Vasco da Gama','Francis Drake','James Cook'],'Magellan died in the Philippines; Juan Sebastián Elcano brought the last ship home in 1522.'],
  ['history',2,'Which city was the capital of the Aztec Empire?','Tenochtitlan',['Cusco','Teotihuacan','Chichén Itzá'],'Tenochtitlan was built on an island in Lake Texcoco; Mexico City stands on its ruins.'],
  ['history',1,'Whose nearly intact tomb was discovered in Egypt in 1922?','Tutankhamun',['Ramesses II','Khufu','Akhenaten'],'Howard Carter found the young pharaoh’s tomb in the Valley of the Kings.'],
  ['history',3,'Which country was the first to give women the vote in national elections?','New Zealand',['Finland','the United Kingdom','the United States'],'New Zealand women voted in a general election for the first time in 1893.'],
  ['history',1,'Who was the British Prime Minister for most of the Second World War?','Winston Churchill',['Neville Chamberlain','Clement Attlee','Anthony Eden'],'Churchill took office in May 1940 and led Britain until July 1945.'],
  ['history',2,'In which city was Archduke Franz Ferdinand assassinated in 1914?','Sarajevo',['Vienna','Belgrade','Budapest'],'His assassination set off the chain of events that led to the First World War.'],
  ['history',2,'Who was the last Tsar of Russia?','Nicholas II',['Alexander III','Peter the Great','Ivan the Terrible'],'Nicholas II abdicated in 1917 and was executed with his family in 1918.'],
  ['history',3,'Which Babylonian king is known for one of the earliest written law codes?','Hammurabi',['Nebuchadnezzar II','Sargon of Akkad','Gilgamesh'],'The Code of Hammurabi, carved on a basalt stele around 1750 BC, is now in the Louvre.'],
  ['history',1,'The Silk Road mainly linked China with which part of the world?','The Mediterranean',['Scandinavia','West Africa','The Americas'],'Silk, spices, ideas and religions moved along these routes for more than 1,500 years.'],
  ['history',1,'Who was the first woman to win a Nobel Prize?','Marie Curie',['Florence Nightingale','Rosalind Franklin','Ada Lovelace'],'Curie won in physics in 1903 and in chemistry in 1911, the first person to win twice.'],
  ['history',2,'Which empire did Suleiman the Magnificent rule?','The Ottoman Empire',['The Mughal Empire','The Safavid Empire','The Byzantine Empire'],'Under Suleiman (1520–1566) the Ottoman Empire reached the gates of Vienna.'],
  ['history',2,'Who led the first expedition to reach the South Pole?','Roald Amundsen',['Robert Falcon Scott','Ernest Shackleton','Robert Peary'],'Amundsen’s team arrived on 14 December 1911, five weeks before Scott’s.'],
].map(([cat, difficulty, q, right, wrong, fact], i) => ({ id: 'c' + i, cat, difficulty, q, right, wrong, fact }));

// ── Helpers ──────────────────────────────────────────────────────────────────
export function makeRng(seed = Date.now()) { // mulberry32
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function sample(arr, n, rng) { // n distinct items
  if (arr.length < n) throw new Error(`sample: need ${n} items, have ${arr.length}`);
  const out = new Set();
  while (out.size < n) out.add(arr[Math.floor(rng() * arr.length)]);
  return [...out];
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const yearLabel = (e) => (e.approx ? 'c. ' : '') + (e.year < 0 ? `${-e.year} BC` : `${e.year}`);
const ordinal = (n) => n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
const century = (y) => Math.floor((y - 1) / 100) + 1;
const fmtArea = (a) => (a < 1 ? `${a} km²` : `${Math.round(a).toLocaleString('en-US')} km²`);
const fmtLat = (l) => `${Math.abs(l).toFixed(1)}°${l >= 0 ? 'N' : 'S'}`;
const avgTier = (items) => items.reduce((s, x) => s + x.tier, 0) / items.length;
const famePoints = (items) => { const t = avgTier(items); return t <= 1.5 ? 0 : t <= 2.25 ? 1 : 2; };
const toDifficulty = (points) => (points <= 1 ? 1 : points === 2 ? 2 : 3);

function finish(key, cat, type, difficulty, q, right, wrong, fact, rng) {
  const opts = shuffle([right, ...wrong], rng);
  return { key, cat, type, difficulty, q, opts, a: opts.indexOf(right), fact };
}

// Item pools, biased toward famous items when an easy question is wanted.
const byTier = (list, d) => (d === 1 ? list.filter((x) => x.tier === 1) : d === 2 ? list.filter((x) => x.tier <= 2) : list);
const AREA = C.filter((c) => c.area != null);
const LAT = C.filter((c) => c.lat != null && c.capital);
const CAPS = C.filter((c) => c.capital);
const CURR = C.filter((c) => c.currency);
const CONT = C.filter((c) => c.continent);
const CE_EVENTS = E.filter((e) => e.year > 0);

// ── Templates ────────────────────────────────────────────────────────────────
// Comparison templates: 4 random items, one extreme. Rejected (null) when the
// answer is too close to call; difficulty grows as the gap narrows.
function chrono(rng, want) {
  const items = sample(byTier(E, want), 4, rng).sort((x, y) => x.year - y.year);
  const latest = rng() < 0.35;
  const gap = latest ? items[3].year - items[2].year : items[1].year - items[0].year;
  if (gap < 5) return null;
  const right = latest ? items[3] : items[0];
  const close = gap >= 200 ? 0 : gap >= 50 ? 1 : 2;
  const d = toDifficulty(close + famePoints(items));
  const ids = items.map((x) => x.id).sort().join(',');
  return finish(`chrono:${latest ? 'last' : 'first'}:${ids}`, 'history', 'chronology', d,
    latest ? 'Which of these happened most recently?' : 'Which of these happened first?',
    cap(right.what), items.filter((x) => x !== right).map((x) => cap(x.what)),
    'In order: ' + items.map((x) => `${cap(x.what)} (${yearLabel(x)})`).join(' → ') + '.', rng);
}

// Where the area covers only part of a country, say so in the answer (sources include overseas regions).
const AREA_SCOPE = { fr: 'France (metropolitan)' };
const areaName = (x) => AREA_SCOPE[x.id] || cap(x.name);
function area(rng, want) {
  return areaFrom(sample(byTier(AREA, want), 4, rng), rng);
}
function areaFrom(list, rng) {
  const items = [...list].sort((x, y) => y.area - x.area);
  const smallest = rng() < 0.4;
  const ratio = smallest ? items[2].area / items[3].area : items[0].area / items[1].area;
  if (ratio < 1.3) return null;
  const right = smallest ? items[3] : items[0];
  const close = ratio >= 3 ? 0 : ratio >= 1.6 ? 1 : 2;
  const d = toDifficulty(close + famePoints(items));
  const ids = items.map((x) => x.id).sort().join(',');
  return finish(`area:${smallest ? 'min' : 'max'}:${ids}`, 'geography', 'area', d,
    smallest ? 'Which of these countries is the smallest by area?' : 'Which of these countries is the largest by area?',
    areaName(right), items.filter((x) => x !== right).map(areaName),
    'Approximate areas: ' + items.map((x) => `${areaName(x)} ${fmtArea(x.area)}`).join(', ') + '.', rng);
}

function latitude(rng, want) {
  return latitudeFrom(sample(byTier(LAT, want), 4, rng), rng);
}
function latitudeFrom(list, rng) {
  const items = [...list].sort((x, y) => y.lat - x.lat);
  const south = rng() < 0.4;
  const gap = south ? items[2].lat - items[3].lat : items[0].lat - items[1].lat;
  if (gap < 3) return null;
  const right = south ? items[3] : items[0];
  const close = gap >= 12 ? 0 : gap >= 5 ? 1 : 2;
  const d = toDifficulty(close + famePoints(items));
  const ids = items.map((x) => x.id).sort().join(',');
  return finish(`lat:${south ? 's' : 'n'}:${ids}`, 'geography', 'latitude', d,
    south ? 'Which of these capitals lies furthest south?' : 'Which of these capitals lies furthest north?',
    right.capital, items.filter((x) => x !== right).map((x) => x.capital),
    'Latitudes: ' + items.map((x) => `${x.capital} ${fmtLat(x.lat)}`).join(', ') + '.', rng);
}

// Single-fact templates. Harder versions draw distractors from the same continent.
function distractors(pool, self, n, rng, sameContinent, field) {
  const others = pool.filter((c) => c !== self && c[field] !== self[field]);
  const near = sameContinent ? others.filter((c) => c.continent && c.continent === self.continent) : [];
  const src = near.length >= n ? near : others;
  return sample(src, n, rng);
}

function capitalQ(rng, want) {
  const c = pick(CAPS.filter((x) => x.tier === want), rng);
  if (!c) return null;
  const reverse = rng() < 0.5;
  const wrong = distractors(CAPS, c, 3, rng, want > 1, reverse ? 'name' : 'capital');
  return reverse
    ? finish(`capof:${c.id}`, 'geography', 'capital', want, `${c.capital} is the capital of which country?`, cap(c.name), wrong.map((x) => cap(x.name)), `${c.capital} is the capital of ${c.name}.`, rng)
    : finish(`cap:${c.id}`, 'geography', 'capital', want, `What is the capital of ${c.name}?`, c.capital, wrong.map((x) => x.capital), `${c.capital} is the capital of ${c.name}.`, rng);
}

function currencyQ(rng, want) {
  // The euro in a famous country is easy; otherwise currencies are a notch harder than the country's fame.
  const level = (x) => (x.currency === 'Euro' ? x.tier : Math.min(3, x.tier + 1));
  const c = pick(CURR.filter((x) => level(x) === want), rng);
  if (!c) return null;
  const names = [...new Set(CURR.map((x) => x.currency))].filter((n) => n !== c.currency);
  const shared = CURR.filter((x) => x.currency === c.currency).length > 1;
  return finish(`cur:${c.id}`, 'geography', 'currency', want, `Which currency is used in ${c.name}?`,
    c.currency, sample(names, 3, rng),
    `${cap(c.name)} uses the ${c.currency.toLowerCase()}${shared ? ', a currency name shared with other countries' : ''}.`, rng);
}

function continentQ(rng, want) {
  // Continents are never "hard": famous and mid-fame countries are easy, obscure ones medium.
  const c = pick(CONT.filter((x) => (x.tier === 3 ? 2 : 1) === want), rng);
  if (!c) return null;
  return finish(`cont:${c.id}`, 'geography', 'continent', want, `On which continent is ${c.name}?`,
    c.continent, sample(CONTINENTS.filter((x) => x !== c.continent), 3, rng),
    `${cap(c.name)} is in ${c.continent}.`, rng);
}

function centuryQ(rng, want) {
  const e = pick(CE_EVENTS.filter((x) => x.tier === want), rng);
  if (!e) return null;
  const c = century(e.year);
  // The 3 closest other centuries (1st–21st), so the wrong answers are near misses.
  const near = Array.from({ length: 21 }, (_, i) => i + 1).filter((x) => x !== c)
    .sort((x, y) => Math.abs(x - c) - Math.abs(y - c) || rng() - 0.5).slice(0, 3);
  return finish(`cent:${e.id}`, 'history', 'century', want, `Which century saw ${e.what}?`,
    `${ordinal(c)} century`, near.map((x) => `${ordinal(x)} century`),
    `${cap(e.what)}: ${yearLabel(e)}.`, rng);
}

function curatedQ(rng, want, cat) {
  const list = CURATED.filter((x) => x.difficulty === want && (!cat || x.cat === cat));
  if (!list.length) return null;
  const c = pick(list, rng);
  return finish(`cur8:${c.id}`, c.cat, 'curated', c.difficulty, c.q, c.right, c.wrong, c.fact, rng);
}

// Mix weights: comparisons give the volume, facts and curated questions the variety.
const TEMPLATES = {
  history: [[chrono, 6], [centuryQ, 2], [curatedQ, 2]],
  geography: [[area, 3], [latitude, 3], [capitalQ, 2], [currencyQ, 1], [continentQ, 1], [curatedQ, 2]],
};

/**
 * One random question.
 * @param {object} o
 * @param {1|2|3} o.difficulty
 * @param {'history'|'geography'|'mixed'} [o.category]
 * @param {Set<string>} [o.seen] keys to skip (already asked)
 * @param {() => number} [o.rng]
 */
export function randomQuestion({ difficulty, category = 'mixed', seen = new Set(), rng = Math.random }) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const cat = category === 'mixed' ? (rng() < 0.5 ? 'history' : 'geography') : category;
    const list = TEMPLATES[cat];
    let r = rng() * list.reduce((s, [, w]) => s + w, 0);
    const [fn] = list.find(([, w]) => (r -= w) < 0) || list[0];
    const q = fn(rng, difficulty, cat);
    if (q && q.difficulty === difficulty && !seen.has(q.key)) return q;
  }
  return null;
}

// ── Country mode (world map): every question involves one chosen country ──────
const others3 = (pool, c, rng) => sample(pool.filter((x) => x !== c), 3, rng);
const countryTemplates = {
  capital(c, rng, want) {
    if (!c.capital) return null;
    const reverse = rng() < 0.5;
    const wrong = distractors(CAPS, c, 3, rng, want > 1, reverse ? 'name' : 'capital');
    return reverse
      ? finish(`capof:${c.id}`, 'geography', 'capital', want, `${c.capital} is the capital of which country?`, cap(c.name), wrong.map((x) => cap(x.name)), `${c.capital} is the capital of ${c.name}.`, rng)
      : finish(`cap:${c.id}`, 'geography', 'capital', want, `What is the capital of ${c.name}?`, c.capital, wrong.map((x) => x.capital), `${c.capital} is the capital of ${c.name}.`, rng);
  },
  currency(c, rng, want) {
    if (!c.currency) return null;
    const all = [...new Set(CURR.map((x) => x.currency))].filter((n) => n !== c.currency);
    const near = [...new Set(CURR.filter((x) => x.continent && x.continent === c.continent).map((x) => x.currency))].filter((n) => n !== c.currency);
    return finish(`cur:${c.id}`, 'geography', 'currency', want, `Which currency is used in ${c.name}?`,
      c.currency, sample(want > 1 && near.length >= 3 ? near : all, 3, rng), `${cap(c.name)} uses the ${c.currency.toLowerCase()}.`, rng);
  },
  continent(c, rng, want) {
    if (!c.continent || want === 3) return null;
    return finish(`cont:${c.id}`, 'geography', 'continent', want, `On which continent is ${c.name}?`,
      c.continent, sample(CONTINENTS.filter((x) => x !== c.continent), 3, rng), `${cap(c.name)} is in ${c.continent}.`, rng);
  },
  area(c, rng, want) {
    if (c.area == null) return null;
    const pool = byTier(AREA, want).length > 4 ? byTier(AREA, want) : AREA;
    return areaFrom([c, ...others3(pool, c, rng)], rng);
  },
  latitude(c, rng, want) {
    if (c.lat == null || !c.capital) return null;
    const pool = byTier(LAT, want).length > 4 ? byTier(LAT, want) : LAT;
    return latitudeFrom([c, ...others3(pool, c, rng)], rng);
  },
};
const COUNTRY_MIX = [['capital', 2], ['currency', 1], ['continent', 1], ['area', 2], ['latitude', 2]];

/** One question about a given country at a wanted difficulty (falls back to any difficulty if none fits). */
export function countryQuestion({ countryId, difficulty, seen = new Set(), rng = Math.random }) {
  const c = C.find((x) => x.id === countryId);
  if (!c) return null;
  let fallback = null;
  for (let attempt = 0; attempt < 500; attempt++) {
    let r = rng() * COUNTRY_MIX.reduce((s, [, w]) => s + w, 0);
    const [name] = COUNTRY_MIX.find(([, w]) => (r -= w) < 0) || COUNTRY_MIX[0];
    const q = countryTemplates[name](c, rng, difficulty);
    if (!q || seen.has(q.key)) continue;
    if (q.difficulty === difficulty) return q;
    fallback = fallback || q;
  }
  return fallback;
}
export const COUNTRY_FACTS = C.map((c) => ({ ...c, label: cap(c.name) }));

// Used by build-db.mjs to fill exact quotas per template.
export const GENERATORS = { chrono, area, latitude, capitalQ, currencyQ, continentQ, centuryQ };
export const CURATED_ALL = CURATED;
export { finish };
