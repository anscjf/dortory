let housingResearch = { loaded: false, records: [], sources: [], coverage: {} };
let researchCatalogRequest;

async function readCatalogResource(api, file) {
  try {
    const response = await fetch(api, { signal: AbortSignal.timeout(12000) });
    if (response.ok) {
      const catalog = await response.json();
      if (catalog?.importedAt) return catalog;
    }
  } catch {
    // Continue to the bundled snapshot if the database cannot be reached.
  }
  const response = await fetch(file);
  if (!response.ok) throw new Error(label("자료를 불러오지 못했습니다.", "Không tải được dữ liệu."));
  const catalog = await response.json();
  if (!catalog.addressTable) return catalog;
  const { expandHousingAddressTable } = await import("./housing-catalog-data.js");
  return expandHousingAddressTable(catalog);
}

async function loadResearchCatalogs() {
  researchCatalogRequest ??= Promise.allSettled([
    readCatalogResource("/api/catalog/research?limit=5000", "./housing-research.json"),
    readCatalogResource("/api/workplaces?limit=5000", "./workplaces.json"),
  ]).then((results) => {
    if (results[0].status === "fulfilled") housingResearch = { ...housingResearch, ...results[0].value, loaded: true };
    if (results[1].status === "fulfilled") workplaceDirectory = { ...workplaceDirectory, ...results[1].value, loaded: true };
  }).catch(() => { researchCatalogRequest = undefined; });
  await researchCatalogRequest;
}

function researchedHousing() {
  return housingResearch.records.map((item) => ({
    ...item,
    name: typeof item.block === "string" && item.block.endsWith("동") && item.name?.endsWith(" " + item.block + "동") ? item.name.slice(0,-1) : item.name,
    area: Object.keys(HOUSING_DISTRICTS).find((key) => HOUSING_DISTRICTS[key] === item.region) || "",
    coordinate: item.coordinate || (Number.isFinite(item.lon) && Number.isFinite(item.lat) ? [item.lon,item.lat] : null),
    source: item.sourceUrl,
    origin: "research",
  }));
}

function housingRecordLabel(home) {
  if (home.verified) return label("입주 조건 확인", "Đã kiểm tra điều kiện");
  if (home.type === "transaction") return label("과거 거래", "Giao dịch trước đây");
  if (home.subtype === "dwelling-in-whole-motel-lease") return label("건물 전체 임대", "Cho thuê cả tòa nhà");
  if (home.subtype === "commercial-upper-floor" || (home.type === "upper-floor-listing" && home.propertyCategory === "상가")) {
    return label("상가 임대", "Cho thuê mặt bằng");
  }
  if (home.type === "upper-floor-listing") return label("상층 공간", "Không gian tầng trên");
  if (home.type === "vacant-listing") return label("공실 공고", "Thông báo chỗ trống");
  if (home.listing) return label("공개 매물", "Tin đăng công khai");
  if (home.type === "building-stock" || home.type === "아파트 현황" || home.origin === "research") {
    return label("주택 현황", "Hiện trạng nhà ở");
  }
  return label("공개 주거 정보", "Thông tin nhà ở công khai");
}

function housingDisplayAddress(home) {
  const address = home.address?.trim() || home.region || "";
  if (!address.includes("*")) return address;
  const visible = address.slice(0, address.indexOf("*")).replace(/[\s\d-]+$/u, "");
  return visible.match(/^.+(?:시|도|군|구|읍|면|동|리|로|길)(?=\s|$)/u)?.[0] || home.region || "";
}

function recordIsUpperFloor(home) {
  return home.type === "upper-floor-listing" || home.upperFloorCandidate === true || Number(home.floor ?? home.floors ?? home.levels) >= 2;
}

