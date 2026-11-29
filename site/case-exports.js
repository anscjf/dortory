// Downloads use the case snapshots and resource registry shown in the workspace.
const CASE_GUIDE_TEXT = {
  ko: {
    title: "주거·통근 상담 안내서", details: "상담 정보", housing: "주택·왕복 통근", documents: "준비할 서류",
    next: "다음 할 일", aftercare: "입주 후 요청", number: "상담번호", person: "이용자", stage: "진행 상태",
    work: "근무지", period: "입주·퇴거 예정", people: "거주 인원", budget: "월 주거·통근 예산",
    shift: "근무시간", home: "주택", address: "주소", deposit: "보증금", rent: "월세", bills: "관리비·공과금",
    commute: "통근편", commuteCost: "월 통근비", total: "월 총부담", outbound: "출근 출발·도착",
    inbound: "귀가 출발", visit: "방문 일정", generated: "작성일", pending: "담당자 확인 대기",
    proposal: "제안 후보", selected: "선택한 조합", noProposal: "담당자가 희망 조건에 맞는 주택과 통근편을 확인하고 있습니다.",
    noDocuments: "추가로 요청된 보완 서류가 없습니다.", note: "상담 기록 기준 안내입니다. 계약과 운행 조건은 담당자에게 확인해 주세요.",
    original: "상담 원문", requested: "보완 요청", sample: "시연용 상담", count: "명",
  },
  vi: {
    title: "Hướng dẫn nhà ở và đi làm", details: "Thông tin tư vấn", housing: "Nhà ở và đi lại hai chiều", documents: "Giấy tờ cần chuẩn bị",
    next: "Việc tiếp theo", aftercare: "Hỗ trợ sau khi vào ở", number: "Mã hồ sơ", person: "Người sử dụng", stage: "Tiến độ",
    work: "Nơi làm việc", period: "Ngày vào ở và chuyển đi", people: "Số người ở", budget: "Ngân sách nhà ở và đi lại mỗi tháng",
    shift: "Giờ làm việc", home: "Nhà ở", address: "Địa chỉ", deposit: "Tiền đặt cọc", rent: "Tiền thuê", bills: "Phí quản lý và điện nước",
    commute: "Phương án đi lại", commuteCost: "Phí đi lại hằng tháng", total: "Tổng chi phí mỗi tháng", outbound: "Giờ đi và đến nơi làm việc",
    inbound: "Giờ khởi hành về", visit: "Lịch hẹn", generated: "Ngày lập", pending: "Chờ nhân viên xác nhận",
    proposal: "Phương án đề xuất", selected: "Phương án đã chọn", noProposal: "Nhân viên đang kiểm tra nhà ở và cách đi làm phù hợp với nhu cầu của bạn.",
    noDocuments: "Hiện không có yêu cầu bổ sung giấy tờ.", note: "Hướng dẫn dựa trên hồ sơ tư vấn. Hãy xác nhận điều kiện hợp đồng và phương tiện với nhân viên.",
    original: "Nội dung tư vấn gốc", requested: "Yêu cầu bổ sung", sample: "Hồ sơ minh họa", count: "người",
  },
  en: {
    title: "Housing and commute guide", details: "Your consultation", housing: "Housing and round-trip commute", documents: "Documents to prepare",
    next: "Next step", aftercare: "After-move requests", number: "Case number", person: "Applicant", stage: "Progress",
    work: "Workplace", period: "Planned move-in and move-out", people: "Occupants", budget: "Monthly housing and commute budget",
    shift: "Work hours", home: "Home", address: "Address", deposit: "Deposit", rent: "Monthly rent", bills: "Utilities and management",
    commute: "Commute option", commuteCost: "Monthly commute cost", total: "Total monthly cost", outbound: "Departure and work arrival",
    inbound: "Return departure", visit: "Visit appointment", generated: "Created", pending: "Awaiting staff confirmation",
    proposal: "Proposed option", selected: "Selected option", noProposal: "Your coordinator is checking housing and commute options for your needs.",
    noDocuments: "No additional documents have been requested.", note: "This guide reflects your consultation record. Confirm contract and transport arrangements with your coordinator.",
    original: "Original consultation notes", requested: "Additional information requested", sample: "Demonstration case", count: "people",
  },
  id: {
    title: "Panduan tempat tinggal dan perjalanan kerja", details: "Informasi konsultasi", housing: "Tempat tinggal dan perjalanan pulang-pergi", documents: "Dokumen yang disiapkan",
    next: "Langkah berikutnya", aftercare: "Bantuan setelah masuk", number: "Nomor konsultasi", person: "Pemohon", stage: "Status",
    work: "Tempat kerja", period: "Rencana masuk dan keluar", people: "Jumlah penghuni", budget: "Anggaran bulanan tempat tinggal dan perjalanan",
    shift: "Jam kerja", home: "Tempat tinggal", address: "Alamat", deposit: "Uang jaminan", rent: "Sewa bulanan", bills: "Biaya pengelolaan dan utilitas",
    commute: "Pilihan perjalanan kerja", commuteCost: "Biaya perjalanan bulanan", total: "Total biaya bulanan", outbound: "Waktu berangkat dan tiba di tempat kerja",
    inbound: "Waktu berangkat pulang", visit: "Jadwal kunjungan", generated: "Tanggal dibuat", pending: "Menunggu konfirmasi petugas",
    proposal: "Pilihan yang diusulkan", selected: "Pilihan yang dipilih", noProposal: "Petugas sedang memeriksa tempat tinggal dan perjalanan sesuai kebutuhan Anda.",
    noDocuments: "Tidak ada permintaan dokumen tambahan.", note: "Panduan ini berdasarkan catatan konsultasi. Konfirmasikan kontrak dan perjalanan dengan petugas.",
    original: "Catatan konsultasi asli", requested: "Permintaan tambahan", sample: "Konsultasi contoh", count: "orang",
  },
  tet: {
    title: "Gia uma no viajen ba servisu", details: "Informasaun konsulta", housing: "Uma no viajen bá-mai", documents: "Dokumentu atu prepara",
    next: "Etapa tuirmai", aftercare: "Ajuda depois tama uma", number: "Númeru konsulta", person: "Uzuáriu", stage: "Progresu",
    work: "Fatin servisu", period: "Data tama no sai uma", people: "Númeru ema", budget: "Orsamentu fulan ida ba uma no viajen",
    shift: "Oras servisu", home: "Uma", address: "Enderesu", deposit: "Depózitu", rent: "Aluger fulan ida", bills: "Taxa jestaun no bee-listrik",
    commute: "Opsaun viajen servisu", commuteCost: "Kustu viajen fulan ida", total: "Kustu totál fulan ida", outbound: "Oras sai no to'o servisu",
    inbound: "Oras fila ba uma", visit: "Oráriu vizita", generated: "Data kria", pending: "Hein konfirmasaun funsionáriu",
    proposal: "Opsaun proposta", selected: "Opsaun hili ona", noProposal: "Funsionáriu sei verifica uma no viajen ne'ebé tuir ita-nia nesesidade.",
    noDocuments: "La iha pedidu dokumentu adisionál.", note: "Gia ne'e bazeia ba rejistu konsulta. Konfirma kontratu no transporte ho funsionáriu.",
    original: "Nota konsulta orijinál", requested: "Informasaun adisionál", sample: "Konsulta ezemplu", count: "ema",
  },
  ne: {
    title: "आवास र काममा आवतजावतको मार्गदर्शन", details: "परामर्श विवरण", housing: "आवास र दोहोरो आवतजावत", documents: "तयार गर्नुपर्ने कागजात",
    next: "अर्को काम", aftercare: "बसाइँपछिको सहायता", number: "परामर्श नम्बर", person: "आवेदक", stage: "प्रगति",
    work: "कार्यस्थल", period: "सर्ने र छोड्ने योजना मिति", people: "बस्ने व्यक्तिको संख्या", budget: "मासिक आवास र यातायात बजेट",
    shift: "कामको समय", home: "आवास", address: "ठेगाना", deposit: "धरौटी", rent: "मासिक भाडा", bills: "व्यवस्थापन र उपयोगिता शुल्क",
    commute: "यातायात विकल्प", commuteCost: "मासिक यातायात खर्च", total: "कुल मासिक खर्च", outbound: "निस्कने र काममा पुग्ने समय",
    inbound: "फर्कने प्रस्थान समय", visit: "भेटको समय", generated: "तयार मिति", pending: "कर्मचारीको पुष्टिको प्रतीक्षामा",
    proposal: "प्रस्तावित विकल्प", selected: "छानिएको विकल्प", noProposal: "कर्मचारीले तपाईंको आवश्यकताअनुसार आवास र यातायात जाँच गर्दै हुनुहुन्छ।",
    noDocuments: "थप कागजात मागिएको छैन।", note: "यो मार्गदर्शन परामर्श अभिलेखमा आधारित छ। सम्झौता र यातायात कर्मचारीसँग पुष्टि गर्नुहोस्।",
    original: "मूल परामर्श टिप्पणी", requested: "थप जानकारी अनुरोध", sample: "नमुना परामर्श", count: "जना",
  },
  km: {
    title: "ការណែនាំអំពីផ្ទះ និងការធ្វើដំណើរទៅធ្វើការ", details: "ព័ត៌មានពិគ្រោះ", housing: "ផ្ទះ និងការធ្វើដំណើរទៅមក", documents: "ឯកសារត្រូវត្រៀម",
    next: "ជំហានបន្ទាប់", aftercare: "ជំនួយក្រោយចូលស្នាក់នៅ", number: "លេខករណី", person: "អ្នកប្រើប្រាស់", stage: "ស្ថានភាព",
    work: "កន្លែងធ្វើការ", period: "ថ្ងៃគ្រោងចូល និងចេញ", people: "ចំនួនអ្នកស្នាក់នៅ", budget: "ថវិកាផ្ទះ និងធ្វើដំណើរប្រចាំខែ",
    shift: "ម៉ោងធ្វើការ", home: "ផ្ទះ", address: "អាសយដ្ឋាន", deposit: "ប្រាក់កក់", rent: "ថ្លៃជួលប្រចាំខែ", bills: "ថ្លៃគ្រប់គ្រង និងទឹកភ្លើង",
    commute: "ជម្រើសធ្វើដំណើរ", commuteCost: "ថ្លៃធ្វើដំណើរប្រចាំខែ", total: "ថ្លៃសរុបប្រចាំខែ", outbound: "ម៉ោងចេញ និងទៅដល់ការងារ",

    inbound: "ម៉ោងចេញត្រឡប់ផ្ទះ", visit: "ពេលណាត់ជួប", generated: "ថ្ងៃរៀបចំ", pending: "រង់ចាំបុគ្គលិកបញ្ជាក់",
    proposal: "ជម្រើសដែលបានស្នើ", selected: "ជម្រើសដែលបានជ្រើស", noProposal: "បុគ្គលិកកំពុងពិនិត្យផ្ទះ និងការធ្វើដំណើរដែលសមនឹងតម្រូវការរបស់អ្នក។",
    noDocuments: "មិនមានការស្នើឯកសារបន្ថែមទេ។", note: "ការណែនាំនេះផ្អែកលើកំណត់ត្រាពិគ្រោះ។ សូមបញ្ជាក់កិច្ចសន្យា និងការធ្វើដំណើរជាមួយបុគ្គលិក។",
    original: "កំណត់ត្រាពិគ្រោះដើម", requested: "សំណើបន្ថែម", sample: "ករណីសាកល្បង", count: "នាក់",
  },
  fil: {
    title: "Gabay sa tirahan at pagbiyahe sa trabaho", details: "Detalye ng konsultasyon", housing: "Tirahan at balikan sa trabaho", documents: "Mga dokumentong ihahanda",
    next: "Susunod na hakbang", aftercare: "Tulong pagkatapos lumipat", number: "Numero ng kaso", person: "Aplikante", stage: "Kalagayan",
    work: "Lugar ng trabaho", period: "Planong paglipat at pag-alis", people: "Bilang ng titira", budget: "Buwanang badyet sa tirahan at biyahe",
    shift: "Oras ng trabaho", home: "Tirahan", address: "Tirahan o address", deposit: "Deposito", rent: "Buwanang upa", bills: "Bayad sa pamamahala at utilities",
    commute: "Paraan ng pagbiyahe", commuteCost: "Buwanang gastos sa biyahe", total: "Kabuuang buwanang gastos", outbound: "Oras ng alis at dating sa trabaho",
    inbound: "Oras ng alis pauwi", visit: "Iskedyul ng pagbisita", generated: "Petsa ng paggawa", pending: "Hinihintay ang kumpirmasyon ng kawani",
    proposal: "Iminungkahing opsyon", selected: "Napiling opsyon", noProposal: "Sinusuri ng kawani ang tirahan at biyahe na angkop sa iyong pangangailangan.",
    noDocuments: "Walang hinihinging karagdagang dokumento.", note: "Batay ang gabay sa rekord ng konsultasyon. Kumpirmahin sa kawani ang kontrata at biyahe.",
    original: "Orihinal na tala ng konsultasyon", requested: "Karagdagang hinihingi", sample: "Halimbawang kaso", count: "tao",
  },
  th: {
    title: "คู่มือที่พักและการเดินทางไปทำงาน", details: "ข้อมูลการปรึกษา", housing: "ที่พักและการเดินทางไปกลับ", documents: "เอกสารที่ต้องเตรียม",
    next: "ขั้นตอนถัดไป", aftercare: "ความช่วยเหลือหลังเข้าพัก", number: "เลขที่การปรึกษา", person: "ผู้ใช้บริการ", stage: "สถานะ",
    work: "สถานที่ทำงาน", period: "วันที่คาดว่าจะเข้าและออก", people: "จำนวนผู้พัก", budget: "งบที่พักและการเดินทางรายเดือน",
    shift: "เวลาทำงาน", home: "ที่พัก", address: "ที่อยู่", deposit: "เงินมัดจำ", rent: "ค่าเช่ารายเดือน", bills: "ค่าบริหารและค่าน้ำไฟ",
    commute: "วิธีเดินทางไปทำงาน", commuteCost: "ค่าเดินทางรายเดือน", total: "ค่าใช้จ่ายรวมรายเดือน", outbound: "เวลาออกและถึงที่ทำงาน",
    inbound: "เวลาออกเดินทางกลับ", visit: "นัดหมายเข้าชม", generated: "วันที่จัดทำ", pending: "รอเจ้าหน้าที่ตรวจยืนยัน",
    proposal: "ตัวเลือกที่เสนอ", selected: "ตัวเลือกที่เลือกแล้ว", noProposal: "เจ้าหน้าที่กำลังตรวจสอบที่พักและการเดินทางที่เหมาะกับความต้องการของคุณ",
    noDocuments: "ไม่มีเอกสารเพิ่มเติมที่ร้องขอ", note: "คู่มือนี้อ้างอิงบันทึกการปรึกษา โปรดยืนยันสัญญาและการเดินทางกับเจ้าหน้าที่",
    original: "บันทึกการปรึกษาต้นฉบับ", requested: "ข้อมูลที่ขอเพิ่มเติม", sample: "กรณีตัวอย่าง", count: "คน",
  },
  zh: {
    title: "住房与通勤咨询指南", details: "咨询信息", housing: "住房与往返通勤", documents: "待准备材料",
    next: "下一步", aftercare: "入住后协助", number: "咨询编号", person: "申请人", stage: "办理进度",
    work: "工作地点", period: "预计入住与搬离日期", people: "居住人数", budget: "每月住房与通勤预算",
    shift: "工作时间", home: "住房", address: "地址", deposit: "押金", rent: "月租", bills: "管理及水电费",
    commute: "通勤方案", commuteCost: "每月通勤费", total: "每月总费用", outbound: "上班出发与到达时间",
    inbound: "返程出发时间", visit: "看房预约", generated: "生成日期", pending: "等待工作人员确认",
    proposal: "推荐方案", selected: "已选方案", noProposal: "工作人员正在核实符合您需求的住房和通勤方案。",
    noDocuments: "目前没有需要补充的材料。", note: "本指南依据咨询记录生成。请向工作人员确认合同与交通安排。",
    original: "咨询原文", requested: "补充材料要求", sample: "演示咨询", count: "人",
  },
};

