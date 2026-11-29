// Management exports are snapshots of the same model and scope shown on screen.
// The installed SheetJS build writes data; the small OpenXML pass adds verified
// view settings and formatting without introducing a second workbook library.
const MANAGEMENT_EXPORT_FORMATS = Object.freeze({ integer: "#,##0", money: '#,##0"원"', date: "yyyy-mm-dd", datetime: "yyyy-mm-dd hh:mm", percent: "0.0%", decimal: "#,##0.0", time: "hh:mm" });

function managementExportText(value) {
  return String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0,32767);
}

function managementExportCell(value, format = "", role = "") {
  const cell = typeof value === "number" && Number.isFinite(value) ? { t:"n",v:value } : { t:"s",v:managementExportText(value) };
  if (format && cell.t === "n") cell.z = format;
  if (role) cell.managementRole = role;
  return cell;
}

function managementExportNumber(value, format = MANAGEMENT_EXPORT_FORMATS.integer) {
  return managementExportCell(typeof value === "number" && Number.isFinite(value) ? value : "",format);
}

function managementExportDate(value, withTime = false) {
  if (typeof value !== "string" || !value) return managementExportCell("");
  let stamp;
  if (!withTime) {
    const day = typeof managementDate === "function" ? managementDate(value) : /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return managementExportCell("");
    stamp = Date.parse(day + "T00:00:00Z");
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0,10) !== day) return managementExportCell("");
  } else {
    const sourceDay = value.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if (sourceDay && typeof managementValidDate === "function" && !managementValidDate(sourceDay)) return managementExportCell("");
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return managementExportCell("");
    const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(date);
    const part = type => Number(parts.find(item => item.type === type)?.value);
    stamp = Date.UTC(part("year"),part("month")-1,part("day"),part("hour"),part("minute"),part("second"));
  }
  return managementExportNumber((stamp - Date.UTC(1899,11,30)) / 86400000,withTime ? MANAGEMENT_EXPORT_FORMATS.datetime : MANAGEMENT_EXPORT_FORMATS.date);
}

function managementExportTime(value) {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return managementExportCell("");
  const [hours,minutes] = value.split(":").map(Number);
  return managementExportNumber((hours*60+minutes)/1440,MANAGEMENT_EXPORT_FORMATS.time);
}

function managementExportSafeOrigin(options = {}) {
  const value = options.origin || (typeof location !== "undefined" ? location.origin : "");
  try { const url = new URL(value); return ["https:","http:"].includes(url.protocol) && !url.username && !url.password && url.origin === value ? url.origin : ""; }
  catch { return ""; }
}

function managementExportLink(route, options = {}) {
  const origin = managementExportSafeOrigin(options);
  if (!origin || typeof route !== "string" || !route.startsWith("/staff/") || route.includes("\\") || /[\u0000-\u001f]/.test(route)) return managementExportCell("");
  const cell = managementExportCell("상담 열기");
  cell.l = { Target:origin + "/#" + route,Tooltip:"도토리의 해당 상담 화면 열기" };
  return cell;
}

function managementExportPlacement(record, data) {
  const home = (data?.homes || []).find(item => item?.id === record.homeId);
  const route = (data?.transits || []).find(item => item?.id === record.transitId && item.homeId === record.homeId && item.work === record.area);
  const selected = (record.offers || []).find(item => item?.homeId === record.homeId && (!record.transitId || item.transitId === record.transitId));
  const homeReady = Boolean(home && home.ready === true && !["public","research"].includes(home.origin));
  const routeReady = Boolean(route && route.ready === true && [route.outbound,route.arrival,route.inbound].every(value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || "")));
  const amount = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  const deposit = homeReady ? amount(home.deposit) : null;
  const rent = homeReady ? amount(home.rent) : null;
  const bills = homeReady ? amount(home.bills) : null;
  const travel = routeReady ? amount(route.cost) : null;
  const total = rent !== null && bills !== null && travel !== null ? rent+bills+travel : null;
  return {home,route,homeName:home?.name || selected?.home?.name || "",routeName:route?.name || selected?.route?.name || "",deposit,rent,bills,travel,total:Number.isSafeInteger(total) ? total : null,confirmed:homeReady && routeReady};
}

