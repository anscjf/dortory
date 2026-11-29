// Exact original GreenDaero listing galleries; verified public GET image/jpeg on 2026-11-22.
// Sources: /svc/rfph/cpif/getVacantDetail.do and /svc/common/board/file/list.do on www.greendaero.go.kr.
// Photographs remain with their publishers. No regional, sample or generated replacement images.
const DORTORY_GREEN_LISTING_PHOTOS = {
  "green-483": [
    "d52b8981955b4051ba8143b79503db4d",
    "7caa2b22f224490bb1e4bc12e33e312f",
    "6c4f571ccef0421faa3252115f21535d",
    "deafdbb46dc74a1dbfa363d0073b49ac",
    "6944e9ad091e4a908fff9a500a990b85"
  ],
  "green-584": [
    "b26becb35d434e39bacca14e0ba6aba8",
    "353daa9a8acf4e63802d44172f1f0dd0",
    "fa701a62a25b4ed095da801c2986a176",
    "f2adaa8e1c324133abfbac8667299029",
    "283138a67d1e460387c2c43d5dae68e9",
    "28d62331e4724d7cbfb89c9690aa306e",
    "eda10084f6c74147b90cf66ed99c2f87"
  ],
  "green-571": [
    "b274b8388a914a1d9b7c6c832118a3ca",
    "9dfb59c2733b4ee88ea3df5e82512181",
    "a2a3c04a8eaf45019a1c8fdd179c02ce",
    "80272a66e5b7478ab7b404e482dbaeaf",
    "885e42816cc44c40beb7349c73938aa5"
  ],
  "green-386": [
    "7fb3e0e979ce4780b13fefd68617023c"
  ],
  "green-551": [
    "0993d0a246e145f1973b75cbc3fd8647",
    "1e9ef367cddf4487904cba4c2b45f4ab",
    "8dada905ff404d3687c9151ae44b7168",
    "f46ad5933a424c019b1aefb342b66bdb",
    "995bb813e1d54300a6d59087aa183c53"
  ],
  "green-525": [
    "ddb3e206759f4741906932560166fcb2",
    "6e1a3dc9b36e4b578263cdddbc21d724",
    "7f6af75c77614a12a8aae37bc3bcc3b9",
    "e8fdf1d31e40456c88412f584ec67b1f",
    "69a4ff82868e43d59c6078d05f7c8e8d",
    "ea0b9857953949e9aaa0c9c36d9a7a0e",
    "979015b8640d4b4d88f84edd09708204"
  ]
};

// Public auction appraisal photos of these buildings. Maps, interiors and unit doors are excluded.
const DORTORY_AUCTION_EXTERIOR_PHOTOS = [
  {
    recordIds: ["molit-stock-3519f1c98ea55e01", "apt-20"], roadAddress: "장서로 63", region: "장항읍",
    sourceUrl: "https://madangs.com/caview?m_code=2620260015092001",
    imageUrls: ["https://cdn.madangs.com/img/2620260015092001.jpg", "https://cdn.madangs.com/img/2620260015092004.jpg"],
  },
  {
    recordIds: ["molit-stock-b4511e7b186cce8e"], roadAddress: "장항로156번길 9", region: "장항읍",
    sourceUrl: "https://madangs.com/caview?m_code=2620250015996001",
    imageUrls: ["https://cdn.madangs.com/img/2620250015996002.jpg"],
  },
  {
    recordIds: ["molit-stock-94bcfce7c4de634a"], roadAddress: "장마로 80", region: "장항읍", block: "발트하임",
    sourceUrl: "https://madangs.com/caview?m_code=2620250001137001",
    imageUrls: ["https://cdn.madangs.com/img/2620250001137003.jpg", "https://cdn.madangs.com/img/2620250001137002.jpg"],
  },
  {
    recordIds: ["molit-stock-5708a3a2bb2dceef"], roadAddress: "사곡로43번길 56", region: "서천읍", block: "101",
    sourceUrl: "https://bidio.net/cases/365804",
    imageUrls: ["https://bidio.net/photos/B000281/202609/20220130018511_1/45.jpg"],
  },
  {
    recordIds: ["molit-stock-77bd357600fcafb1"], roadAddress: "사곡로43번길 56", region: "서천읍", block: "102",
    sourceUrl: "https://bidio.net/cases/365804",
    imageUrls: ["https://bidio.net/photos/B000281/202609/20220130018511_1/32.jpg"],
  },
  {
    recordIds: ["molit-stock-e9eb3909e32dbf1a"], roadAddress: "사곡로43번길 56", region: "서천읍", block: "103",
    sourceUrl: "https://bidio.net/cases/365804",
    imageUrls: ["https://bidio.net/photos/B000281/202609/20220130018511_1/44.jpg"],
  },
  {
    recordIds: ["molit-stock-97851f32c45e78b7"], roadAddress: "사곡로43번길 58", region: "서천읍", block: "1",
    sourceUrl: "https://m.auctioning.co.kr/view/1268615",
    imageUrls: [
      "https://dcart.co.kr/admin/data/2023/000281/1005/20230130015717/pic_courtauction_1.jpg",
      "https://dcart.co.kr/admin/data/2023/000281/1005/20230130015717/pic_courtauction_4.jpg",
    ],
  },
];