const HOUSING_PHOTO_COPY = {
  ko:{streetScene:"인근 도로 로드뷰",original:"매물 게시 사진",empty:"매물 사진 미등록",source:"매물 원문",roadview:"로드뷰로 위치 확인",addressMap:"지도에서 주소 확인",unavailable:"매물 사진을 불러오지 못했습니다",previous:"이전 사진",next:"다음 사진",photos:"게시 사진"},
  vi:{streetScene:"Ảnh đường phố gần địa chỉ",original:"Ảnh trong tin đăng",empty:"Chưa có ảnh căn nhà",source:"Tin đăng gốc",roadview:"Kiểm tra vị trí qua ảnh đường phố",addressMap:"Xem địa chỉ trên bản đồ",unavailable:"Không tải được ảnh trong tin",previous:"Ảnh trước",next:"Ảnh tiếp theo",photos:"Ảnh trong tin"},
  en:{streetScene:"Nearby street view",original:"Listing photos",empty:"No listing photos provided",source:"Original listing",roadview:"Check the location in street view",addressMap:"Find the address on the map",unavailable:"Listing photos could not be loaded",previous:"Previous photo",next:"Next photo",photos:"Posted photos"},
  zh:{streetScene:"地址附近街景",original:"房源发布照片",empty:"尚未提供房源照片",source:"原始房源",roadview:"通过街景确认位置",addressMap:"在地图上确认地址",unavailable:"无法加载房源照片",previous:"上一张",next:"下一张",photos:"发布照片"},
  id:{streetScene:"Tampilan jalan di dekat alamat",original:"Foto dalam iklan",empty:"Foto properti belum tersedia",source:"Iklan asli",roadview:"Periksa lokasi melalui street view",addressMap:"Lihat alamat di peta",unavailable:"Foto iklan tidak dapat dimuat",previous:"Foto sebelumnya",next:"Foto berikutnya",photos:"Foto iklan"},
  tet:{streetScene:"Vista dalan besik hela-fatin",original:"Foto iha anúnsiu",empty:"Seidauk iha foto uma",source:"Anúnsiu orijinál",roadview:"Konfirma fatin iha street view",addressMap:"Haree enderesu iha mapa",unavailable:"La bele hatudu foto anúnsiu",previous:"Foto anteriór",next:"Foto tuirmai",photos:"Foto anúnsiu"},
  ne:{streetScene:"ठेगाना नजिकको सडक दृश्य",original:"विज्ञापनका तस्बिरहरू",empty:"घरका तस्बिर उपलब्ध छैनन्",source:"मूल विज्ञापन",roadview:"स्ट्रिट भ्युमा स्थान हेर्नुहोस्",addressMap:"नक्सामा ठेगाना हेर्नुहोस्",unavailable:"विज्ञापनका तस्बिर लोड भएनन्",previous:"अघिल्लो तस्बिर",next:"अर्को तस्बिर",photos:"प्रकाशित तस्बिरहरू"},
  km:{streetScene:"ទិដ្ឋភាពផ្លូវក្បែរអាសយដ្ឋាន",original:"រូបថតក្នុងប្រកាស",empty:"មិនទាន់មានរូបថតផ្ទះ",source:"ប្រកាសដើម",roadview:"ពិនិត្យទីតាំងតាមរូបភាពផ្លូវ",addressMap:"ពិនិត្យអាសយដ្ឋានលើផែនទី",unavailable:"មិនអាចផ្ទុករូបថតក្នុងប្រកាសបានទេ",previous:"រូបមុន",next:"រូបបន្ទាប់",photos:"រូបថតដែលបានប្រកាស"},
  fil:{streetScene:"Tanawin ng kalye malapit sa address",original:"Mga larawan sa anunsyo",empty:"Walang larawang ibinigay",source:"Orihinal na anunsyo",roadview:"Tingnan ang lokasyon sa street view",addressMap:"Tingnan ang address sa mapa",unavailable:"Hindi ma-load ang mga larawan",previous:"Nakaraang larawan",next:"Susunod na larawan",photos:"Mga larawang nai-post"},
  th:{streetScene:"ภาพถนนใกล้ที่อยู่",original:"ภาพในประกาศ",empty:"ยังไม่มีภาพที่พัก",source:"ประกาศต้นฉบับ",roadview:"ตรวจสอบตำแหน่งในสตรีทวิว",addressMap:"ตรวจสอบที่อยู่บนแผนที่",unavailable:"ไม่สามารถโหลดภาพประกาศได้",previous:"ภาพก่อนหน้า",next:"ภาพถัดไป",photos:"ภาพที่เผยแพร่"}
};
const housingFailedPhotoUrls = new Set();
let housingMediaEventsBound = false;
const HOUSING_ROADVIEW_COPY = {
  ko:{title:"건물 주변 로드뷰",open:"건물 주변 로드뷰 열기",search:"이 위치 로드뷰 검색",captured:"촬영",checked:"연결 확인",distance:"등록 위치에서"},
  vi:{title:"Ảnh đường phố quanh tòa nhà",open:"Mở ảnh đường phố quanh tòa nhà",search:"Tìm ảnh đường phố tại vị trí này",captured:"Ngày chụp",checked:"Đã kiểm tra liên kết",distance:"Cách vị trí đã đăng"},
  en:{title:"Street view near the building",open:"Open street view near the building",search:"Search street view at this location",captured:"Captured",checked:"Link checked",distance:"From the recorded location"},
  zh:{title:"建筑周边街景",open:"打开建筑周边街景",search:"搜索此位置的街景",captured:"拍摄日期",checked:"链接确认",distance:"距已登记位置"},
  id:{title:"Street view sekitar bangunan",open:"Buka street view sekitar bangunan",search:"Cari street view di lokasi ini",captured:"Direkam",checked:"Tautan diperiksa",distance:"Dari lokasi terdaftar"},
  tet:{title:"Street view besik edifísiu",open:"Loke street view besik edifísiu",search:"Buka street view iha fatin ne'e",captured:"Data foto",checked:"Ligasaun verifikada",distance:"Husi fatin rejistadu"},
  ne:{title:"भवन वरपरको स्ट्रिट भ्यु",open:"भवन वरपरको स्ट्रिट भ्यु खोल्नुहोस्",search:"यो स्थानको स्ट्रिट भ्यु खोज्नुहोस्",captured:"खिचिएको मिति",checked:"लिङ्क जाँच",distance:"दर्ता गरिएको स्थानबाट"},
  km:{title:"ទិដ្ឋភាពផ្លូវជុំវិញអគារ",open:"បើកទិដ្ឋភាពផ្លូវជុំវិញអគារ",search:"ស្វែងរកទិដ្ឋភាពផ្លូវនៅទីតាំងនេះ",captured:"កាលបរិច្ឆេទថត",checked:"បានពិនិត្យតំណ",distance:"ពីទីតាំងដែលបានកត់ត្រា"},
  fil:{title:"Street view malapit sa gusali",open:"Buksan ang street view malapit sa gusali",search:"Maghanap ng street view sa lokasyong ito",captured:"Kinuha noong",checked:"Sinuri ang link",distance:"Mula sa nakatalang lokasyon"},
  th:{title:"สตรีทวิวรอบอาคาร",open:"เปิดสตรีทวิวรอบอาคาร",search:"ค้นหาสตรีทวิวที่ตำแหน่งนี้",captured:"ถ่ายเมื่อ",checked:"ตรวจสอบลิงก์",distance:"จากตำแหน่งที่บันทึก"}
};
const HOUSING_COMPLEX_ROADVIEW_COPY = {
  ko:{title:"단지 주변 로드뷰",open:"단지 주변 로드뷰 열기"},vi:{title:"Ảnh đường phố quanh khu nhà",open:"Mở ảnh đường phố quanh khu nhà"},
  en:{title:"Street view near the complex",open:"Open street view near the complex"},zh:{title:"小区周边街景",open:"打开小区周边街景"},
  id:{title:"Street view sekitar kompleks",open:"Buka street view sekitar kompleks"},tet:{title:"Street view besik kompleksu",open:"Loke street view besik kompleksu"},
  ne:{title:"आवास परिसर वरपरको स्ट्रिट भ्यु",open:"आवास परिसर वरपरको स्ट्रिट भ्यु खोल्नुहोस्"},km:{title:"ទិដ្ឋភាពផ្លូវជុំវិញបរិវេណអគារ",open:"បើកទិដ្ឋភាពផ្លូវជុំវិញបរិវេណអគារ"},
  fil:{title:"Street view malapit sa complex",open:"Buksan ang street view malapit sa complex"},th:{title:"สตรีทวิวรอบโครงการ",open:"เปิดสตรีทวิวรอบโครงการ"}
};
const HOUSING_ADDRESS_PHOTO_COPY = {
  ko:{title:"동일 주소 매물 사진",source:"동일 주소 매물 원문"},vi:{title:"Ảnh tin đăng cùng địa chỉ",source:"Tin gốc cùng địa chỉ"},
  en:{title:"Listing photos at this address",source:"Original listing at this address"},zh:{title:"相同地址的房源照片",source:"相同地址的房源原文"},
  id:{title:"Foto iklan di alamat yang sama",source:"Iklan asli di alamat ini"},tet:{title:"Foto anúnsiu iha enderesu hanesan",source:"Anúnsiu orijinál iha enderesu ne'e"},
  ne:{title:"यही ठेगानाको विज्ञापनका तस्बिर",source:"यही ठेगानाको मूल विज्ञापन"},km:{title:"រូបថតប្រកាសនៅអាសយដ្ឋានដូចគ្នា",source:"ប្រកាសដើមនៅអាសយដ្ឋាននេះ"},
  fil:{title:"Mga larawan sa parehong address",source:"Orihinal na anunsyo sa address na ito"},th:{title:"ภาพประกาศที่อยู่เดียวกัน",source:"ประกาศต้นฉบับที่อยู่นี้"}
};
const HOUSING_AUCTION_PHOTO_COPY = {
  ko:{title:"경매 외관 사진",source:"경매 사진 출처"},vi:{title:"Ảnh bên ngoài từ hồ sơ đấu giá",source:"Nguồn ảnh đấu giá"},
  en:{title:"Exterior photo from auction listing",source:"Auction photo source"},zh:{title:"拍卖资料中的外观照",source:"拍卖照片来源"},
  id:{title:"Foto eksterior dari lelang",source:"Sumber foto lelang"},tet:{title:"Foto esternu husi leilaun",source:"Fonte foto leilaun"},
  ne:{title:"लिलामीमा देखाइएको बाहिरी तस्बिर",source:"लिलामी तस्बिरको स्रोत"},km:{title:"រូបថតខាងក្រៅពីការដេញថ្លៃ",source:"ប្រភពរូបថតដេញថ្លៃ"},
  fil:{title:"Larawan ng labas mula sa subasta",source:"Pinagmulan ng larawan sa subasta"},th:{title:"ภาพภายนอกจากประกาศประมูล",source:"แหล่งภาพจากการประมูล"}
};
function housingIllustrationAsset(home = {}) {
  const assets = {
    general:"./assets/housing-building-illustration.webp",
    house:"./assets/housing-building-illustration-house.webp",
    lowrise:"./assets/housing-building-illustration-lowrise.webp",
    apartment:"./assets/housing-building-illustration-apartment.webp"
  };
  const specificSource = /^(?:osm-(?:way|node)-|molit-stock-|apt-|green-|upper-)/.test(home.sourceId || "") ? home.sourceId : "";
  const identity = specificSource || home.id || [home.address,home.block,home.name].filter(Boolean).join("|");
  let hash = 2166136261;
  for (const character of identity) hash = Math.imul(hash ^ character.codePointAt(0),16777619) >>> 0;
  const building = home.building || home.tags?.building || String(home.evidence || "").match(/\bbuilding=([a-z_]+)/)?.[1] || "";
  const category = [home.propertyCategory,home.housingType,home.buildingType,home.type].filter(Boolean).join(" ");
  const levels = Number(home.levels ?? home.floors ?? home.tags?.["building:levels"]);
  let choices;
  if (/^(?:house|detached|bungalow|semidetached_house|farm)$/i.test(building) || /단독주택|single.family|detached/i.test(category)) {
    choices = ["house","house","house","general"];
  } else if (/아파트|apartment/i.test(category) || /^apt-/.test(home.id || "") || (building === "apartments" && levels >= 5)) {
    choices = ["apartment","apartment","apartment","general"];
  } else if (/공동주택|연립|다세대|residential.block/i.test(category) || /^(?:apartments|terrace|residential)$/i.test(building)) {
    choices = ["lowrise","lowrise","apartment","general"];
  } else choices = ["house","lowrise","apartment","general"];
  return assets[choices[hash % choices.length]];
}