let caseXlsxTools;
const caseGuideFontBytes = new Map();

function caseExportLocale(locale) {
  return Object.hasOwn(CASE_GUIDE_TEXT, locale) ? locale : "en";
}

function caseExportSourceText(value, locale) {
  if (typeof value === "string") return value;
  if (!value) return CASE_GUIDE_TEXT[locale].pending;
  if (value[locale]) return value[locale];
  if (typeof uiTextFor === "function" && value.ko) return uiTextFor(value.ko, value.vi || value.ko, locale);
  return value.en || value.ko || value.vi || CASE_GUIDE_TEXT[locale].pending;
}

function caseExportMoney(value, locale = "ko") {
  if (!Number.isSafeInteger(value) || value < 0) return CASE_GUIDE_TEXT[locale].pending;
  const number = new Intl.NumberFormat(locale === "tet" || locale === "fil" ? "en" : locale).format(value);
  return number + " KRW";
}

function caseExportDate(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  const actual = new Date(value.length === 10 ? value + "T00:00:00+09:00" : value);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(actual);
}

function caseExportFilename(value) {
  return String(value || "case").replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-").slice(0, 80);
}

function caseExportDownload(bytes, name, type) {
  const objectUrl = URL.createObjectURL(new Blob([bytes], { type }));
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
}

