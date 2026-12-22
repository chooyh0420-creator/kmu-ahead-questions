/* 현지 방문 리스트 · 인스타그램 피드처럼 보는 방문 후보지 (좋아요 · 댓글은 시트에 저장) */
(() => {
  'use strict';
  const S = window.QSHARE, esc = S.esc, $ = (s) => document.querySelector(s);
  const POLL_MS = 25000;

  // 숙소 → 장소 차량 이동시간(분, km): OSRM 기준, 교통 체증 없을 때
  const AREAS = {
    valley: { ko: '실리콘밸리', en: 'Silicon Valley' },
    sf: { ko: '샌프란시스코', en: 'San Francisco' },
    east: { ko: '이스트베이', en: 'East Bay' },
    far: { ko: '근교 일일 코스', en: 'Day trips' }
  };
  const PLACES = [
    { id: 'chm', area: 'valley', ico: '💻', ko: '컴퓨터 역사 박물관', en: 'Computer History Museum', loc: '마운틴뷰', locEn: 'Mountain View',
      img: '2/25/Computer_History_Museum_(9364461418).jpg', ll: [37.41437, -122.07682], drive: [24, 29.0],
      site: ['https://computerhistory.org/', '공식 사이트'],
      tags: [['ok', '1/23(토)·1/24(일) 모두 열어요'], ['info', '수~일 10:00–17:00'], ['warn', '월·화 휴관'], ['info', '입장료 유료']],
      ko_cap: '컴퓨터 2000년의 역사를 한자리에서 볼 수 있는 곳이에요. 대표 전시 ‘Revolution’은 19개 전시관에 1,100여 점을 담고 있어요. 우리 연수 주제와도 잘 어울리는 실리콘밸리 필수 코스예요.',
      en_cap: 'See 2,000 years of computing in one place. The flagship exhibit, Revolution, spans 19 galleries and about 1,100 objects. A natural fit for our research theme.' },
    { id: 'alcatraz', area: 'sf', ico: '⛴️', ko: '알카트라즈 섬', en: 'Alcatraz Island', loc: '샌프란시스코 · Pier 33 출발', locEn: 'San Francisco · ferry from Pier 33',
      img: '1/17/Alcatraz_2021.jpg', ll: [37.8087, -122.4093], drive: [52, 60.8],
      site: ['https://alcatrazcruises.com/', '공식 운영사'],
      tags: [['warn', '예매 필수 · 일주일 전에도 매진돼요'], ['info', '데이 투어 약 3시간'], ['ok', '공식 운영사에서만 예매'], ['info', '페리 Pier 33 출발']],
      ko_cap: '샌프란시스코 앞바다 약 2km(1.25마일) 거리에 있는 섬으로, 옛 교도소로 유명해요. 페리는 Pier 33에서 출발하고, 공식 운영사(Alcatraz City Cruises)에서만 탈 수 있어요. 인기가 많아 티켓이 일찍 매진되니 날짜가 정해지면 먼저 예매하세요.',
      en_cap: 'A small island about 1.25 miles offshore, famous as a former prison. Ferries leave from Pier 33 and only the official operator, Alcatraz City Cruises, runs them. Tickets sell out early, so book as soon as the date is set.' },
    { id: 'muir', area: 'far', ico: '🌲', ko: '뮤어 우즈 국립공원', en: 'Muir Woods National Monument', loc: '마린 카운티 · 금문교 북쪽', locEn: 'Marin County · north of the Golden Gate',
      img: '1/12/Muir_Woods_National_Monument_(47879029461).jpg', ll: [37.89194, -122.57083], drive: [80, 89.0],
      site: ['https://gomuirwoods.com/', '주차·셔틀 예약'],
      tags: [['warn', '주차·셔틀 예약 필수'], ['warn', '현장 휴대폰 신호 없음'], ['info', '입장료 별도'], ['info', '왕복 2시간 40분 이상']],
      ko_cap: '아주 오래된 거대한 레드우드 숲 사이를 걷는 국립공원이에요. 차를 가져가거나 셔틀을 타려면 연중 매일 예약이 필요해요. 현장에서는 예약을 팔지 않고 휴대폰 신호도 없어서, 예약증을 미리 저장해 가야 해요.',
      en_cap: 'Walk among giant, ancient redwoods. A parking or shuttle reservation is required every day of the year, none are sold on site, and there is no cell signal, so save your reservation beforehand.' },
    { id: 'twin', area: 'sf', ico: '🌄', ko: '트윈 픽스 전망대', en: 'Twin Peaks', loc: '샌프란시스코 중심부', locEn: 'Central San Francisco',
      img: '9/9c/Twin_Peaks_2022_Aerial.png', ll: [37.75159, -122.44772], drive: [59, 72.7],
      tags: [['warn', '1/28(목) 공식 일정에 포함'], ['ok', '무료'], ['info', '시내·베이가 한눈에'], ['info', '안개 낀 날은 전망이 가려요']],
      ko_cap: '샌프란시스코 한가운데 솟은 두 언덕이에요. 올라가면 시내 건물과 베이 지역이 한눈에 보이는 전망 명소예요. 입장료는 없고, 안개가 끼면 전망이 가릴 수 있으니 날씨를 보고 가세요.',
      en_cap: 'Two hills at the heart of the city with sweeping views of downtown and the bay. Free to visit, but fog can hide the view, so check the weather.' },
    { id: 'painted', area: 'sf', ico: '🏠', ko: '알라모 스퀘어 · 페인티드 레이디스', en: 'Painted Ladies, Alamo Square', loc: '샌프란시스코 · 알라모 스퀘어', locEn: 'San Francisco · Alamo Square',
      img: '7/71/Painted_Ladies_San_Francisco_January_2013_panorama_2.jpg', ll: [37.77639, -122.43306], drive: [53, 62.5],
      tags: [['ok', '무료'], ['info', '사진 명소'], ['info', '공원 언덕에서 촬영']],
      ko_cap: '알라모 스퀘어 공원 맞은편에 줄지어 선 알록달록한 빅토리아풍 집들이에요. 공원 언덕 위에서 집들과 시내 스카이라인을 함께 담을 수 있어요.',
      en_cap: 'A row of colorful Victorian houses facing Alamo Square Park. From the hill in the park you can frame them together with the downtown skyline.' },
    { id: 'lands', area: 'sf', ico: '🌊', ko: '랜즈 엔드 해안 산책로', en: "Lands End Coastal Trail", loc: '샌프란시스코 북서쪽 끝', locEn: 'Northwest tip of San Francisco',
      img: '8/88/Coastal_Trail_and_Golden_Gate_Bridge,_April_2019.JPG', ll: [37.78493, -122.50553], drive: [66, 68.4],
      tags: [['ok', '무료'], ['info', '걷기 좋은 신발'], ['info', '바람 대비 겉옷']],
      ko_cap: '금문교와 태평양이 함께 보이는 해안 산책길이에요. 근처에는 옛 수영장 시설 ‘Sutro Baths’ 터도 있어요. 바닷바람이 차니 겉옷과 편한 신발을 챙기세요.',
      en_cap: 'A coastal trail with views of the Golden Gate Bridge and the Pacific, near the ruins of the old Sutro Baths. It is breezy, so bring a jacket and comfortable shoes.' },
    { id: 'cas', area: 'sf', ico: '🔬', ko: '캘리포니아 과학 아카데미', en: 'California Academy of Sciences', loc: '샌프란시스코 · 골든게이트 파크', locEn: 'San Francisco · Golden Gate Park',
      img: '9/9a/California-06239_-_California_Academy_of_Sciences_(20449900470).jpg', ll: [37.7701, -122.4664], drive: [58, 65.7],
      site: ['https://www.calacademy.org/', '공식 사이트'],
      tags: [['warn', '1/28 골든게이트 공원 일정과 같은 곳'], ['info', '입장료 유료'], ['info', '실내 코스 · 비 오는 날에도 좋아요'], ['info', '운영시간은 공식 사이트 확인']],
      ko_cap: '골든게이트 파크 안에 있는 복합 과학관이에요. 수족관, 플라네타리움, 열대우림 돔, 자연사 박물관이 한 건물에 모여 있어요. 입장료와 운영시간은 방문 전에 공식 사이트에서 확인해 주세요.',
      en_cap: 'A science museum in Golden Gate Park with an aquarium, planetarium, rainforest dome and natural history museum under one roof. Check hours and tickets on the official site before you go.' },
    { id: 'ferry', area: 'sf', ico: '🕰️', ko: '페리 빌딩 마켓플레이스', en: 'Ferry Building Marketplace', loc: '샌프란시스코 · 엠바카데로', locEn: 'San Francisco · Embarcadero',
      img: 'c/c0/Ferry_Building_San_Francisco_from_Hyatt_Regency_with_R-Evolution_and_Bay_Bridge_2026_dllu.jpg', ll: [37.7955, -122.3937], drive: [49, 58.8],
      site: ['https://www.ferrybuildingmarketplace.com/', '공식 사이트'],
      tags: [['ok', '1/23(토)은 파머스마켓 날'], ['info', '토 8–14시 · 화·목 10–14시'], ['info', '비가 와도 열려요']],
      ko_cap: '베이 브리지가 보이는 엠바카데로의 시계탑 건물이에요. 안쪽에는 지역 식품 가게와 카페, 식당이 모여 있어요. 파머스마켓은 토요일 8시~14시(화·목은 10시~14시)에 열려서, 토요일인 1/23에 가면 시장까지 함께 즐길 수 있어요.',
      en_cap: 'The clock-tower building on the Embarcadero, with local food shops, cafes and restaurants inside. The farmers market runs Saturday 8am–2pm (Tue/Thu 10am–2pm), so Saturday Jan 23 is a market day.' },
    { id: 'palace', area: 'sf', ico: '🏛️', ko: '팰리스 오브 파인 아츠', en: 'Palace of Fine Arts', loc: '샌프란시스코 · 마리나', locEn: 'San Francisco · Marina District',
      img: '1/16/Palace_of_Fine_Arts_(16794p).jpg', ll: [37.80278, -122.44833], drive: [59, 64.7],
      tags: [['ok', '야외 무료'], ['info', '연못 산책 · 사진 명소'], ['info', '금문교·롬바드 거리와 가까워요']],
      ko_cap: '1915년 파나마-태평양 만국박람회 때 지은 로마풍 건축물이에요. 연못과 둥근 지붕 건물이 어우러져 산책하며 사진 찍기 좋아요. 금문교, 롬바드 거리와 가까운 지역이에요.',
      en_cap: 'A Roman-style landmark built for the 1915 Panama-Pacific Exposition. The lagoon and rotunda make a lovely stroll and photo stop, close to the Golden Gate Bridge and Lombard Street.' },
    { id: 'monterey', area: 'far', ico: '🐠', ko: '몬터레이 베이 수족관', en: 'Monterey Bay Aquarium', loc: '몬터레이 · 캐너리 로우', locEn: 'Monterey · Cannery Row',
      img: '2/26/Monterey_Bay_Aquarium_exterior_August_2016.jpg', ll: [36.6181, -121.9019], drive: [105, 139.0],
      site: ['https://www.montereybayaquarium.org/', '공식 사이트'],
      tags: [['warn', '티켓은 온라인 예매만'], ['warn', '숙소에서 편도 약 1시간 45분'], ['info', '자유일 하루를 통째로']],
      ko_cap: '캐너리 로우에 있는 대형 해양 수족관이에요. 거대한 켈프(다시마) 숲 수조가 대표 볼거리예요. 티켓은 공식 사이트에서 온라인으로만 팔아서 미리 사야 해요. 숙소에서 한쪽만 약 1시간 45분이라, 하루를 통째로 써야 해요.',
      en_cap: 'A large marine aquarium on Cannery Row, best known for its giant kelp forest tank. Tickets are sold online only. It is about 1 h 45 min each way from the hotel, so plan a full day.' },
    /* ── 교육·AI 인사이트 (공식 일정에 없는 곳) · education & AI picks ── */
    { id: 'exploratorium', th: 'edu', area: 'sf', ico: '🔬', ko: '익스플로라토리움', en: 'Exploratorium', loc: '샌프란시스코 · Pier 15', locEn: 'San Francisco · Pier 15',
      img: 'd/d9/Exploratorium_Pier_15_(San_Francisco).JPG', ll: [37.80090, -122.39853], drive: [50, 59.5],
      site: ['https://www.exploratorium.edu/', '공식 사이트'],
      tags: [['edu', '🎓 체험형 학습 · 교사 연수'], ['ok', '1/23(토) 10–17 · 1/24(일) 12–17'], ['warn', '월요일 휴관'], ['info', '성인 약 $36']],
      ko_cap: '직접 만지고 실험하며 배우는 과학관이에요. 전시 뒤편에서는 ‘Teacher Institute’를 운영하며 중·고등 과학 교사 연수, 신규 교사 코칭, 수업 도구 개발을 해 와서 ‘가르치는 방식’을 보러 가기 좋아요. 3~4시간은 잡고 가세요.',
      en_cap: 'A hands-on science museum where you learn by experimenting. Behind the exhibits it runs a Teacher Institute for secondary science teachers (multi-year training, coaching, classroom tools), so it is a good place to see how teaching is designed. Allow 3–4 hours.' },
    { id: 'thetech', th: 'edu', area: 'valley', ico: '🤖', ko: '더 테크 인터랙티브', en: 'The Tech Interactive', loc: '산호세 다운타운', locEn: 'Downtown San Jose',
      img: 'b/bc/The_Tech_Museum_of_Innovation_in_Downtown_San_Jose.jpg', ll: [37.33144, -121.89073], drive: [23, 26.0],
      site: ['https://www.thetech.org/', '공식 사이트'],
      tags: [['edu', '🤖 AI 리터러시 전시'], ['ok', '주말 운영'], ['warn', '월·화 휴관'], ['info', '숙소에서 약 23분']],
      ko_cap: '실리콘밸리 대표 과학·기술 교육관이에요. ‘AI Sandbox’ 갤러리의 ‘Dream Garden’은 몸짓과 아이디어를 AI가 실시간으로 바꿔 주는 체험형 전시로, AI를 쉽게 이해시키는 방법을 볼 수 있어요. 미국 ‘AI 리터러시의 날’ 행사도 여기서 크게 열렸어요.',
      en_cap: 'Silicon Valley’s flagship science and tech learning center. Dream Garden in its AI Sandbox gallery turns your movements and ideas into a live AI-driven world, a good example of teaching AI literacy. It also hosted a major National AI Literacy Day event.' },
    { id: 'lawrence', th: 'edu', area: 'east', ico: '🧪', ko: '로렌스 과학관 (UC 버클리)', en: 'Lawrence Hall of Science', loc: '버클리 언덕 · UC 버클리', locEn: 'Berkeley Hills · UC Berkeley',
      img: '4/4a/LawrenceHallofScience2007_crop.jpg', ll: [37.88029, -122.24646], drive: [47, 51.6],
      site: ['https://lawrencehallofscience.org/', '공식 사이트'],
      tags: [['edu', '🎓 대학이 운영하는 공공 과학관'], ['ok', '수~일 10:00–17:00'], ['warn', '1/4–1/8 휴관(방문일은 무관)'], ['info', '입장료 $27']],
      ko_cap: 'UC 버클리가 운영하는 공공 과학관이에요. 대학 연구자들이 유초중고 과학 교육과정을 만들어 학교에 보급하고, 아이들이 AI를 어떻게 이해하는지 연구하는 전시(‘Virtually Human’)도 있어요. 언덕 위라 베이 전망도 좋아요.',
      en_cap: 'UC Berkeley’s public science center. Its researchers design TK–12 science curricula used by school districts, and an exhibit studies how young learners make sense of AI. Great bay views from the hill.' },
    { id: 'waymo', th: 'edu', area: 'sf', ico: '🚕', ko: '웨이모 로보택시 타 보기', en: 'Ride a Waymo robotaxi', loc: '샌프란시스코 · 반도 · 남부 일부', locEn: 'San Francisco, Peninsula, parts of South Bay',
      img: '7/75/Waymo_Jaguar_I-Pace_in_San_Francisco_2023_dllu.jpg', ll: [37.78797, -122.40750], drive: [50, 59.5],
      site: ['https://waymo.com/', '공식 사이트'],
      tags: [['edu', '🤖 운전자 없는 AI 체험'], ['warn', '한국 앱스토어에 없을 수 있어요'], ['ok', 'SF 시내는 누구나 이용'], ['info', '아마존 Zoox도 대기자 신청 가능']],
      ko_cap: '운전석이 비어 있는 자율주행 택시예요. 샌프란시스코에서는 앱만 받으면 누구나 부를 수 있고, 반도와 마운틴뷰·서니베일·산호세 일부까지 다녀요. 앱 다운로드 국가가 제한돼 있어 출국 전에 설치가 되는지 꼭 확인해 주세요. 자유일 시내 이동을 이걸로 해 보면 AI를 가장 실감 나게 경험할 수 있어요.',
      en_cap: 'A driverless taxi. In San Francisco anyone can hail one with the app, and service reaches the Peninsula and parts of the South Bay. App availability varies by country, so check that it installs before departure.' },
    { id: 'metalab', th: 'edu', area: 'sf', ico: '🕶️', ko: '메타 랩 (AI 안경 체험 매장)', en: 'Meta Lab Burlingame', loc: '벌링게임 · SFO 공항 근처', locEn: 'Burlingame · near SFO',
      img: '8/85/Meta_Quest_3_-_3.jpg', ll: [37.59104, -122.33637], drive: [35, 45.2],
      site: ['https://www.meta.com/meta-lab/burlingame/', '매장 안내'],
      tags: [['edu', '🤖 AI 안경·VR 시연'], ['ok', '토 10–18 · 일 11–18'], ['warn', '화면형 AI 안경은 시연 예약'], ['info', '입장 무료']],
      ko_cap: '메타가 직접 운영하는 매장으로, AI 안경(레이밴·오클리 메타)과 VR 헤드셋을 직접 써 볼 수 있어요. 렌즈 안에 화면이 뜨는 ‘Meta Ray-Ban Display’는 시연 예약을 하면 손짓으로 조작해 볼 수 있어요. 공항 근처라 귀국일 동선에도 끼워 넣기 좋아요.',
      en_cap: 'Meta’s own store where you can try AI glasses (Ray-Ban and Oakley Meta) and VR headsets. Book a demo to try the in-lens display glasses controlled by hand gestures. Close to SFO.' },
    { id: 'usf', th: 'edu', area: 'sf', ico: '📊', ko: '샌프란시스코대 · 데이터 인스티튜트', en: 'USF · Data Institute', loc: '샌프란시스코 · 본교와 다운타운 캠퍼스', locEn: 'San Francisco · main and downtown campuses',
      img: 'e/e7/Saint_Ignatius_Church,_University_of_San_Francisco,_left_side_view.jpg', ll: [37.77610, -122.45046], drive: [57, 64.7],
      site: ['https://www.usfca.edu/data-institute', '데이터 인스티튜트'],
      tags: [['edu', '🎓 데이터·AI 교육 허브'], ['warn', '인스티튜트는 평일 9–17만 운영'], ['ok', '주말엔 본교 캠퍼스 산책'], ['info', '팀 제안 기관']],
      ko_cap: '사전 회의에서 추천이 나온 곳이에요. 데이터 인스티튜트는 2016년에 문을 연 데이터 과학·AI 교육·연구 허브로, 다운타운 캠퍼스(101 Howard St)에서 학위·재직자 과정과 AI·데이터 윤리 센터를 운영해요. 평일에만 열어서 주말에는 본교 캠퍼스(성 이그나티우스 성당)를 둘러보는 정도가 현실적이에요.',
      en_cap: 'Suggested in our pre-trip meeting. The Data Institute, founded in 2016, is a hub for data science and AI degrees, professional courses and an AI and data ethics center at the downtown campus (101 Howard St). It is open weekdays only, so on weekends a walk around the main campus is the realistic option.' },
    { id: 'kinglib', th: 'edu', area: 'valley', ico: '📚', ko: '킹 도서관 (대학+시립 통합)', en: 'Dr. Martin Luther King Jr. Library', loc: '산호세 주립대 캠퍼스', locEn: 'San José State University campus',
      img: 'b/ba/Kinglibrary.jpg', ll: [37.33545, -121.88496], drive: [23, 25.1],
      site: ['https://library.sjsu.edu/', '도서관 안내'],
      tags: [['edu', '🎓 대학·시립 도서관 통합 모델'], ['warn', '1/26 SJSU 투어 때 함께 요청해 볼 만'], ['info', '8층 건물'], ['info', '테크 인터랙티브와 가까워요']],
      ko_cap: '산호세 주립대 도서관과 산호세 시립 중앙도서관을 하나로 합친 곳이에요. 대학 도서관과 공공도서관의 서비스·장서를 통합한 미국 최초 사례로, 시 도서관장과 대학 도서관장이 함께 운영해요. 대학과 지역이 시설을 함께 쓰는 방식을 볼 수 있어요.',
      en_cap: 'The joint library of San José State University and the City of San José, the first in the US to merge a major university library with a public library system. It is co-managed by the city librarian and the university library dean.' },
    { id: 'hpgarage', th: 'edu', area: 'valley', ico: '🏚️', ko: 'HP 차고 (실리콘밸리 탄생지)', en: 'HP Garage', loc: '팰로앨토 · 주택가', locEn: 'Palo Alto · residential street',
      img: '8/80/HP_Garage.jpg', ll: [37.44307, -122.15481], drive: [28, 26.4],
      tags: [['edu', '💡 창업 문화의 출발점'], ['warn', '내부 관람 불가 · 길에서만'], ['ok', '무료 · 10분이면 충분'], ['info', '조용한 주택가예요']],
      ko_cap: '1939년 휴렛과 패커드가 HP를 창업한 차고로, ‘실리콘밸리의 탄생지’로 불려요. 스탠퍼드가 졸업생 창업을 장려하던 흐름에서 시작된 곳이라 대학과 산업이 이어진 역사를 볼 수 있어요. 내부는 공개하지 않고, 인도와 진입로에서만 보고 사진을 찍을 수 있어요.',
      en_cap: 'The 1939 garage where Hewlett and Packard founded HP, known as the birthplace of Silicon Valley. It is not open for tours; view and photograph it from the sidewalk and driveway, and respect the neighbors.' },
    { id: 'cerebral', th: 'edu', area: 'sf', ico: '🧠', ko: '‘세레브럴 밸리’ · AI 커뮤니티 행사', en: '“Cerebral Valley” · AI meetups', loc: '샌프란시스코 헤이즈밸리 · 미드마켓', locEn: 'Hayes Valley · Mid-Market, SF',
      img: 'c/cc/Hayes_and_Octavia_-_panoramio.jpg', ll: [37.7764, -122.4262], drive: [51, 61.7],
      site: ['https://lu.ma/sf', 'SF 행사 찾기(Luma)'],
      tags: [['edu', '🤖 AI 스타트업·해커하우스 동네'], ['warn', '행사는 날짜별로 미리 검색'], ['info', 'Frontier Tower 공개 행사'], ['info', '페인티드 레이디스와 가까워요']],
      ko_cap: '헤이즈밸리 일대는 생성형 AI 스타트업과 ‘해커하우스’가 모여 ‘세레브럴 밸리’라는 별명이 붙었어요. 근처 마켓 스트리트의 Frontier Tower는 AI·로보틱스 등 16개 층으로 된 기술 커뮤니티 건물로, 공개 행사와 오픈하우스를 자주 열어요. 자유일 날짜로 행사를 검색해 한두 개 들어가 보면 현장 분위기를 가장 생생하게 느낄 수 있어요.',
      en_cap: 'Hayes Valley earned the nickname Cerebral Valley for its cluster of generative AI startups and hacker houses. Nearby, Frontier Tower is a 16-floor tech community building that often hosts public events and open houses. Search events for our free days.' },
    { id: 'scu', th: 'edu', area: 'valley', ico: '⚖️', ko: '산타클라라대 · 마쿨라 응용윤리센터', en: 'Santa Clara University · Markkula Center', loc: '산타클라라', locEn: 'Santa Clara',
      img: 'c/c5/Mission_Santa_Clara.jpg', ll: [37.34934, -121.94142], drive: [22, 25.6],
      site: ['https://www.scu.edu/ethics/', '마쿨라 센터'],
      tags: [['edu', '⚖️ AI 윤리 연구'], ['ok', '캠퍼스 산책 가능'], ['info', '숙소에서 약 22분'], ['info', '캠퍼스 안 미션 성당']],
      ko_cap: '1986년부터 응용윤리를 다뤄 온 마쿨라 센터가 있는 대학이에요. 최근에는 ‘AI가 선한 힘이 되도록’을 주제로 AI 윤리 강연과 자료를 많이 내고 있어서, 대학에서 AI를 쓸 때의 기준과 위험 관리에 참고가 돼요. 캠퍼스 중앙의 미션 산타클라라 성당도 볼거리예요.',
      en_cap: 'Home to the Markkula Center for Applied Ethics, a leader in applied ethics since 1986 that now publishes widely on AI ethics. Useful for thinking about AI guidelines and risk on campus. The historic Mission Santa Clara sits at the heart of campus.' }
  ];
  const BYID = Object.fromEntries(PLACES.map(p => [p.id, p]));
  const imgUrl = (p) => { const [d1, d2, ...r] = p.img.split('/'); const n = encodeURI(r.join('/')); return `https://upload.wikimedia.org/wikipedia/commons/thumb/${d1}/${d2}/${n}/960px-${n}`; };
  const fileName = (p) => p.img.split('/').slice(2).join('/');
  const mapUrl = (p) => `https://www.google.com/maps/search/?api=1&query=${p.ll[0]},${p.ll[1]}`;

  /* ── 상태 · state ── */
  let srv = { likes: {}, cmts: [] };      // 시트에서 읽은 값
  const pendL = new Map();                // `${place}|${name}` → {on,t}  (방금 누른 좋아요, 시트 반영 전)
  let pendC = [];                         // 방금 쓴 댓글 (시트 반영 전)
  let sort = 'base', area = 'all', timer = null, active = false, expanded = new Set();

  const likeSet = (id) => {
    const s = new Set(srv.likes[id] || []), now = Date.now();
    for (const [k, v] of pendL) {
      if (now - v.t > 30000) { pendL.delete(k); continue; }
      const i = k.indexOf('|'); if (k.slice(0, i) !== id) continue;
      const n = k.slice(i + 1); v.on ? s.add(n) : s.delete(n);
    }
    return s;
  };
  const cmtList = (id) => {
    const base = srv.cmts.filter(c => c.place === id);
    const extra = pendC.filter(c => c.place === id && !base.some(b => b.name === c.name && b.text === c.text));
    return base.concat(extra).sort((a, b) => (Date.parse(a.time) || 0) - (Date.parse(b.time) || 0));
  };
  const ranked = () => PLACES.map((p, i) => ({ p, i, n: likeSet(p.id).size })).sort((a, b) => b.n - a.n || a.i - b.i);

  /* ── 시트 읽기 ── */
  async function refresh() {
    const [l, c] = await Promise.all([S.read(S.TAB.like), S.read(S.TAB.cmt)]);
    S.live($('#pLive'), l === null ? c : l); if (l === null && c === null) return;
    if (l) { const m = {}; l.forEach(r => { if (r[0] && r[1]) (m[r[0]] = m[r[0]] || []).push(r[1]); }); srv.likes = m;
      for (const [k, v] of pendL) { const i = k.indexOf('|'); const has = (m[k.slice(0, i)] || []).includes(k.slice(i + 1)); if (has === v.on) pendL.delete(k); } }
    if (c) { srv.cmts = c.filter(r => r[0] && r[2]).map(r => ({ place: r[0], name: r[1], text: r[2], time: r[3] }));
      pendC = pendC.filter(x => Date.now() - x.t < 60000 && !srv.cmts.some(b => b.place === x.place && b.name === x.name && b.text === x.text)); }
    paintAll();
  }

  /* ── 화면 그리기 ── */
  const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.8 4.8 6.3 4.8c2.1 0 3.9 1.2 5.7 3.4 1.8-2.2 3.6-3.4 5.7-3.4 3.5 0 5.4 3.6 3.9 7C19.5 16.4 12 21 12 21z"/></svg>';
  function postHtml(p, rank) {
    const dm = p.drive[0], dt = dm >= 60 ? `${Math.floor(dm / 60)}시간 ${dm % 60 ? dm % 60 + '분' : ''}` : `${dm}분`;
    return `
    <article class="post" id="post-${p.id}" data-id="${p.id}">
      <header class="post-hd">
        <span class="av av-${p.area}">${p.ico}</span>
        <div class="post-who"><b>${esc(p.ko)}</b><small>${esc(p.loc)} · 숙소에서 차로 약 ${dt}</small></div>
        <span class="rk" data-rk>#${rank}</span>
      </header>
      <div class="post-img" data-dbl>
        <img src="${imgUrl(p)}" alt="${esc(p.en)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        <span class="burst" aria-hidden="true">${heart}</span>
        <span class="drive">🚗 ${dm}분 · ${p.drive[1].toFixed(0)}km</span>
      </div>
      <div class="post-act">
        <button class="like" data-like aria-label="좋아요 / Like" aria-pressed="false">${heart}</button>
        <button class="cbtn" data-cfocus aria-label="댓글 / Comment"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5c0 4.4-4 8-9 8-1.2 0-2.3-.2-3.4-.6L3.5 20.5l1.6-4.2C3.8 14.9 3 13.3 3 11.5c0-4.4 4-8 9-8s9 3.6 9 8z"/></svg></button>
        <a class="mapb" href="${mapUrl(p)}" target="_blank" rel="noopener">📍 지도 <small>Map</small></a>
        ${p.site ? `<a class="siteb" href="${p.site[0]}" target="_blank" rel="noopener">${esc(p.site[1])} ↗</a>` : ''}
      </div>
      <div class="post-likes" data-likes></div>
      <div class="post-tags">${p.tags.map(t => `<span class="tg tg-${t[0]}">${esc(t[1])}</span>`).join('')}</div>
      <div class="post-cap"><p><b>${esc(p.ko)}</b> ${esc(p.ko_cap)}</p><p class="en">${esc(p.en_cap)}</p></div>
      <div class="post-cmts" data-cmts></div>
      <form class="post-add" data-add><input type="text" maxlength="300" placeholder="댓글 달기… · Add a comment" aria-label="댓글 입력"><button type="submit">게시</button></form>
      <p class="post-credit">사진 · <a href="https://commons.wikimedia.org/wiki/File:${encodeURI(fileName(p))}" target="_blank" rel="noopener">Wikimedia Commons</a></p>
    </article>`;
  }
  function paintPost(id) {
    const el = document.getElementById('post-' + id); if (!el) return;
    const set = likeSet(id), me = S.getName(), on = !!me && set.has(me), n = set.size;
    const lb = el.querySelector('[data-like]'); lb.classList.toggle('on', on); lb.setAttribute('aria-pressed', on);
    const names = [...set].sort((a, b) => (a === me ? -1 : b === me ? -1 : 0));
    const show = names.slice(0, 3).map(x => x === me ? '나' : x).join(', ');
    el.querySelector('[data-likes]').innerHTML = n
      ? `<b>♥ ${n}</b><span> · ${esc(show)}${n > 3 ? ` 외 ${n - 3}명` : ''}님이 좋아해요</span>`
      : '<span class="muted">아직 좋아요가 없어요 · 첫 번째로 눌러 보세요</span>';
    const list = cmtList(id), open = expanded.has(id), shown = open ? list : list.slice(-2);
    el.querySelector('[data-cmts]').innerHTML =
      (list.length > 2 ? `<button type="button" class="more" data-more>${open ? '댓글 접기' : `댓글 ${list.length}개 모두 보기`}</button>` : '') +
      shown.map(c => `<p class="cm"><b>${esc(c.name || '익명')}</b> ${esc(c.text)} <time>${esc(S.ago(c.time))}</time>${c.name === me && !c.t ? ` <button type="button" class="cx" data-cdel="${esc(c.time)}">지우기</button>` : ''}</p>`).join('');
  }
  function paintRank() {
    const box = $('#pRank'); if (!box) return;
    const r = ranked(), max = Math.max(1, ...r.map(x => x.n));
    box.querySelector('ol').innerHTML = r.map((x, k) => `
      <li><button type="button" data-go="${x.p.id}"><i>${k + 1}</i><span>${esc(x.p.ko)}</span><em>♥ ${x.n}</em><u style="width:${Math.round(x.n / max * 100)}%"></u></button></li>`).join('');
    r.forEach((x, k) => { const t = document.querySelector(`#post-${x.p.id} [data-rk]`); if (t) t.textContent = x.n ? '#' + (k + 1) : ''; });
  }
  function paintAll() { PLACES.forEach(p => paintPost(p.id)); paintRank(); }

  function renderFeed() {
    let list = PLACES.filter(p => area === 'all' || (area === 'edu' ? p.th === 'edu' : p.area === area));
    const order = ranked().map(x => x.p.id);
    if (sort === 'likes') list = list.slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    $('#pFeed').innerHTML = list.map((p, i) => postHtml(p, order.indexOf(p.id) + 1)).join('') || '<p class="muted center">이 분류에는 아직 없어요</p>';
    paintAll();
  }

  /* ── 동작 · actions ── */
  async function toggleLike(id, forceOn) {
    const me = await S.ensureName(); if (!me) return;
    const on = forceOn === true ? true : !likeSet(id).has(me);
    if (forceOn === true && likeSet(id).has(me)) return;
    pendL.set(id + '|' + me, { on, t: Date.now() });
    paintPost(id); paintRank();
    const r = await S.call({ action: 'like', place: id, name: me, on }, 40000);
    if (!r || !r.ok) { pendL.delete(id + '|' + me); paintPost(id); paintRank(); S.toast('저장하지 못했어요. 인터넷을 확인해 주세요'); return; }
    setTimeout(refresh, 3000); setTimeout(refresh, 9000);
  }
  async function addComment(id, input) {
    const text = input.value.trim(); if (!text) return;
    const me = await S.ensureName(); if (!me) return;
    const c = { place: id, name: me, text: text.slice(0, 300), time: new Date().toISOString(), t: Date.now() };
    pendC.push(c); input.value = ''; expanded.add(id); paintPost(id);
    const r = await S.call({ action: 'comment', cid: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), place: id, name: me, text: c.text }, 40000);
    if (!r || !r.ok) { pendC = pendC.filter(x => x !== c); paintPost(id); input.value = c.text; S.toast('저장하지 못했어요. 인터넷을 확인해 주세요'); return; }
    setTimeout(refresh, 3000); setTimeout(refresh, 9000);
  }
  async function delComment(id, time, btn) {
    if (!btn.dataset.sure) { btn.dataset.sure = 1; btn.textContent = '한 번 더 누르면 지워요'; setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.textContent = '지우기'; } }, 4000); return; }
    btn.disabled = true; const r = await S.call({ action: 'commentdel', place: id, name: S.getName(), time }, 40000);
    if (!r || !r.ok) { btn.disabled = false; return S.toast('지우지 못했어요. 잠시 뒤 다시 눌러 주세요'); }
    srv.cmts = srv.cmts.filter(c => !(c.place === id && c.time === time && c.name === S.getName())); paintPost(id); S.toast('댓글을 지웠어요');
  }
  function goTo(id) {
    if (!document.getElementById('post-' + id)) { area = 'all'; paintBar(); renderFeed(); }
    const el = document.getElementById('post-' + id); if (!el) return;
    const root = $('#places'); root.scrollTo({ top: el.offsetTop - 72, behavior: 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  function paintBar() {
    $('#pSort').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.s === sort));
    $('#pArea').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.a === area));
  }
  function paintMe() {
    const n = S.getName(); const b = $('#pMe'); if (!b) return;
    b.innerHTML = n ? `<span>나</span><b>${esc(n)}</b><i>✎</i>` : '<span>이름 정하기</span><i>✎</i>';
    PLACES.forEach(p => paintPost(p.id));
  }

  function build() {
    const root = $('#places');
    root.innerHTML = `
      <div class="feed-col">
        <header class="feed-top">
          <div class="brand-kicker">KMU AHEAD 2027 · 현지 방문 리스트</div>
          <h1>가보고 싶은 곳 <span>Places we might visit</span></h1>
          <p class="feed-sub">현지 자유 일정에 갈 만한 곳 20곳을 모았어요. <b>🎓 교육·AI</b>를 누르면 연수 주제와 맞는 곳만 볼 수 있어요. 마음에 드는 곳에 <b>♥</b>를 누르고 댓글을 남겨 주세요. 나중에 <b>♥ 많은 순</b>으로 정해서 가요!<br>
            <span>자유 일정은 1/23(토) · 1/24(일) 이틀이에요. 여행사 일정표상 이 이틀은 전용차량 없는 자체활동이에요.</span></p>
          <div class="feed-meta">
            <div class="live"><i></i><b id="pLive">불러오는 중 · Loading</b></div>
            <button class="me-chip" id="pMe" type="button"></button>
          </div>
        </header>
        <div class="feed-bar">
          <div class="seg" id="pSort" role="tablist"><button data-s="base" class="on">기본순</button><button data-s="likes">♥ 많은 순</button></div>
          <div class="chips" id="pArea"><button data-a="all" class="on">전체</button><button data-a="edu">🎓 교육·AI</button>${Object.entries(AREAS).map(([k, v]) => `<button data-a="${k}">${v.ko}</button>`).join('')}</div>
        </div>
        <details class="rank" id="pRank" open><summary>🏆 ♥ 순위 <small>Top picks</small></summary><ol></ol></details>
        <div id="pFeed"></div>
        <p class="feed-foot">이동시간은 숙소(DoubleTree by Hilton)에서 차로 갈 때, 교통 체증이 없다고 보고 계산한 값이에요. 요금과 운영시간, 예약 방법은 바뀔 수 있으니 가기 전에 공식 사이트에서 다시 확인해 주세요.<br>
          Drive times assume free-flowing traffic from the hotel. Check official sites for current hours, prices and reservations.</p>
      </div>`;
    root.addEventListener('click', (e) => {
      const t = e.target;
      const like = t.closest('[data-like]'); if (like) return toggleLike(like.closest('.post').dataset.id);
      const cf = t.closest('[data-cfocus]'); if (cf) return cf.closest('.post').querySelector('.post-add input').focus();
      const cx = t.closest('[data-cdel]'); if (cx) return delComment(cx.closest('.post').dataset.id, cx.dataset.cdel, cx);
      const more = t.closest('[data-more]'); if (more) { const id = more.closest('.post').dataset.id; expanded.has(id) ? expanded.delete(id) : expanded.add(id); return paintPost(id); }
      const go = t.closest('[data-go]'); if (go) return goTo(go.dataset.go);
      const s = t.closest('#pSort button'); if (s) { sort = s.dataset.s; paintBar(); return renderFeed(); }
      const a = t.closest('#pArea button'); if (a) { area = a.dataset.a; paintBar(); return renderFeed(); }
      if (t.closest('#pMe')) return S.askName();
    });
    root.addEventListener('dblclick', (e) => { const im = e.target.closest('[data-dbl]'); if (!im) return; const p = im.closest('.post'); im.classList.remove('hit'); void im.offsetWidth; im.classList.add('hit'); toggleLike(p.dataset.id, true); });
    root.addEventListener('submit', (e) => { const f = e.target.closest('[data-add]'); if (!f) return; e.preventDefault(); addComment(f.closest('.post').dataset.id, f.querySelector('input')); });
    S.onName(paintMe);
    paintMe(); renderFeed();
  }

  let built = false;
  function enter() {
    document.body.classList.add('mode-places'); active = true;
    if (!built) { build(); built = true; }
    $('#places').scrollTop = 0;
    refresh(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  }
  function exit() { document.body.classList.remove('mode-places'); active = false; clearInterval(timer); }
  window.QPLACES = { enter, exit, PLACES };
})();