function housingScopedPhotoText(dictionary, key) {
  const locale = typeof uiLanguage === "string" ? uiLanguage : "ko";
  return (dictionary[locale] || dictionary.en)[key] || "";
}

function housingRoadviewText(key) {
  const locale = typeof uiLanguage === "string" ? uiLanguage : "ko";
  return (HOUSING_ROADVIEW_COPY[locale] || HOUSING_ROADVIEW_COPY.en)[key] || "";
}

function housingRoadviewDetails(home) {
  if (housingPhotoIsExample(home) || typeof housingRoadviewMatch !== "function") return null;
  const raw = housingRoadviewMatch(home);
  if (!raw || raw.verified === false || !/^[\w-]{1,100}$/.test(String(raw.panoId || ""))) return null;
  const sourceUrl = housingPhotoSafeUrl(raw.sourceUrl);
  if (!sourceUrl || !["map.kakao.com","map.naver.com"].includes(new URL(sourceUrl).hostname)) return null;
  const date = value => {
    if (typeof value !== "string") return "";
    const parts = value.trim().match(/^(\d{4})[-./년\s]+(\d{1,2})(?:[-./월\s]+(\d{1,2}))?/);
    if (!parts || Number(parts[2]) < 1 || Number(parts[2]) > 12 || (parts[3] && (Number(parts[3]) < 1 || Number(parts[3]) > 31))) return "";
    return parts[1] + '-' + parts[2].padStart(2,'0') + (parts[3] ? '-' + parts[3].padStart(2,'0') : '');
  };
  return {
    sourceUrl,panoId:String(raw.panoId),provider:raw.provider === "naver" ? "naver" : "kakao",
    pan:Number.isFinite(raw.pan) ? raw.pan : null,cameraX:Number.isFinite(raw.cameraX) ? raw.cameraX : null,cameraY:Number.isFinite(raw.cameraY) ? raw.cameraY : null,
    distanceM:Number.isFinite(raw.distanceM) && raw.distanceM >= 0 ? Math.round(raw.distanceM) : null,
    captureDate:date(raw.captureDate || raw.capturedAt),matchedAt:date(raw.matchedAt),scope:raw.scope === "complex" ? "complex" : raw.scope === "building" ? "building" : "nearby"
  };
}