async function withCaseExportButton(button, progress, action) {
  const original = button?.innerHTML;
  if (button) {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = progress;
  }
  try {
    return await action();
  } finally {
    if (button?.isConnected) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.innerHTML = original;
    }
  }
}

function caseExportPlacements(record, data) {
  const offers = (record.offers || []).map((offer) => latestProposal(offer, data)).filter((offer) => offer?.home);
  if (record.homeId) {
    const selected = offers.find((offer) => offer.home.id === record.homeId
      && (!record.transitId || offer.route?.id === record.transitId));
    if (selected) return [{ ...selected, chosen: true }];
    const home = data.homes.find((item) => item.id === record.homeId);
    const route = data.transits.find((item) => item.id === record.transitId && item.homeId === record.homeId);
    return home ? [{ home, route, chosen: true }] : [];
  }
  return offers.slice(0, 3).map((offer) => ({ ...offer, chosen: false }));
}

function caseExportMonthly(placement) {
  const amounts = [placement?.home?.rent, placement?.home?.bills, placement?.route?.cost];
  return amounts.every((amount) => Number.isSafeInteger(amount) && amount >= 0)
    ? amounts.reduce((total, amount) => total + amount, 0) : null;
}

function caseExportNext(record, locale) {
  const text = CASE_GUIDE_TEXT[locale];
  if ((record.docs?.requested || []).length) return text.requested;
  if (openAftercareCount(record)) return text.aftercare;
  const instructions = {
    received: ["담당자가 상담 조건을 확인합니다.", "Nhân viên kiểm tra nhu cầu tư vấn."],
    waiting: ["담당자가 주택과 왕복 통근편을 확인합니다.", "Nhân viên kiểm tra nhà và chuyến đi làm hai chiều."],
    offered: ["제안받은 주택과 통근 조건을 확인해 주세요.", "Kiểm tra nhà ở và phương án đi lại được đề xuất."],
    reviewing: ["선택한 주택과 통근편의 조건을 검토합니다.", "Kiểm tra điều kiện của phương án đã chọn."],
    preparing: ["요청된 서류와 입주 정보를 확인해 주세요.", "Kiểm tra giấy tờ và thông tin vào ở được yêu cầu."],
    visitReady: ["현장 방문 희망 날짜와 시간대를 선택해 주세요.", "Chọn ngày và khung giờ mong muốn cho buổi hẹn."],
    visit: ["담당자와 방문 일정 및 계약 조건을 확인해 주세요.", "Xác nhận lịch hẹn và điều kiện hợp đồng với nhân viên."],
    docs: ["입주 서류와 보완 요청을 확인해 주세요.", "Kiểm tra hồ sơ vào ở và yêu cầu bổ sung."],
    submitted: ["담당자가 제출 결과와 실제 입주를 확인합니다.", "Nhân viên xác nhận kết quả nộp hồ sơ và việc vào ở."],

    complete: ["도움이 필요하면 내 상담에서 입주 후 요청을 보내세요.", "Gửi yêu cầu hỗ trợ trong hồ sơ khi cần giúp đỡ."],
  };
  const pair = instructions[record.stage];
  if (!pair) return text.pending;
  if (typeof uiTextFor === "function") return uiTextFor(pair[0], pair[1], locale);
  return locale === "ko" ? pair[0] : locale === "vi" ? pair[1] : caseExportSourceText(STAGES[record.stage], locale);
}