function housingListingPhotos(home = {}) {
  if (!home || /^(?:preview|demo)-/.test(String(home.id || ""))) return [];
  const ids = [home.id, home.sourceId].filter((id) => typeof id === "string");
  const greenId = ids.find((id) => Object.hasOwn(DORTORY_GREEN_LISTING_PHOTOS, id));
  if (greenId) {
    const sourceUrl = "https://www.greendaero.go.kr/svc/rfph/cpif/front/vacantdetail.do?vacantSn=" + greenId.slice(6);
    return DORTORY_GREEN_LISTING_PHOTOS[greenId].map((id, index) => ({
      url: "https://www.greendaero.go.kr/svc/common/board/img/att-" + id + ".do",
      sourceUrl, caption: "게시자가 등록한 매물 사진 " + (index + 1),
    }));
  }

  const addressPhotos = housingAddressListingPhotos(home);
  if (addressPhotos.length) return addressPhotos;

  const auction = DORTORY_AUCTION_EXTERIOR_PHOTOS.find(record =>
    record.recordIds.some(id => ids.includes(id)) && home.region === record.region &&
    (!record.block || record.block === String(home.block ?? "").replace(/동$/, "")) &&
    typeof home.address === "string" && home.address.endsWith(" " + record.roadAddress)
  );
  if (auction) {
    return auction.imageUrls.map((url, index) => ({
      url, sourceUrl: auction.sourceUrl, caption: home.name + " 경매 외관 사진 " + (index + 1), scope: "building-exterior",
    }));
  }

  // The article ID must match both the original post and its own image path.
  const daangnId = ids.find((id) => /^upper-daangn-\d+$/.test(id));
  const values = [home.sourceUrl, typeof home.source === "string" ? home.source : home.source?.url];
  let source;
  for (const value of values) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && url.hostname === "realty.daangn.com" && !url.username && !url.password
        && /^\/articles\/\d+\/?$/.test(url.pathname)) { source = url; break; }
    } catch { /* Only recognized original property posts are used. */ }
  }
  const article = source?.pathname.match(/^\/articles\/(\d+)/)?.[1];
  if (!article || (daangnId && daangnId !== "upper-daangn-" + article)) return [];
  const sourceUrl = "https://realty.daangn.com/articles/" + article;
  const published = typeof DORTORY_DAANGN_PHOTOS !== "undefined" ? DORTORY_DAANGN_PHOTOS["upper-daangn-" + article] || [] : [];
  const candidates = [...published.map((url) => ({ url })), ...(Array.isArray(home.images) ? home.images : [])];
  const seen = new Set();
  return candidates.flatMap((photo) => {
    if (!photo || photo.isSample === true || (photo.sourceUrl && photo.sourceUrl !== sourceUrl)) return [];
    try {
      const url = new URL(photo.url);
      if (url.protocol !== "https:" || url.hostname !== "img.kr.gcp-karroter.net" || url.username || url.password
        || !new RegExp("^/realty/article/" + article + "/[A-Za-z0-9_-]+\\.(?:png|jpe?g|webp)$", "i").test(url.pathname)
        || seen.has(url.pathname)) return [];
      seen.add(url.pathname);
      return [{ url: url.href, sourceUrl, caption: typeof photo.caption === "string" ? photo.caption : "게시자가 등록한 상가 사진 " + seen.size }];
    } catch { return []; }
  });
}