function housingPhotoText(key) {
  const locale = typeof uiLanguage === "string" ? uiLanguage : "ko";
  return (HOUSING_PHOTO_COPY[locale] || HOUSING_PHOTO_COPY.en)[key] || "";
}

function housingPhotoValue(value) {
  if (typeof value === "string") return value;
  const locale = typeof uiLanguage === "string" ? uiLanguage : "ko";
  return value?.[locale] || value?.en || value?.ko || "";
}

function housingPhotoSafeUrl(value, {local = false} = {}) {
  if (typeof value !== "string" || value.length > 2000) return "";
  if (local && /^(?:\.\/|\/)assets\/[a-zA-Z0-9_/-]+\.(?:webp|png|jpe?g)$/i.test(value) && !value.includes("..")) return value;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : ""; }
  catch { return ""; }
}

function housingPhotoIsExample(home) {
  return !home || home.origin === "demo" || /^preview-|^demo-/i.test(home.id || "") || /^예시\s*[·:]|시연용|로컬 예시/.test([home.name,home.address].filter(Boolean).join(" "));
}

function housingPostedPhotos(home) {
  if (housingPhotoIsExample(home) || /샘플|sample/i.test(home.imagePolicy || "")) return [];
  const sourceUrl = housingPhotoSafeUrl((typeof home.source === "string" ? home.source : home.source?.url) || home.sourceUrl);
  const photos = housingListingPhotos(home);
  const seen = new Set();
  return photos.flatMap(photo => {
    const url = housingPhotoSafeUrl(photo?.url,{local:true});
    const original = housingPhotoSafeUrl(photo?.sourceUrl || sourceUrl);
    if (!url || !original || seen.has(url) || housingFailedPhotoUrls.has(url) || photo.isSample === true) return [];
    seen.add(url);
    return [{url,fullSizeUrl:housingPhotoSafeUrl(photo.fullSizeUrl,{local:true}) || url,sourceUrl:original,caption:housingPhotoValue(photo.caption) || home.name || "",scope:photo.scope}];
  });
}