async function caseExportFontFile(path) {
  if (!caseGuideFontBytes.has(path)) {
    caseGuideFontBytes.set(path, loadFormAsset(path).catch((error) => {
      caseGuideFontBytes.delete(path);
      throw error;
    }));
  }
  return caseGuideFontBytes.get(path);
}

let caseShapeRuntime;
async function loadCaseShapeRuntime() {
  caseShapeRuntime ??= (window.regeneratorRuntime ? Promise.resolve() : loadFormScript("/vendor/regenerator-runtime.js"))
    .catch((error) => { caseShapeRuntime = undefined; throw error; });
  await caseShapeRuntime;
}

let caseWoff2Tools;
const caseDecodedFonts = new Map();

async function loadCaseWoff2Decoder() {
  caseWoff2Tools ??= (window.dortoryWoff2Ready
    ? Promise.resolve(window.dortoryWoff2Ready)
    : loadFormScript("/vendor/woff2-decompress.js").then(() => window.dortoryWoff2Ready))
    .catch((error) => { caseWoff2Tools = undefined; throw error; });
  return caseWoff2Tools;
}

async function loadCasePdfFont(path) {
  if (!caseDecodedFonts.has(path)) {
    const request = caseExportFontFile(path).then(async (bytes) => {
      if (!path.endsWith(".woff2")) return bytes;
      const decoder = await loadCaseWoff2Decoder();
      const decoded = decoder.decompress(new Uint8Array(bytes));
      if (!decoded || decoded.length < 100) throw new Error("PDF 글꼴을 열지 못했습니다.");
      return new Uint8Array(decoded).buffer;
    }).catch((error) => { caseDecodedFonts.delete(path); throw error; });
    caseDecodedFonts.set(path, request);
  }
  return caseDecodedFonts.get(path);
}