function managementExportParams(options = {}) {
  if (options.params instanceof URLSearchParams) return options.params;
  return new URLSearchParams(options.params || {});
}

function managementExportSheet(library, workbook, name, headers, rows, widths) {
  const values = [headers.map(value => managementExportCell(value,"","header")),...rows.map(row => row.map(value => value && typeof value === "object" && Object.hasOwn(value,"v") ? value : managementExportCell(value)))];
  const sheet = library.utils.aoa_to_sheet(values);
  sheet["!cols"] = headers.map((_,index) => ({wch:widths[index] || 20}));
  sheet["!rows"] = [{hpt:31},...rows.map(() => ({hpt:24}))];
  sheet["!autofilter"] = {ref:library.utils.encode_range({r:0,c:0},{r:rows.length,c:headers.length-1})};
  sheet.managementView = {freezeRows:1,freezeColumns:1};
  for (const [address,cell] of Object.entries(sheet)) {
    if (!/^[A-Z]+\d+$/.test(address) || !cell) continue;
    if (cell.t === "s") delete cell.f;
    const coordinate = library.utils.decode_cell(address);
    if (coordinate.r > 0 && cell.t === "s" && cell.v) {
      const width = Math.max(10,(widths[coordinate.c] || 20)-2);
      const lines = String(cell.v).split(/\r?\n/).reduce((total,line) => total + Math.max(1,Math.ceil(Array.from(line).reduce((length,char) => length+(char.codePointAt(0)>255?2:1),0)/width)),0);
      if (lines > 1) {
        cell.managementRole = "wrap";
        sheet["!rows"][coordinate.r].hpt = Math.max(sheet["!rows"][coordinate.r].hpt,Math.min(409,lines*13+10));
      }
    }
  }
  library.utils.book_append_sheet(workbook,sheet,name);
  return sheet;
}