function housingMediaLocation(home) {
  if (housingPhotoIsExample(home)) return {roadview:"",addressMap:"",match:null};
  const match = housingRoadviewDetails(home);
  const point = (!match || (typeof housingRoadviewInVercel === "function" && housingRoadviewInVercel()))
    && typeof housingRoadviewPoint === "function" ? housingRoadviewPoint(home) : null;
  return {
    roadview:match?.sourceUrl || housingPhotoSafeUrl(typeof housingRoadviewUrl === "function" ? housingRoadviewUrl(home, point) : ""),
    addressMap:housingPhotoSafeUrl(typeof housingAddressMapUrl === "function" ? housingAddressMapUrl(home) : ""),match,point
  };
}

function housingMediaLocationLink(location) {
  const href = location.roadview || location.addressMap;
  const text = location.match ? location.match.scope === "complex" ? housingScopedPhotoText(HOUSING_COMPLEX_ROADVIEW_COPY,"open") : housingRoadviewText("open") : location.roadview ? housingRoadviewText("search") : housingPhotoText("addressMap");
  const nearby = location.roadview && location.point ? ' data-housing-roadview-nearby="' + escapeHtml(location.point.join(",")) + '"' : "";
  return href ? '<a class="housing-roadview-link' + (location.match ? ' is-verified-roadview' : '') + '" href="' + escapeHtml(href) + '"' + nearby + ' target="_blank" rel="noopener noreferrer">' + escapeHtml(text) + ' ↗</a>' : "";
}

function housingRoadviewMetadata(match) {
  if (!match) return "";
  const metadata = [
    match.captureDate ? housingRoadviewText("captured") + ' ' + match.captureDate : "",
    Number.isFinite(match.distanceM) ? housingRoadviewText("distance") + ' ' + match.distanceM + ' m' : ""
  ].filter(Boolean);
  return metadata.length ? '<span class="housing-roadview-metadata">' + escapeHtml(metadata.join(" · ")) + '</span>' : "";
}

function housingRoadviewInline(match) {
  if (typeof housingRoadviewInVercel === "function" && housingRoadviewInVercel()) return "";
  if (!match || match.provider !== "kakao" || !Number.isFinite(match.pan) || !Number.isFinite(match.cameraX) || !Number.isFinite(match.cameraY)) return "";
  const title = match.scope === "complex" ? housingScopedPhotoText(HOUSING_COMPLEX_ROADVIEW_COPY,"title") : housingRoadviewText("title");
  return '<div class="housing-roadview-inline" data-housing-roadview data-pano-id="' + escapeHtml(match.panoId) + '" data-pan="' + escapeHtml(match.pan) + '" data-camera-x="' + escapeHtml(match.cameraX) + '" data-camera-y="' + escapeHtml(match.cameraY) + '" role="region" aria-label="' + escapeHtml(title) + '" hidden></div>';
}