async function createCaseGuidePdf(record, data, options = {}) {
  if (!record?.id || !data) throw new Error("상담 기록을 다시 열어 주세요.");
  const locale = caseExportLocale(options.locale || record.locale || "ko");
  const text = CASE_GUIDE_TEXT[locale];
  await Promise.all([loadPdfTools(), loadCaseShapeRuntime()]);
  const { PDFDocument, rgb } = window.PDFLib;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(window.fontkit);
  const primary = await pdf.embedFont(await loadCasePdfFont("/forms/noto-sans-kr.woff2"), { subset: true });
  const latin = await pdf.embedFont(await loadCasePdfFont("/forms/noto-sans-latin.woff2"), { subset: true });
  const placements = caseExportPlacements(record, data);
  const sourceCharacters = JSON.stringify([record, text, placements]);
  const scriptFiles = [
    [/[฀-๿]/u, "/forms/noto-sans-thai.woff2"],
    [/[ऀ-ॿ]/u, "/forms/noto-sans-devanagari.woff2"],
    [/[ក-៿]/u, "/forms/noto-sans-khmer.woff2"],
    [/[⺀-鿿]/u, "/forms/noto-sans-sc.woff2"],
  ];
  const fonts = [primary, latin];
  const rasterFonts = new Set();
  const rasterContexts = new Map();
  const browserFont = {};
  for (const [script, file] of scriptFiles) {
    if (!script.test(sourceCharacters)) continue;
    const bytes = await loadCasePdfFont(file);
    const font = await pdf.embedFont(bytes, { subset: true });
    fonts.push(font);
    if (file.endsWith("khmer.woff2")) {
      if (!globalThis.FontFace || !document.fonts) throw new Error("크메르어 PDF는 최신 브라우저에서 내려받아 주세요.");
      const face = await new FontFace("DortoryExportKhmer", bytes).load();
      document.fonts.add(face);
      const context = document.createElement("canvas").getContext("2d");
      rasterContexts.set(font, { context, family: "DortoryExportKhmer" });
      rasterFonts.add(font);
    }
  }
  const rasterRuns = [];
  const characterSets = fonts.map((font) => new Set(font.getCharacterSet()));
  const ink = rgb(.07, .07, .07);
  const muted = rgb(.26, .26, .26);
  const rule = rgb(.13, .13, .13);
  const width = 595.28;
  const height = 841.89;
  const margin = 54;
  const contentWidth = width - margin * 2;
  const contentEnd = width - margin;
  const labelWidth = 111;
  const cellInset = 8;
  const cellPadding = 6;
  const valueSize = 10.5;
  const valueLeading = 14.5;
  const title = "도토리 " + CASE_GUIDE_TEXT.ko.title;
  const now = new Date();
  const created = caseExportDate(now.toISOString());
  const pages = [];
  let page;
  let y;
  let activeSection;
  let sectionNumber = 0;
  pdf.setTitle(title + " · " + record.id);
  pdf.setAuthor("도토리 (dortory)");
  pdf.setSubject(text.title);
  pdf.setLanguage(locale);
  pdf.setCreationDate(now);

  const clean = (value) => String(value ?? "").normalize("NFC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  function fontRuns(value) {
    const runs = [];
    for (const character of clean(value)) {
      const index = characterSets.findIndex((set) => set.has(character.codePointAt(0)));
      let font = fonts[index];
      if (index < 0) {
        if (!rasterContexts.has(browserFont)) {
          const context = document.createElement("canvas").getContext("2d");
          if (!context) throw new Error("PDF 글자를 그릴 수 있는 브라우저에서 다시 열어 주세요.");
          rasterContexts.set(browserFont, { context, family: "sans-serif" });
          rasterFonts.add(browserFont);
        }
        font = browserFont;
      }
      const previous = runs[runs.length - 1];
      if (previous?.font === font) previous.text += character;
      else runs.push({ font, text: character });
    }
    return runs;
  }
  function runWidth(run, size) {
    if (!rasterFonts.has(run.font)) return run.font.widthOfTextAtSize(run.text, size);
    const { context, family } = rasterContexts.get(run.font);
    context.font = size + "px " + family;
    return context.measureText(run.text).width;
  }
  function textWidth(value, size) {
    return fontRuns(value).reduce((total, run) => total + runWidth(run, size), 0);
  }
  function draw(value, x, baseline, size = 10.5, color = ink) {
    let cursor = x;
    for (const run of fontRuns(value)) {
      if (rasterFonts.has(run.font)) rasterRuns.push({ page, text: run.text, x: cursor, baseline, size, color, font: run.font });
      else page.drawText(run.text, { x: cursor, y: baseline, size, font: run.font, color });
      cursor += runWidth(run, size);
    }
  }
  function wrap(value, maxWidth, size = 10.5) {
    const result = [];
    const segmentLocale = locale === "tet" ? "en" : locale;
    const words = new Intl.Segmenter(segmentLocale, { granularity: "word" });
    const graphemes = new Intl.Segmenter(segmentLocale, { granularity: "grapheme" });
    for (const paragraph of clean(value).split(/\r?\n/)) {
      let line = "";
      for (const { segment } of words.segment(paragraph)) {
        if (textWidth(line + segment, size) <= maxWidth) {
          line += segment;
          continue;
        }
        if (line.trim()) result.push(line.trimEnd());
        line = segment.trimStart();
        if (textWidth(line, size) <= maxWidth) continue;
        let fragment = "";
        for (const { segment: part } of graphemes.segment(line)) {
          if (fragment && textWidth(fragment + part, size) > maxWidth) {
            result.push(fragment);
            fragment = part;
          } else fragment += part;
        }
        line = fragment;
      }
      result.push(line.trimEnd());
    }
    return result;
  }
  const footerNotes = wrap(text.note, contentWidth, 8.5);
  const bottom = 59 + (footerNotes.length - 1) * 12;
  function line(x1, y1, x2, y2, thickness = .55) {
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, color: rule });
  }
  function band(blockHeight, bottomWeight = .55) {
    line(margin, y, margin, y - blockHeight, .9);
    line(contentEnd, y, contentEnd, y - blockHeight, .9);
    y -= blockHeight;
    line(margin, y, contentEnd, y, bottomWeight);
  }
  function bilingualLabel(key, maxWidth, titleSize = 9.5, translatedSize = 8.5) {
    const korean = wrap(CASE_GUIDE_TEXT.ko[key], maxWidth, titleSize)
      .map((part) => ({ part, size: titleSize, leading: titleSize + 3 }));
    if (locale === "ko") return korean;
    const translated = wrap(text[key], maxWidth, translatedSize)
      .map((part) => ({ part, size: translatedSize, leading: translatedSize + 4 }));
    return [...korean, ...translated];
  }
  function blockHeight(lines) {
    return lines.reduce((total, item) => total + item.leading, 0);
  }
  function drawLabel(lines, x, availableWidth, rowHeight, centered = false) {
    let top = y - (rowHeight - blockHeight(lines)) / 2;
    for (const { part, size, leading } of lines) {
      const left = centered ? x + (availableWidth - textWidth(part, size)) / 2 : x;
      draw(part, left, top - size, size);
      top -= leading;
    }
  }
  function headingLayout(key, number) {
    const lines = bilingualLabel(key, contentWidth - cellInset * 2 - 20, 11.5, 9.5);
    lines[0].part = number + ".  " + lines[0].part;
    return lines;
  }
  function heading(lines) {
    const headingHeight = blockHeight(lines) + 10;
    line(margin, y, contentEnd, y, 1.05);
    drawLabel(lines, margin + cellInset, contentWidth - cellInset * 2, headingHeight);
    band(headingHeight, .8);
  }
  function centeredTitle(value, size) {
    for (const part of wrap(value, contentWidth, size)) {
      const x = margin + (contentWidth - textWidth(part, size)) / 2;
      draw(part, x, y - size, size);
      y -= size + 6;
    }
  }
  function newPage() {
    page = pdf.addPage([width, height]);
    pages.push(page);
    const first = pages.length === 1;
    y = height - (first ? 40 : 34);
    centeredTitle(title, first ? 22 : 15.5);
    if (locale !== "ko") centeredTitle("(" + text.title + ")", first ? 13 : 10);
    y -= first ? 8 : 6;
    if (activeSection) heading(activeSection);
  }
  function room(amount) {
    if (y - amount < bottom) newPage();
  }
  function section(key) {
    const headingLines = headingLayout(key, ++sectionNumber);
    activeSection = undefined;
    room(blockHeight(headingLines) + 55);
    activeSection = headingLines;
    heading(activeSection);
  }
  function row(...fields) {
    const fieldWidth = contentWidth / fields.length;
    const columns = fields.map(([key, value], index) => ({
      x: margin + index * fieldWidth,
      labels: bilingualLabel(key, labelWidth - cellInset * 2),
      values: wrap(clean(value) || text.pending, fieldWidth - labelWidth - cellInset * 2, valueSize),
    }));
    const labelHeight = Math.max(...columns.map(({ labels }) => blockHeight(labels)));
    const lineCount = Math.max(...columns.map(({ values }) => values.length));
    for (let offset = 0; offset < lineCount;) {
      const minLines = Math.min(2, lineCount - offset);
      room(Math.max(labelHeight, minLines * valueLeading) + cellPadding * 2);
      const fitLines = Math.floor((y - bottom - cellPadding * 2) / valueLeading);
      const count = Math.min(lineCount - offset, fitLines);
      const rowHeight = Math.max(labelHeight, count * valueLeading) + cellPadding * 2;
      for (const { x, labels, values } of columns) {
        if (x !== margin) line(x, y, x, y - rowHeight);
        line(x + labelWidth, y, x + labelWidth, y - rowHeight);
        drawLabel(labels, x, labelWidth, rowHeight, true);
        const parts = values.slice(offset, offset + count);
        const top = y - (rowHeight - Math.max(parts.length, 1) * valueLeading) / 2;
        parts.forEach((part, index) => draw(part, x + labelWidth + cellInset, top - valueSize - index * valueLeading, valueSize));
      }
      band(rowHeight);
      offset += count;
    }
  }
  function spanningRow(value, size = 10.5, color = ink) {
    const leading = size + 4;
    const parts = wrap(value, contentWidth - cellInset * 2, size);
    for (let offset = 0; offset < parts.length;) {
      const minLines = Math.min(2, parts.length - offset);
      room(minLines * leading + cellPadding * 2);
      const count = Math.min(parts.length - offset, Math.floor((y - bottom - cellPadding * 2) / leading));
      for (let index = 0; index < count; index++) {
        draw(parts[offset + index], margin + cellInset, y - cellPadding - size - index * leading, size, color);
      }
      band(count * leading + cellPadding * 2);
      offset += count;
    }
  }
  function optionHeading(key) {
    const labels = bilingualLabel(key, contentWidth - cellInset * 2, 10.5, 9);
    const headingHeight = blockHeight(labels) + 8;
    room(headingHeight + 42);
    drawLabel(labels, margin + cellInset, contentWidth - cellInset * 2, headingHeight);
    band(headingHeight, .8);
  }

  newPage();
  section("details");
  row(["number", record.id], ["generated", created]);
  if (record.channel === "demo") spanningRow(text.sample, 10, muted);
  row(["person", record.alias], ["stage", caseExportSourceText(STAGES[record.stage], locale)]);
  row(["work", [record.workplaceName, caseExportSourceText(WORK_AREAS[record.area], locale)].filter(Boolean).join(" · ")]);
  row(["period", record.moveIn && record.moveOut ? record.moveIn + " - " + record.moveOut : ""]);
  row(["people", Number.isInteger(record.people) ? record.people + " " + text.count : ""]);
  row(["budget", caseExportMoney(record.budget, locale)]);
  row(["shift", record.workFrom && record.workTo ? record.workFrom + " - " + record.workTo : ""]);
  if (record.visitDate) row(["visit", record.visitDate + " · " + caseExportSourceText(VISIT_SLOTS[record.visitTime], locale)]);

  section("housing");
  if (!placements.length) spanningRow(text.noProposal);
  for (const placement of placements) {
    optionHeading(placement.chosen ? "selected" : "proposal");
    row(["home", placement.home.nameVi && locale === "vi" ? placement.home.nameVi : placement.home.name]);
    row(["address", placement.home.address]);
    row(["rent", caseExportMoney(placement.home.rent, locale)], ["deposit", caseExportMoney(placement.home.deposit, locale)]);
    row(["bills", caseExportMoney(placement.home.bills, locale)]);
    row(["commute", placement.route?.name]);
    row(["commuteCost", caseExportMoney(placement.route?.cost, locale)]);
    row(["outbound", placement.route?.outbound && placement.route?.arrival
      ? placement.route.outbound + " - " + placement.route.arrival : ""]);
    row(["inbound", placement.route?.inbound]);
    row(["total", caseExportMoney(caseExportMonthly(placement), locale)]);
  }
  section("documents");
  const requested = record.docs?.requested || [];
  if (!requested.length) spanningRow(text.noDocuments);
  else for (const key of requested) spanningRow(caseExportSourceText(DOC_ITEMS[key], locale));
  section("next");
  spanningRow(caseExportNext(record, locale));

  const openTickets = (record.aftercare || []).filter((ticket) => ticket.status !== "resolved");
  if (openTickets.length) {
    section("aftercare");
    for (const ticket of openTickets) {
      const response = (ticket.updates || []).at(-1);
      spanningRow([
        caseExportSourceText(AFTERCARE_TYPES[ticket.category], locale) + " · "
          + caseExportSourceText(AFTERCARE_STATES[ticket.status], locale),
        ticket.message,
        response?.message,
      ].filter(Boolean).join("\n"));
    }
  }
  if (record.notes) {
    section("original");
    spanningRow(record.notes);
  }
  for (let index = 0; index < pages.length; index++) {
    page = pages[index];
    if (index === pages.length - 1) {
      footerNotes.forEach((part, noteIndex) =>
        draw(part, margin, 46 + (footerNotes.length - 1 - noteIndex) * 12, 8.5, muted));
    }
    line(margin, 40, contentEnd, 40, .8);
    draw(record.id, margin, 25, 9, muted);
    const counter = (index + 1) + " / " + pages.length;
    draw(counter, contentEnd - textWidth(counter, 9), 25, 9, muted);
  }
  // Browser shaping preserves Khmer marks and names outside the embedded font subset.
  for (const run of rasterRuns) {
    const raster = rasterContexts.get(run.font);
    raster.context.font = run.size + "px " + raster.family;
    const metrics = raster.context.measureText(run.text);
    const ascent = Math.ceil(metrics.actualBoundingBoxAscent || run.size * 1.5);
    const descent = Math.ceil(metrics.actualBoundingBoxDescent || run.size * .6);
    const canvas = document.createElement("canvas");
    const scale = 3;
    canvas.width = Math.ceil((metrics.width + 4) * scale);
    canvas.height = Math.ceil((ascent + descent + 4) * scale);
    const context = canvas.getContext("2d");
    context.scale(scale, scale);
    context.font = run.size + "px " + raster.family;
    const channels = [run.color.red, run.color.green, run.color.blue].map((channel) => Math.round(channel * 255));
    context.fillStyle = "rgb(" + channels.join(",") + ")";
    context.fillText(run.text, 2, ascent + 2);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("PDF 글자를 그리지 못했습니다.")), "image/png");
    });
    const image = await pdf.embedPng(await blob.arrayBuffer());
    run.page.drawImage(image, {
      x: run.x - 2, y: run.baseline - (descent + 2), width: canvas.width / scale, height: canvas.height / scale,
    });
  }
  return pdf.save();

}

