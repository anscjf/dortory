const HOUSING_STAY_FIELDS = [
  ["minStayDays", "resourceTermsMinStay", "최소 계약 기간(일)"],
  ["maxStayDays", "resourceTermsMaxStay", "최대 계약 기간(일)"],
];
const HOUSING_BUILDING_TYPES = { apartment: "공동주택", house: "단독주택", dorm: "기숙사" };

const HOUSING_LIVING_FIELDS = [
  ["family", "resourceTermsFamily", "가족 동반 입주"],
  ["privateKitchen", "resourceTermsKitchen", "주방 단독 사용"],
  ["furnished", "resourceTermsFurnished", "가구 제공"],
  ["stepFree", "resourceTermsStepFree", "계단 없이 출입"],
  ["privateBathroom", "resourceTermsBathroom", "화장실 단독 사용"],
  ["cookingAnytime", "resourceTermsCookingHours", "시간 제한 없는 취사"],
  ["privateBedroom", "resourceTermsBedroom", "독립 침실"],
];

function housingTermsError(message, field) {
  const error = new Error(message);
  error.field = field;
  return error;
}

function normalizeHousingTerms(value) {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) {
    throw housingTermsError("주택의 체류·생활 조건 형식을 확인해 주세요.");
  }
  const terms = {};
  if (Object.hasOwn(value, "homeType") && value.homeType != null && value.homeType !== "") {
    if (!Object.hasOwn(HOUSING_BUILDING_TYPES, value.homeType)) {
      throw housingTermsError("주택 유형을 선택해 주세요.", "resourceTermsHomeType");
    }
    terms.homeType = value.homeType;
  }
  for (const [key, fieldName] of HOUSING_STAY_FIELDS) {
    const days = Object.hasOwn(value, key) ? value[key] : null;
    if (days == null) continue;
    if (!Number.isSafeInteger(days) || days < 1) {
      throw housingTermsError("계약 기간은 1일 이상인 정수로 입력해 주세요.", fieldName);
    }
    terms[key] = days;
  }
  if (terms.minStayDays > terms.maxStayDays) {
    throw housingTermsError("최대 계약 기간을 최소 계약 기간 이상으로 입력해 주세요.", "resourceTermsMaxStay");
  }
  for (const [key, fieldName] of HOUSING_LIVING_FIELDS) {
    const flag = Object.hasOwn(value, key) ? value[key] : null;
    if (flag == null) continue;
    if (typeof flag !== "boolean") {
      throw housingTermsError("생활 조건은 미확인, 가능, 불가 중 하나를 선택해 주세요.", fieldName);
    }
    terms[key] = flag;
  }
  return terms;
}

function readHousingTerms(values) {
  const terms = { homeType: values.resourceTermsHomeType };
  for (const [key, fieldName] of HOUSING_STAY_FIELDS) {
    const raw = values[fieldName];
    if (raw == null || (typeof raw === "string" && !raw.trim())) continue;
    if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) {
      throw housingTermsError("계약 기간은 1일 이상인 정수로 입력해 주세요.", fieldName);
    }
    terms[key] = Number(raw);
  }
  for (const [key, fieldName] of HOUSING_LIVING_FIELDS) {
    const raw = values[fieldName];
    if (raw == null || raw === "") continue;
    if (raw !== "yes" && raw !== "no") {
      throw housingTermsError("생활 조건은 미확인, 가능, 불가 중 하나를 선택해 주세요.", fieldName);
    }
    terms[key] = raw === "yes";
  }
  return normalizeHousingTerms(terms);
}

function renderHousingTermsFields(home) {
  let terms;
  try {
    terms = normalizeHousingTerms(home?.housingTerms);
  } catch {
    terms = {};
  }
  const status = { "": "미확인", yes: "가능", no: "불가" };
  return `<details class="offer-breakdown housing-terms-disclosure"${Object.keys(terms).length ? " open" : ""}>
    <summary>체류 기간·생활 조건</summary>
    <div class="form-grid">
      ${field("주택 유형", "resourceTermsHomeType", select("resourceTermsHomeType", {"":"미확인", ...HOUSING_BUILDING_TYPES}, terms.homeType || ""))}
      ${HOUSING_STAY_FIELDS.map(([key, fieldName, caption]) =>
        field(caption, fieldName, input(fieldName, "text", 'inputmode="numeric" maxlength="16"', terms[key] ?? ""))).join("")}
      ${HOUSING_LIVING_FIELDS.map(([key, fieldName, caption]) =>
        field(caption, fieldName, select(fieldName, status, terms[key] === true ? "yes" : terms[key] === false ? "no" : ""))).join("")}
    </div>
  </details>`;
}