function housingRecordSourceLink(raw, photoSource = "") {
  if (!raw) return "";
  try {
    const source = new URL(raw);
    if (!["https:", "http:"].includes(source.protocol) || source.username || source.password || source.href === photoSource) return "";
    return '<a class="housing-record-source" href="' + escapeHtml(source.href) + '" target="_blank" rel="noopener noreferrer">' +
      label("출처", "Nguồn") + ' ↗</a>';
  } catch { return ""; }
}

function housingMissingMedia({context = "card",roadview = "",addressMap = "",match = null,point = null,unavailable = false,recordSource = "",illustration = "./assets/housing-building-illustration.webp"} = {}) {
  const location = {roadview:housingPhotoSafeUrl(roadview),addressMap:housingPhotoSafeUrl(addressMap),match,point};
  const state = !match ? '<span class="housing-photo-empty-label">' + escapeHtml(housingPhotoText(unavailable ? "unavailable" : "empty")) + '</span>' : "";
  const artwork = /^\.\/assets\/housing-building-illustration(?:-(?:house|lowrise|apartment))?\.webp$/.test(illustration) ? illustration : "./assets/housing-building-illustration.webp";
  return '<figure class="housing-card-photo housing-media-empty housing-media-illustrated' + (match ? ' housing-media-roadview' : '') + ' housing-media-' + escapeHtml(context) + '">' +
    '<div class="housing-illustrated-visual"><img class="housing-building-illustration" data-housing-illustration src="' + escapeHtml(artwork) + '" width="320" height="240" loading="lazy" decoding="async" alt="">' + housingRoadviewInline(match) + '</div><figcaption>' +
    state + housingMediaLocationLink(location) + housingRoadviewMetadata(match) + housingRecordSourceLink(recordSource) + '</figcaption></figure>';
}

function updateHousingGallery(track) {
  const frames = [...track.querySelectorAll(".housing-gallery-frame")].filter(frame => !frame.hidden);
  if (!frames.length) return;
  const index = Math.min(frames.length - 1, Math.max(0, Math.round(track.scrollLeft / (track.clientWidth || 1))));
  for (const frame of frames.slice(Math.max(0,index - 1),index + 2)) {
    const image = frame.querySelector("img[data-housing-src]");
    if (image) { const source = image.dataset.housingSrc; delete image.dataset.housingSrc; image.src = source; }
  }
  const figure = track.closest(".housing-card-photo");
  const count = figure?.querySelector(".housing-photo-count");
  if (count) count.textContent = (index + 1) + ' / ' + frames.length;
  const previous = figure?.querySelector('[data-housing-gallery-move="-1"]');
  const next = figure?.querySelector('[data-housing-gallery-move="1"]');
  if (previous) previous.disabled = index === 0;
  if (next) next.disabled = index === frames.length - 1;
}