async function downloadCaseGuidePdf(record, data, button, options = {}) {
  const locale = caseExportLocale(options.locale || record?.locale || "ko");
  return withCaseExportButton(button, locale === "ko" ? "PDF 만드는 중…" : "PDF…", async () => {
    const bytes = await createCaseGuidePdf(record, data, { locale });
    const name = "도토리_상담안내_" + caseExportFilename(record.id) + "_" + locale + ".pdf";
    caseExportDownload(bytes, name, "application/pdf");
    return bytes;
  });
}

async function loadCaseXlsx() {
  caseXlsxTools ??= (window.XLSX ? Promise.resolve() : loadFormScript("/vendor/xlsx.mini.min.js"))
    .catch((error) => { caseXlsxTools = undefined; throw error; });
  await caseXlsxTools;
  if (!window.XLSX?.utils) throw new Error("엑셀 작성 도구를 불러오지 못했습니다.");
  return window.XLSX;
}

function caseExportLiteral(value) {
  // Explicit string cells keep formula-looking user input as text in Excel.
  return typeof value === "number" && Number.isFinite(value) ? value : String(value ?? "");
}

function caseExportLastActivity(record) {
  const events = [
    record.submittedAt,
    ...(record.history || []).map((entry) => entry.at),
    ...(record.aftercare || []).flatMap((entry) => [entry.createdAt, ...(entry.updates || []).map((update) => update.at)]),
  ].filter((value) => value && Number.isFinite(Date.parse(value)));
  return events.sort((a, b) => Date.parse(b) - Date.parse(a))[0] || "";
}