function createManagementWorkbook(records, data, library = window.XLSX, options = {}) {
  if (!library?.utils) throw new Error("엑셀 작성 도구를 불러오지 못했습니다.");
  if (typeof managementSummary !== "function") throw new Error("관리 지표를 불러온 뒤 다시 내보내 주세요.");
  const params = managementExportParams(options);
  const includeDemo = options.includeDemo === true || params.get("showDemo") === "1";
  const clean = (Array.isArray(records) ? records : []).filter(record => record && (includeDemo || record.channel !== "demo"));
  const today = typeof managementValidDate === "function" && managementValidDate(options.today) ? options.today : managementToday();
  const summary = managementSummary(clean,today);
  const profiles = summary.profiles;
  if (!Array.isArray(profiles)) throw new Error("관리 지표의 상담 범위를 확인해 주세요.");
  const workbook = library.utils.book_new();
  const scope = ({current:"현재 필터 상담",selected:"선택 상담",all:"전체 상담"})[options.scope] || "현재 필터 상담";
  const exportedAt = options.exportedAt || new Date().toISOString();
  workbook.Props = {Title:"도토리 상담 운영 관리",Subject:"선택한 상담 범위의 운영 요약과 처리 목록",Author:"dortory",CreatedDate:new Date(exportedAt)};
  workbook.Custprops = {"내보낸 상담 수":summary.total,"집계 기준일":today,"상담 범위":scope,"시연 자료":includeDemo?"명시적으로 포함":"제외","저장 방식":"현재 기록의 사본. Excel 수정은 웹사이트에 반영되지 않음"};

  const overview = {};
  const put = (address,value,format="",role="") => { overview[address] = value && typeof value === "object" && Object.hasOwn(value,"v") ? value : managementExportCell(value,format,role); };
  put("A2","도토리 상담 운영 요약","","title");
  put("A4","집계 기준일"); put("B4",managementExportDate(today)); put("D4","내보내기 범위"); put("E4",scope);
  put("A5","내보낸 상담 수"); put("B5",managementExportNumber(summary.total)); put("D5","기간 필터 기준"); put("E5","상담 접수일");
  put("A6","접수일 시작"); put("B6",managementExportDate(params.get("from"))); put("D6","접수일 종료"); put("E6",managementExportDate(params.get("to")));
  put("A7","시연 상담"); put("B7",includeDemo?"명시적으로 포함":"제외"); put("D7","내보낸 시각(KST)"); put("E7",managementExportDate(exportedAt,true));
  put("A10","관리 지표","","header"); put("B10","수치","","header"); put("D10","집계 기준","","section");
  const metrics = [
    ["전체 상담",summary.total],["진행 중 상담",summary.active],["업무가 남은 상담",summary.workloadCases],["입주 확인 상담",summary.complete],
    ["기한 경과 상담",summary.overdue],["미배정 상담",summary.unassigned],["오늘 할 일이 있는 상담",summary.todayCases],["오늘 할 일",summary.todayTasks],
    ["7일 내 입주 희망 상담",summary.weekMoveIns],["진행 중 기관 연계",summary.openReferrals],["재연락 기한 경과",summary.referralOverdue],
    ["서류 보완 상담",summary.docMissingCases],["미해결 사후관리",summary.aftercareOpen],["입주 확인 비율",summary.completionRate,MANAGEMENT_EXPORT_FORMATS.percent],
    ["완료 소요일 중앙값",summary.medianLeadDays,MANAGEMENT_EXPORT_FORMATS.decimal],["완료 소요일 산출 상담 수",summary.leadSampleSize]
  ];
  metrics.forEach(([label,value,format],index) => {put("A"+(index+11),label);put("B"+(index+11),managementExportNumber(value,format));});
  const notes = [
    "기준일과 모든 날짜·시각은 한국 시간 기준입니다.",
    "입주 확인 비율 = 이 범위의 입주 확인 상담 / 전체 상담",
    "기한 경과는 실제 입력된 할 일 날짜를 기준으로 셉니다.",
    "업무 상담 = 진행 중 또는 재연락·연계·사후관리가 남은 상담",
    "담당자 업무량은 할 일 수가 아닌 상담 건수입니다.",
    "완료 소요일은 접수·입주 확인 이력이 있는 상담만 산출합니다.",
    "원문이 없거나 확인되지 않은 금액·날짜는 빈칸입니다.",
    "월 총비용은 확인된 월세·공과금·왕복 통근비의 합입니다.",
    "보증금은 월 총비용에 포함하지 않습니다.",
    "이 파일의 수정은 도토리 웹사이트에 반영되지 않습니다.",
    "기관 연계 상태는 담당자가 입력한 상담 기록입니다.",
    "내부 관리용 사본으로 상담 내용과 연락처가 포함됩니다."
  ];
  notes.forEach((note,index) => put("D"+(index+11),note,"","note"));
  const filters = [...params.entries()].filter(([key,value]) => value && !["page","showDemo"].includes(key));
  put("D23","적용한 필터","","section");
  const filterNames = {q:"검색",area:"근무 권역",stage:"상태",filter:"진행 필터",attention:"확인 필요",assignee:"담당자",priority:"우선순위",locale:"언어",order:"정렬",from:"접수 시작",to:"접수 종료"};
  if (!filters.length) put("D24","필터 없음","","note");
  filters.forEach(([key,value],index) => { put("D"+(24+index),filterNames[key]||key); put("E"+(24+index),value,"","wrap"); });
  const workloadHeader = Math.max(32,filters.length+28);
  put("A"+(workloadHeader-1),"담당자별 상담 업무량","","section");
  ["담당자","업무 상담","진행 중","기한 경과","미배정","7일 내 입주 희망","입주 확인"].forEach((label,index) => put(library.utils.encode_cell({r:workloadHeader-1,c:index}),label,"","header"));
  summary.assignees.forEach((assignee,index) => [assignee.name || "미배정",assignee.workload,assignee.active,assignee.overdue,assignee.unassigned,assignee.weekMoveIns,assignee.complete].forEach((value,column) => put(library.utils.encode_cell({r:workloadHeader+index,c:column}),typeof value === "number" ? managementExportNumber(value) : value)));
  put("I"+(workloadHeader-1),"진행 단계별 상담","","section"); put("I"+workloadHeader,"진행 단계","","header"); put("J"+workloadHeader,"상담 수","","header");
  summary.stages.forEach((entry,index) => { put("I"+(index+workloadHeader+1),typeof STAGES !== "undefined" ? STAGES[entry.stage]?.ko || entry.stage : entry.stage);put("J"+(index+workloadHeader+1),managementExportNumber(entry.count)); });
  overview["!ref"] = "A1:J" + Math.max(workloadHeader+2,summary.assignees.length+workloadHeader,summary.stages.length+workloadHeader);
  overview["!cols"] = [27,19,18,25,25,22,18,3,25,15].map(wch => ({wch}));
  overview["!rows"] = Array.from({length:Number(overview["!ref"].match(/\d+$/)[0])},(_,index) => ({hpt:index===1?25:index===9||index===workloadHeader-1?27:22}));
  filters.forEach(([,value],index) => { overview["!rows"][23+index].hpt = Math.min(409,Math.max(22,Math.ceil(Array.from(value).reduce((length,char)=>length+(char.codePointAt(0)>255?2:1),0)/23)*13+8)); });
  overview.managementView = {freezeRows:0,freezeColumns:0};
  library.utils.book_append_sheet(workbook,overview,"운영요약");

  const caseHeaders = ["상담번호","별칭","담당자","우선순위","진행 단계","접수일","처리 기한","입주 희망일","방문 예정일","최근 활동일","경과일","무활동일","기한 경과(1/0)","미배정(1/0)","보완 요청 항목 수","미해결 사후관리 수","진행 중 기관 연계 수","다음 할 일","다음 기한","거주 인원","월 예산","근무 권역","근무 시작","근무 종료","선택 주택","선택 통근편","보증금","월세","관리비·공과금","월 통근비","월 총비용","주거·왕복편 확인(1/0)","연락 이메일","상담 화면","확정 보증금 한도","확정 편도 운행 한도(분·대기 별도)"];
  const caseRows = profiles.map(profile => {
    const record = profile.record;
    const placement = managementExportPlacement(record,data);
    const priority = {high:"높음",normal:"보통",low:"낮음"}[profile.priority] || "보통";
    const stage = typeof STAGES !== "undefined" ? STAGES[record.stage]?.ko || record.stage : record.stage;
    const confirmedLimit = (key,format = MANAGEMENT_EXPORT_FORMATS.integer) => managementExportNumber(Number.isSafeInteger(record[key]) && record[key] >= 0 ? record[key] : null,format);
    return [record.id,record.alias,profile.assignee || "미배정",priority,stage,managementExportDate(profile.createdDate),managementExportDate(record.due),managementExportDate(record.moveIn),managementExportDate(record.visitDate),managementExportDate(profile.lastActivityDate),managementExportNumber(profile.ageDays),managementExportNumber(profile.idleDays),managementExportNumber(Number(profile.overdue)),managementExportNumber(Number(profile.unassigned)),managementExportNumber(profile.docMissing),managementExportNumber(profile.aftercareOpen),managementExportNumber(profile.openReferrals),record.nextAction || profile.nextTaskLabel,managementExportDate(profile.nextTaskDate),managementExportNumber(record.people),managementExportNumber(record.budget,MANAGEMENT_EXPORT_FORMATS.money),typeof WORK_AREAS !== "undefined" ? WORK_AREAS[record.area]?.ko || record.area : record.area,managementExportTime(record.workFrom),managementExportTime(record.workTo),placement.homeName,placement.routeName,...[placement.deposit,placement.rent,placement.bills,placement.travel,placement.total].map(value => managementExportNumber(value,MANAGEMENT_EXPORT_FORMATS.money)),managementExportNumber(Number(placement.confirmed)),record.contactEmail,managementExportLink(`/staff/cases/${encodeURIComponent(record.id)}/${typeof currentCaseStep === "function" ? currentCaseStep(record) : "info"}`,options),confirmedLimit("depositBudget",MANAGEMENT_EXPORT_FORMATS.money),confirmedLimit("maxCommuteMinutes")];
  });
  managementExportSheet(library,workbook,"상담관리",caseHeaders,caseRows,[18,22,20,13,22,16,16,16,16,16,12,12,16,14,17,19,20,55,16,12,20,25,14,14,34,32,20,20,20,20,20,23,34,20,24,40]);

  const byId = new Map(profiles.map(profile => [profile.id,profile]));
  const taskTypes = {deadline:"처리 기한",intake:"접수 확인",documents:"서류 보완",visit:"현장 방문",movein:"입주 준비",referral:"기관 재연락",contact:"신청자 후속 확인",aftercare:"입주 후 요청",action:"담당자 할 일"};
  const taskRows = summary.tasks.map(task => {
    const profile = byId.get(task.caseId);
    return [task.caseId,profile?.record.alias,profile?.assignee || "미배정",{high:"높음",normal:"보통",low:"낮음"}[profile?.priority] || "보통",taskTypes[task.type] || task.type,task.label,managementExportDate(task.dueDate),task.overdue?"기한 경과":task.dueDate===today?"오늘":task.dueDate?"예정":"날짜 미정",managementExportNumber(Number(task.overdue)),task.id,managementExportLink(task.route,options)];
  });
  managementExportSheet(library,workbook,"할일목록",["상담번호","별칭","담당자","우선순위","할 일 구분","할 일","기한","기준일 현재","기한 경과(1/0)","할 일 ID","상담 화면"],taskRows,[18,22,20,13,20,65,16,18,18,42,20]);

  const referralStatus = {planned:"연계 준비",contacted:"연락 완료·회신 대기",in_progress:"지원 진행",resolved:"연계 완료",unavailable:"이용 불가"};
  const referralRows = profiles.flatMap(profile => (Array.isArray(profile.record.referrals)?profile.record.referrals:[]).filter(entry => entry && typeof entry.id === "string").map(entry => {
    const history = Array.isArray(entry.history)?entry.history:[];
    const last = history.at(-1);
    const open = !["resolved","unavailable"].includes(entry.status);
    const nextDate = typeof managementDate === "function" ? managementDate(entry.nextContactDate) : entry.nextContactDate;
    return [profile.id,profile.record.alias,profile.assignee || "미배정",entry.id,entry.organization,entry.phone,entry.serviceId,referralStatus[entry.status] || entry.status,entry.contactPerson,managementExportDate(entry.nextContactDate),managementExportNumber(Number(open)),managementExportNumber(Number(open && !!nextDate && nextDate<today)),entry.note,managementExportDate(entry.createdAt,true),managementExportDate(entry.updatedAt,true),managementExportNumber(history.length),managementExportDate(last?.at,true),last?.actor,last?.note,managementExportLink(`/staff/cases/${encodeURIComponent(profile.id)}/${typeof currentCaseStep === "function" ? currentCaseStep(profile.record) : "info"}?referral=${encodeURIComponent(entry.id)}`,options)];
  }));
  managementExportSheet(library,workbook,"기관연계",["상담번호","별칭","상담 담당자","기관 연계 ID","기관명","전화번호","안내 서비스 ID","담당자 기록 상태","기관 담당자","다음 연락일","진행 중(1/0)","재연락 기한 경과(1/0)","현재 메모","등록 시각(KST)","수정 시각(KST)","변경 이력 수","최근 이력 시각(KST)","최근 기록자","최근 이력 메모","상담 화면"],referralRows,[18,22,20,39,38,23,30,28,22,16,18,26,65,25,25,17,25,28,65,20]);

  const analysisRows = profiles.flatMap(profile => {
    const analysis = profile.record.intakeAnalysis;
    if (!analysis || typeof analysis !== "object" || !analysis.result || typeof analysis.result !== "object") return [];
    const facts = analysis.result.facts || {};
    const fact = key => facts[key] && typeof facts[key] === "object" ? facts[key].value : facts[key];
    const numericFact = key => { const value = fact(key); return managementExportNumber(Number.isSafeInteger(value) && value >= 0 ? value : null,key === "budgetMonthly" || key === "depositBudget" ? MANAGEMENT_EXPORT_FORMATS.money : MANAGEMENT_EXPORT_FORMATS.integer); };
    const quotes = Object.entries(facts).flatMap(([key,value]) => value && typeof value === "object" && typeof value.evidence === "string" && value.evidence ? [`${key}: ${value.evidence}`] : []).join("\n");
    const needs = (Array.isArray(analysis.result.needs)?analysis.result.needs:[]).map(item => [item.category,item.detail].filter(Boolean).join(": ")).join("\n");
    const needQuotes = (Array.isArray(analysis.result.needs)?analysis.result.needs:[]).map(item => item.evidence).filter(value => typeof value === "string" && value).join("\n");
    const questions = (Array.isArray(analysis.result.questions)?analysis.result.questions:[]).filter(value => typeof value === "string").join("\n");
    const reviewed = Boolean(analysis.reviewedAt && Number.isFinite(Date.parse(analysis.reviewedAt)));
    return [[profile.id,profile.record.alias,reviewed?"담당자 확인":"AI 추출 초안·미확인",analysis.result.summary,numericFact("budgetMonthly"),numericFact("depositBudget"),numericFact("people"),numericFact("maxCommuteMinutes"),managementExportTime(fact("workFrom")),managementExportTime(fact("workTo")),managementExportDate(fact("moveIn")),managementExportDate(fact("moveOut")),managementExportNumber(analysis.result.calculated?.shiftSpanMinutes),managementExportNumber(managementDays(today,fact("moveIn"))),quotes,needs,needQuotes,questions,analysis.sourceText,managementExportDate(analysis.createdAt,true),managementExportDate(analysis.reviewedAt,true),analysis.reviewedBy,analysis.provider,analysis.model,analysis.id]];
  });
  if (analysisRows.length) managementExportSheet(library,workbook,"상담분석",["상담번호","별칭","분석 확인 상태","분석 요약","추출 월 예산","추출 보증금 예산","추출 거주 인원","추출 최대 통근(분)","추출 근무 시작","추출 근무 종료","추출 입주 희망일","추출 거주 종료일","근무 시각 간격(분)","입주 희망일까지(일)","수치·조건의 원문 근거","상담에서 읽은 필요","필요 사항의 원문 근거","추가 확인 질문","분석한 상담 원문","분석 시각(KST)","담당자 확인 시각(KST)","확인 담당자","분석 제공자","분석 모델","분석 ID"],analysisRows,[18,22,26,65,22,22,18,23,20,20,21,21,24,25,75,65,75,70,90,25,27,24,20,35,40]);
  if (summary.pendingAnalyses !== undefined || summary.confirmedAnalyses !== undefined) {
    put("A27","AI 추출 초안·미확인"); put("B27",managementExportNumber(summary.pendingAnalyses));
    put("A28","담당자 확인 분석"); put("B28",managementExportNumber(summary.confirmedAnalyses));
  }
  if (analysisRows.length) put("A9","추출값은 실제 상담 예산·조건과 구분한 기록입니다.","","note");

  const residenceLabels = {staying:"거주 유지","moved-out":"퇴거",unconfirmed:"미확인"};
  const returnLabels = {available:"이용 가능",limited:"일부 가능",unavailable:"이용 불가",unconfirmed:"미확인"};
  const followUpRows = profiles.flatMap(({ id, record }) => {
    const followUp = record.moveFollowUp;
    if (!followUp || !followUp.checkedOn) return [];
    const amount = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
    const housing = amount(followUp.housingCost);
    const commute = amount(followUp.commuteCost);
    const total = housing === null || commute === null ? null : amount(housing + commute);
    return [[id, managementExportDate(followUp.checkedOn), managementExportDate(followUp.movedInOn),
      residenceLabels[followUp.residence] || residenceLabels.unconfirmed,
      returnLabels[followUp.returnTrip] || returnLabels.unconfirmed,
      ...[housing, commute, total].map(value => managementExportNumber(value, MANAGEMENT_EXPORT_FORMATS.money))]];
  });
  if (followUpRows.length) {
    managementExportSheet(library, workbook, "입주 후 확인",
      ["상담번호", "확인일", "실제 입주일", "거주 상태", "귀가편", "월 주거비", "월 통근비", "월 합계"],
      followUpRows, [18, 16, 16, 18, 18, 20, 20, 20]);
  }
  return workbook;
}