function bindHousingMediaEvents() {
  if (housingMediaEventsBound || typeof document === "undefined") return;
  housingMediaEventsBound = true;
  if (typeof bindHousingNearbyRoadviews === "function") bindHousingNearbyRoadviews();
  document.addEventListener("click",event => {
    const button = event.target.closest?.("[data-housing-gallery-move]");
    if (!button) return;
    const track = button.closest(".housing-card-photo")?.querySelector(".housing-gallery-track");
    if (track) {
      track.scrollBy({left:Number(button.dataset.housingGalleryMove) * track.clientWidth,behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
    }
  });
  document.addEventListener("scroll",event => { if (event.target.matches?.(".housing-gallery-track")) updateHousingGallery(event.target); },true);
  document.addEventListener("load",event => { if (event.target instanceof HTMLImageElement && event.target.closest(".housing-gallery-track")) updateHousingGallery(event.target.closest(".housing-gallery-track")); },true);
}

function housingMedia(home, {context = "card", recordSource = "", linkedSource = ""} = {}) {
  bindHousingMediaEvents();
  const photos = housingPostedPhotos(home);
  const location = housingMediaLocation(home);
  const illustration = housingIllustrationAsset(home);
  if (!photos.length) {
    if (home.id === "upper-motel-102379-floor4" && location.match?.panoId === "1177544315") {
      const description = housingRoadviewText("title") + " · KakaoMap";
      const empty = escapeHtml(JSON.stringify({context,...location,recordSource,illustration,unavailable:true}));
      return '<figure class="housing-card-photo housing-media-' + escapeHtml(context) + '" data-housing-empty="' + empty + '">' +
        '<div class="housing-photo-visual"><img src="./assets/seocheon-ro-6-roadview.webp" width="180" height="135" loading="lazy" decoding="async" alt="' + escapeHtml(description) + '"></div>' +
        '<figcaption><strong>' + escapeHtml(description) + '</strong>' + housingRoadviewMetadata(location.match) + housingMediaLocationLink(location) + housingRecordSourceLink(recordSource) + '</figcaption></figure>';
    }
    return housingMissingMedia({context,...location,recordSource,illustration});
  }
  const esc = escapeHtml;
  const empty = JSON.stringify({context,...location,recordSource,illustration,unavailable:true});
  const source = photos[0].sourceUrl;
  const photoCopy = photos[0].scope === "building-exterior" ? HOUSING_AUCTION_PHOTO_COPY :
    photos[0].scope === "address-listing" ? HOUSING_ADDRESS_PHOTO_COPY : null;
  const caption = (photos.length > 1 ? '<span class="housing-photo-count">1 / ' + photos.length + '</span>' : "") +
    (source === linkedSource ? "" : '<a class="housing-photo-source" href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">' +
      esc(photoCopy ? housingScopedPhotoText(photoCopy,"source") : housingPhotoText("source")) + ' ↗</a>') +
    housingRecordSourceLink(recordSource, source) + housingMediaLocationLink(location) + housingRoadviewMetadata(location.match);
  return '<figure class="housing-card-photo housing-media-original housing-media-' + esc(context) + '" data-housing-empty="' + esc(empty) + '"><div class="housing-photo-visual"><span class="housing-photo-kind">' + esc(photoCopy ? housingScopedPhotoText(photoCopy,"title") : housingPhotoText("original")) + '</span><div class="housing-gallery-track" aria-label="' + esc(housingPhotoText("photos")) + '" tabindex="0">' +
    photos.map((photo,index) => '<a class="housing-gallery-frame" href="' + esc(photo.fullSizeUrl) + '" target="_blank" rel="noopener noreferrer"><img ' + (index === 0 ? 'src' : 'data-housing-src') + '="' + esc(photo.url) + '" width="640" height="480" loading="lazy" decoding="async" alt="' + esc(photo.caption + ' · ' + (index + 1) + '/' + photos.length) + '"></a>').join("") + '</div>' +
    (photos.length > 1 ? '<div class="housing-gallery-controls"><button type="button" data-housing-gallery-move="-1" aria-label="' + esc(housingPhotoText("previous")) + '" disabled>‹</button><button type="button" data-housing-gallery-move="1" aria-label="' + esc(housingPhotoText("next")) + '">›</button></div>' : "") + '</div>' +
    (caption ? '<figcaption>' + caption + '</figcaption>' : "") + '</figure>';
}

function hideFailedPropertyPhoto(image) {
  const figure = image.closest(".housing-card-photo");
  if (!figure || image.closest("[data-housing-roadview]") || image.dataset.housingFailed === "true") return;
  if (image.hasAttribute("data-housing-illustration")) {
    const shared = "./assets/housing-building-illustration.webp";
    if (image.getAttribute("src") !== shared && image.dataset.housingIllustrationFallback !== "true") {
      image.dataset.housingIllustrationFallback = "true";
      image.src = shared;
      return;
    }
    image.dataset.housingFailed = "true";
    image.hidden = true;
    return;
  }
  image.dataset.housingFailed = "true";
  housingFailedPhotoUrls.add(image.getAttribute("src"));
  const frame = image.closest(".housing-gallery-frame");
  if (frame) frame.hidden = true;
  const remaining = [...figure.querySelectorAll(".housing-gallery-frame")].filter(item => !item.hidden);
  if (remaining.length) {
    const track = figure.querySelector(".housing-gallery-track");
    if (track) updateHousingGallery(track);
    if (remaining.length === 1) figure.querySelector(".housing-gallery-controls")?.remove();
    return;
  }
  let empty = {};
  try { empty = JSON.parse(figure.dataset.housingEmpty || "{}"); } catch { /* Keep an honest empty photo state. */ }
  figure.outerHTML = housingMissingMedia({...empty,unavailable:true});
}

function housingKindField(params) {
  const options = {
    "": label("전체", "Tất cả"),
    ready: label("입주 조건 확인", "Đã kiểm tra"),
    listings: label("매매·임대 매물", "Tin bán và cho thuê"),
    upper: label("상층 공간", "Tầng trên"),
    stock: label("주택 현황", "Hiện trạng nhà ở"),
  };
  return field(label("자료 유형", "Loại dữ liệu"), "kind", select("kind", options, params.get("kind") || ""));
}

function catalogueSources() {
  const byId = new Map([...housingResearch.sources,...workplaceDirectory.sources].map((item) => [item.id,item]));
  return [...byId.values()];
}

function renderCatalogManagement(params) {
  const kind = params.get("dataset") === "workplaces" ? "workplaces" : "housing";
  const query = (params.get("q") || "").toLowerCase();
  const all = kind === "housing" ? housingResearch.records : workplaceDirectory.workplaces;
  const rows = all.filter((item) => !query || [item.name,item.address,item.region,item.district,item.products].join(" ").toLowerCase().includes(query));
  const visible = rows.slice(0,100);
  return '<div class="catalog-management wrap page"><div class="page-heading"><div><h1>자료·출처 관리</h1><p>주택 ' +
    housingResearch.records.length.toLocaleString("ko-KR") + "건 · 사업장 " + workplaceDirectory.workplaces.length.toLocaleString("ko-KR") +
    '곳</p></div><button class="button button-soft" type="button" data-action="export-research-workbook">조사 자료 엑셀</button></div>' +
    '<nav class="tab-nav" aria-label="조사 자료 종류"><a href="#/staff/catalog?dataset=housing"' + (kind === "housing" ? ' aria-current="page"' : "") +
    '>주거 자료</a><a href="#/staff/catalog?dataset=workplaces"' + (kind === "workplaces" ? ' aria-current="page"' : "") + '>사업장 명부</a></nav>' +
    '<form id="catalog-search-form" class="catalog-search-form"><input type="hidden" name="dataset" value="' + kind +
    '"><label class="sr-only" for="catalog-q">이름·주소 검색</label><input id="catalog-q" name="q" type="search" value="' + escapeHtml(params.get("q") || "") +
    '" placeholder="이름·주소·업종 검색"><button class="button button-soft" type="submit">검색</button></form>' +
    '<p class="subtle">검색 ' + rows.length + '건' + (visible.length < rows.length ? ' · 처음 ' + visible.length + '건 표시' : '') + '</p>' +
    '<div class="catalog-table-scroll"><table class="catalog-table"><thead><tr><th>이름</th><th>소재지</th><th>자료 구분</th><th>확인 기준</th><th>출처</th></tr></thead><tbody>' +
    visible.map((row) => '<tr><td>' + escapeHtml(row.name) + '</td><td>' + escapeHtml(row.address) + '</td><td>' +
      escapeHtml(kind === "housing" ? housingRecordLabel(row) : row.industryName || row.products || row.industry) +
      '</td><td>' + escapeHtml(row.sourceDate || row.date || "") + '</td><td><a href="' + escapeHtml(row.sourceUrl) +
      '" target="_blank" rel="noopener">원문 ↗</a></td></tr>').join("") +
    '</tbody></table></div><details class="catalog-source-list"><summary>수집 출처와 조사 범위</summary>' +
    catalogueSources().map((source) => '<article><a href="' + escapeHtml(source.url) + '" target="_blank" rel="noopener">' + escapeHtml(source.title) +
      '</a><p>' + escapeHtml(source.date || "") + ' · ' + escapeHtml(source.coverage || "") + '</p></article>').join("") + "</details></div>";
}

async function downloadResearchWorkbook(button) {
  await withCaseExportButton(button, "엑셀 만드는 중…", async () => {
    const library = await loadCaseXlsx();
    const book = library.utils.book_new();
    const housingRows = [["자료 ID","이름","주소","읍·면","자료 유형","상태","층수","기준일","출처","위도","경도"]];
    for (const row of housingResearch.records) housingRows.push([
      row.id,row.name,row.address,row.region,row.type,row.availability,row.floor ?? row.floors ?? row.levels ?? "",
      row.sourceDate || "",row.sourceUrl,row.lat ?? "",row.lon ?? "",
    ]);
    const workplaceRows = [["자료 ID","사업장","주소","읍·면","업종","생산품","종사자","자료 기준일","출처"]];
    for (const row of workplaceDirectory.workplaces) workplaceRows.push([row.id,row.name,row.address,row.district,
      row.industryName || row.industry,row.products || "",row.employees ?? "",row.date || "",row.sourceUrl]);
    const sources = [["출처","기준일","조사 범위","URL"],...catalogueSources().map((row) => [row.title,row.date || "",row.coverage || "",row.url])];
    for (const [name,rows] of [["주택현황",housingRows],["사업장명부",workplaceRows],["출처",sources]]) {
      const sheet = library.utils.aoa_to_sheet(rows.map((row) => row.map((cell) => typeof cell === "string" ? caseExportLiteral(cell) : cell)));
      sheet["!autofilter"] = {ref:sheet["!ref"]};
      sheet["!cols"] = rows[0].map((_,index) => ({wch:index === 2 || index === 8 ? 46 : 22}));
      library.utils.book_append_sheet(book,sheet,name);
    }
    caseExportDownload(library.write(book,{bookType:"xlsx",type:"array"}),"도토리_주거사업장_조사자료.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });
}