function createStaffWorkbook(records, data, library = window.XLSX) {
  if (!library?.utils) throw new Error("엑셀 작성 도구를 불러오지 못했습니다.");
  const cleanRecords = records.filter((record) => record.channel !== "demo");
  const workbook = library.utils.book_new();
  workbook.Props = {
    Title: "도토리 상담·주택·통근 관리", Subject: "조회된 상담 기록과 주택·통근 대장", Author: "dortory", CreatedDate: new Date(),
  };
  function addSheet(name, headers, rows, widths = []) {
    const table = [headers, ...rows].map((row) => row.map(caseExportLiteral));
    const sheet = library.utils.aoa_to_sheet(table);
    sheet["!cols"] = headers.map((_, index) => ({ wch: widths[index] || 22 }));
    sheet["!rows"] = [{ hpt: 28 }];
    sheet["!autofilter"] = { ref: library.utils.encode_range({ r: 0, c: 0 }, { r: table.length - 1, c: headers.length - 1 }) };
    for (const address of Object.keys(sheet)) {
      if (address.startsWith("!")) continue;
      const cell = sheet[address];
      if (typeof cell.v === "string") {
        cell.t = "s";
        delete cell.f;
      } else if (cell.t === "n") cell.z = "#,##0";
    }
    library.utils.book_append_sheet(workbook, sheet, name);
  }
  const localeNames = {
    ko: "한국어", vi: "베트남어", en: "영어", id: "인도네시아어", tet: "테툼어",
    ne: "네팔어", km: "크메르어", fil: "필리핀어", th: "태국어", zh: "중국어",
  };
  const manageable = (value) => Number.isSafeInteger(value) && value >= 0 ? value : "";
  addSheet("상담관리", [
    "상담번호", "별칭", "안내 언어", "연락 이메일", "근무 권역", "현재 단계", "담당자", "처리 기한",
    "입주 예정일", "퇴거 예정일", "거주 인원", "월 예산(KRW)", "선택 주택", "주택 주소", "선택 통근편",
    "보증금(KRW)", "월세(KRW)", "관리비(KRW)", "통근비(KRW)", "월 총부담(KRW)",
    "출근 출발", "직장 도착", "귀가 출발", "근무 시작", "근무 종료", "보완 요청", "다음 할 일", "방문일", "방문 시간대", "미해결 요청", "최근 활동",
    "사업장 ID", "사업장 이름", "사업장 주소", "사업장 경도", "사업장 위도", "위치 근거", "사업장 출처 URL",
  ], cleanRecords.map((record) => {
    const placement = caseExportPlacements(record, data).find((option) => option.chosen);
    return [
      record.id, record.alias, localeNames[record.locale] || record.locale, record.contactEmail,
      WORK_AREAS[record.area]?.ko || record.area, STAGES[record.stage]?.ko || record.stage, record.assigned, record.due,
      record.moveIn, record.moveOut, manageable(record.people), manageable(record.budget), placement?.home.name,
      placement?.home.address, placement?.route?.name,
      manageable(placement?.home.deposit), manageable(placement?.home.rent), manageable(placement?.home.bills),
      manageable(placement?.route?.cost), manageable(caseExportMonthly(placement)),
      placement?.route?.outbound, placement?.route?.arrival, placement?.route?.inbound,
      record.workFrom, record.workTo, (record.docs?.requested || []).map((key) => DOC_ITEMS[key]?.ko || key).join(" / "),
      typeof nextStep === "function" ? nextStep(record) : STAGES[record.stage]?.next,
      record.visitDate, VISIT_SLOTS[record.visitTime]?.ko || "", openAftercareCount(record), caseExportLastActivity(record),
      record.workplaceId, record.workplaceName, record.workplaceAddress,
      Number.isFinite(record.workplaceLon) ? record.workplaceLon : "",
      Number.isFinite(record.workplaceLat) ? record.workplaceLat : "",
      [({ "official-register": "공식 명부", "user-provided": "직접 입력" })[record.workplaceSource],
        ({ address: "주소 위치", "facility-center": "시설 중심점", "facility-reference-point": "시설 대표점", "user-selected": "이용자 선택 위치" })[record.workplaceCoordinatePrecision]].filter(Boolean).join(" · "),
      record.workplaceSourceUrl,
    ];
  }), [17, 20, 17, 30, 25, 22, 20, 16, 16, 16, 12, 18, 29, 45, 25]);
  const caseSheet = workbook.Sheets["상담관리"];
  for (const [index,width] of [[31,29],[32,34],[33,48],[34,19],[35,19],[36,30],[37,60]]) caseSheet["!cols"][index] = { wch: width };
  for (let row = 2; row <= cleanRecords.length + 1; row++) {
    for (const column of ["AI", "AJ"]) if (caseSheet[column + row]?.t === "n") caseSheet[column + row].z = "0.000000";
  }

  const homes = (data.homes || []).filter((home) => home.origin !== "demo");
  addSheet("주택대장", [
    "주택 ID", "주택 이름", "주소", "읍·면", "출처 구분", "조건 확인", "입주 가능일", "계약 가능 종료일", "수용 인원",
    "보증금(KRW)", "월세(KRW)", "관리비(KRW)", "연결 통근편 수", "원천 종류", "원천 URL",
  ], homes.map((home) => [
    home.id, home.name, home.address, HOUSING_DISTRICTS[home.area] || home.area,
    home.origin === "public" ? "공개 자료" : "담당자 등록", home.ready ? "확인 완료" : "조건 확인",
    home.from, home.until, manageable(home.places), manageable(home.deposit), manageable(home.rent), manageable(home.bills),
    (data.transits || []).filter((route) => route.homeId === home.id).length, home.source?.type, home.source?.url,
  ]), [23, 30, 48, 16, 17, 17, 17, 17, 13, 18, 18, 18, 16, 23, 60]);

  const transits = (data.transits || []).filter((route) => route.origin !== "demo");
  addSheet("통근대장", [
    "통근 ID", "통근편 이름", "연결 주택 ID", "연결 주택", "도착 근무지", "이동 수단", "출근 출발", "직장 도착", "귀가 출발",
    "도보(분)", "귀가 이동(분)", "환승 횟수", "좌석", "월 통근비(KRW)", "운행 확인", "운행 확인 근거",
  ], transits.map((route) => [
    route.id, route.name, route.homeId, homes.find((home) => home.id === route.homeId)?.name,
    WORK_AREAS[route.work]?.ko || route.work, { shuttle: "사업장 차량", bus: "버스", walk: "도보", other: "기타" }[route.mode] || route.mode,
    route.outbound, route.arrival, route.inbound, manageable(route.walk), manageable(route.rideHome), manageable(route.transfers),
    manageable(route.seats), manageable(route.cost), route.ready ? "왕복 확인 완료" : "확인 중", route.owner,
  ]), [23, 27, 23, 30, 26, 18, 16, 16, 16, 13, 16, 12, 12, 18, 22, 45]);

  addSheet("입주후요청", ["상담번호", "요청번호", "별칭", "요청 유형", "처리 상태", "접수 시각", "요청 내용", "최근 답변", "최근 답변 시각"],
    cleanRecords.flatMap((record) => (record.aftercare || []).map((ticket) => {
      const response = (ticket.updates || []).at(-1);
      return [record.id, ticket.id, record.alias, AFTERCARE_TYPES[ticket.category]?.ko || ticket.category,
        AFTERCARE_STATES[ticket.status]?.ko || ticket.status, ticket.createdAt, ticket.message, response?.message, response?.at];
    })), [17, 25, 20, 23, 20, 25, 65, 65, 25]);

  const keys = ["number", "person", "stage", "work", "period", "people", "budget", "shift", "home", "address", "deposit", "rent", "bills",
    "commute", "commuteCost", "total", "outbound", "inbound", "visit", "documents", "next", "aftercare"];
  const languages = Object.keys(localeNames);

  addSheet("항목안내", ["항목 코드", ...languages.map((key) => localeNames[key])],
    keys.map((key) => [key, ...languages.map((locale) => CASE_GUIDE_TEXT[locale][key])]), [21, 30, 42, 40, 43, 43, 44, 44, 44, 44, 34]);
  workbook.Custprops = {
    "내보낸 상담 수": cleanRecords.length, "작성일": caseExportDate(new Date().toISOString()),
    "상담 범위": "화면에서 조회한 상담만 포함", "대장 범위": "시연 자료를 제외한 현재 주택·통근 대장",
  };
  return workbook;
}

async function downloadStaffWorkbook(records, data, button) {
  return withCaseExportButton(button, "엑셀 만드는 중…", async () => {
    const library = await loadCaseXlsx();
    const workbook = createStaffWorkbook(records, data, library);
    const bytes = library.write(workbook, { bookType: "xlsx", type: "array", compression: true });
    caseExportDownload(bytes, "도토리_상담관리_" + caseExportDate(new Date().toISOString()) + ".xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return bytes;
  });
}