function managementExportXml(value) { return String(value).replace(/[&<>"']/g,char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[char]); }

function managementExportStylesXml() {
  const formats = [MANAGEMENT_EXPORT_FORMATS.integer,MANAGEMENT_EXPORT_FORMATS.money,MANAGEMENT_EXPORT_FORMATS.date,MANAGEMENT_EXPORT_FORMATS.datetime,MANAGEMENT_EXPORT_FORMATS.percent,MANAGEMENT_EXPORT_FORMATS.decimal,MANAGEMENT_EXPORT_FORMATS.time];
  const font = (size,color,extra="") => `<font><sz val="${size}"/><color rgb="FF${color}"/><name val="Arial"/><family val="2"/>${extra}</font>`;
  const xf = (numFmtId=0,fontId=0,fillId=0,align="left",wrap=false) => `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyNumberFormat="1"><alignment horizontal="${align}" vertical="center"${wrap?' wrapText="1"':""}/></xf>`;
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="7">' + formats.map((format,index)=>`<numFmt numFmtId="${164+index}" formatCode="${managementExportXml(format)}"/>`).join("") + '</numFmts><fonts count="6">' + font(10,"203850") + font(10,"FFFFFF","<b/>") + font(14,"173D67","<b/>") + font(10,"315F89","<b/>") + font(9,"61748A","<i/>") + font(10,"2059A4","<u/>") + '</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF214E7C"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDF3FA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="14">' + [xf(),xf(164,0,0,"right"),xf(165,0,0,"right"),xf(166,0,0,"right"),xf(167,0,0,"right"),xf(168,0,0,"right"),xf(169,0,0,"right"),xf(0,1,2,"center",true),xf(0,2),xf(0,3,3),xf(0,4),xf(0,5),xf(170,0,0,"right"),xf(0,0,0,"left",true)].join("") + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>';
}

function managementExportStyleIndex(cell) {
  if (cell?.managementRole === "header") return 7;
  if (cell?.managementRole === "title") return 8;
  if (cell?.managementRole === "section") return 9;
  if (cell?.managementRole === "note") return 10;
  if (cell?.managementRole === "wrap") return 13;
  if (cell?.l) return 11;
  if (cell?.t === "n") {
    return ({[MANAGEMENT_EXPORT_FORMATS.money]:2,[MANAGEMENT_EXPORT_FORMATS.date]:3,[MANAGEMENT_EXPORT_FORMATS.datetime]:4,[MANAGEMENT_EXPORT_FORMATS.percent]:5,[MANAGEMENT_EXPORT_FORMATS.decimal]:6,[MANAGEMENT_EXPORT_FORMATS.time]:12})[cell.z] || 1;
  }
  return 0;
}

function managementWorkbookBytes(workbook, library = window.XLSX) {
  if (!library?.write || !library.CFB?.utils?.cfb_add) throw new Error("관리 엑셀의 서식 도구를 불러오지 못했습니다.");
  const bytes = new Uint8Array(library.write(workbook,{bookType:"xlsx",type:"array",compression:true}));
  const zip = library.CFB.read(bytes,{type:"array"});
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  library.CFB.utils.cfb_add(zip,"/xl/styles.xml",encoder.encode(managementExportStylesXml()));
  workbook.SheetNames.forEach((name,index) => {
    const path = `/xl/worksheets/sheet${index+1}.xml`;
    const entry = library.CFB.find(zip,path);
    if (!entry?.content) throw new Error("관리 엑셀의 시트 구성을 확인해 주세요.");
    const sheet = workbook.Sheets[name];
    let xml = decoder.decode(entry.content);
    const view = sheet.managementView || {freezeRows:0,freezeColumns:0};
    const x = view.freezeColumns || 0;
    const y = view.freezeRows || 0;
    const pane = x || y ? `<pane${x?` xSplit="${x}"`:""}${y?` ySplit="${y}"`:""} topLeftCell="${library.utils.encode_cell({r:y,c:x})}" activePane="${x&&y?'bottomRight':x?'topRight':'bottomLeft'}" state="frozen"/><selection pane="${x&&y?'bottomRight':x?'topRight':'bottomLeft'}" activeCell="${library.utils.encode_cell({r:y,c:x})}" sqref="${library.utils.encode_cell({r:y,c:x})}"/>` : '<selection activeCell="A1" sqref="A1"/>';
    const views = `<sheetViews><sheetView workbookViewId="0" showGridLines="0">${pane}</sheetView></sheetViews>`;
    xml = /<sheetViews\b/.test(xml) ? xml.replace(/<sheetViews\b[\s\S]*?<\/sheetViews>/,views) : xml.replace(/(<dimension\b[^>]*\/?>)/,"$1"+views);
    xml = xml.replace(/<c\b([^>]*?)>/g,(match,attributes) => {
      const address = attributes.match(/\br="([^"]+)"/)?.[1];
      if (!address) return match;
      const selfClosing = /\/\s*$/.test(attributes);
      const cleaned = attributes.replace(/\s+s="\d+"/g,"").replace(/\/\s*$/,"");
      return `<c${cleaned} s="${managementExportStyleIndex(sheet[address])}"${selfClosing?"/":""}>`;
    });
    library.CFB.utils.cfb_add(zip,path,encoder.encode(xml));
  });
  return new Uint8Array(library.CFB.write(zip,{type:"array",fileType:"zip",compression:true}));
}

async function downloadManagementWorkbook(records, data, button, options = {}) {
  const run = async () => {
    const library = typeof loadCaseXlsx === "function" ? await loadCaseXlsx() : window.XLSX;
    const workbook = createManagementWorkbook(records,data,library,options);
    const bytes = managementWorkbookBytes(workbook,library);
    const today = typeof managementValidDate === "function" && managementValidDate(options.today) ? options.today : managementToday();
    const scope = ({selected:"선택",all:"전체",current:"현재필터"})[options.scope] || "현재필터";
    if (typeof caseExportDownload !== "function") throw new Error("엑셀 다운로드 도구를 불러오지 못했습니다.");
    caseExportDownload(bytes,`도토리_운영관리_${scope}_${today}.xlsx`,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return bytes;
  };
  return typeof withCaseExportButton === "function" ? withCaseExportButton(button,"관리 엑셀 만드는 중…",run) : run();
}
