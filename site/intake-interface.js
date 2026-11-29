const INTAKE_DRAFT_KEY = "dortory-intake-draft-v1";
const INTAKE_DRAFT_FIELDS = [
  "alias", "locale", "contactEmail", "moveIn", "moveOut", "people", "budget",
  "area", "workFrom", "workTo", "notes", "workplaceId", "workplaceName", "workplaceAddress", "workplaceLon", "workplaceLat",
];
const intakeExperiences = new WeakMap();

function intakeRouteContext() {
  const params = new URLSearchParams(location.hash.split("?")[1] || "");
  return JSON.stringify(["area", "workplaceId", "workplace", "workLon", "workLat"].map((name) => params.get(name) || ""));
}

function intakeDraftValues(form) {
  return Object.fromEntries(INTAKE_DRAFT_FIELDS.map((name) => [name, form.elements.namedItem(name)?.value ?? ""]));
}

function clearIntakeDraft() {
  try { sessionStorage.removeItem(INTAKE_DRAFT_KEY); } catch {}
  const form = document.getElementById("apply-form");
  const experience = form && intakeExperiences.get(form);
  if (experience) {
    experience.submitted = true;
    experience.saved.textContent = "";
  }
}

function persistIntakeDraft(form = document.getElementById("apply-form")) {
  const experience = form && intakeExperiences.get(form);
  if (!experience || experience.submitted) return;
  try {
    sessionStorage.setItem(INTAKE_DRAFT_KEY, JSON.stringify({
      version: 1, step: experience.step, values: intakeDraftValues(form), requestId: form.dataset.requestId || "", routeContext: intakeRouteContext(),
    }));
    experience.saved.textContent = label("이 탭에 임시 저장됨", "Đã lưu tạm trong tab này");
  } catch {
    experience.saved.textContent = "";
  }
}

function restoreIntakeDraft(form) {
  let draft;
  try { draft = JSON.parse(sessionStorage.getItem(INTAKE_DRAFT_KEY) || "null"); } catch { return null; }
  if (draft?.version !== 1 || !draft.values || typeof draft.values !== "object") return null;
  const routeArea = new URLSearchParams(location.hash.split("?")[1] || "").get("area");
  const routeWorkplace = new URLSearchParams(location.hash.split("?")[1] || "");
  const routeChanged = draft.routeContext !== intakeRouteContext();
  for (const name of INTAKE_DRAFT_FIELDS) {
    const control = form.elements.namedItem(name);
    const value = draft.values[name];
    if (!control || typeof value !== "string" || (name === "area" && routeArea && routeChanged)) continue;
    if (name.startsWith("workplace") && routeChanged && (routeWorkplace.has("workplaceId") || routeWorkplace.has("workplace")
      || routeWorkplace.has("workLon") || (routeArea && draft.values.area !== routeArea))) continue;
    if (control instanceof HTMLSelectElement && ![...control.options].some((option) => option.value === value)) continue;
    control.value = value;
  }
  const sameFields = INTAKE_DRAFT_FIELDS.every((name) => form.elements.namedItem(name)?.value === draft.values[name]);
  if (sameFields && typeof draft.requestId === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(draft.requestId)) {
    form.dataset.requestId = draft.requestId;
  }
  return draft;
}

function intakeValidationIssue(form, section) {
  const names = [
    ["area", "workplaceName", "workplaceAddress", "workFrom", "workTo", "notes"],
    ["moveIn", "moveOut", "people", "budget"],
    ["alias", "locale", "contactEmail"],
    ["consent"],
  ][section];
  for (const name of names) {
    const control = form.elements.namedItem(name);
    if (!control || control.disabled || control.validity.valid) continue;
    if (control.validity.valueMissing) return {
      control,
      message: name === "consent"
        ? label("입력한 정보로 상담 신청에 동의해 주세요.", "Hãy đồng ý đăng ký bằng thông tin đã nhập.")
        : label("이 항목을 입력해 주세요.", "Hãy điền mục này."),
    };
    if (name === "contactEmail") return { control, message: label("이메일 주소를 확인해 주세요.", "Hãy kiểm tra địa chỉ email.") };
    if (name === "people") return { control, message: label("거주 인원은 본인을 포함해 1~12명으로 입력해 주세요.", "Nhập từ 1 đến 12 người, bao gồm bạn.") };
    if (name === "budget") return { control, message: label("월 예산을 1~10,000,000원 사이의 정수로 입력해 주세요.", "Nhập ngân sách từ 1 đến 10.000.000 won, bằng số nguyên.") };
    return { control, message: label("입력값을 확인해 주세요.", "Hãy kiểm tra thông tin đã nhập.") };
  }
  if (section === 0 && form.elements.workFrom.value === form.elements.workTo.value) return {
    control: form.elements.workTo,
    message: label("근무 종료 시각을 시작 시각과 다르게 입력해 주세요.", "Giờ kết thúc phải khác giờ bắt đầu."),
  };
  if (section === 1 && form.elements.moveIn.value >= form.elements.moveOut.value) return {
    control: form.elements.moveOut,
    message: label("거주 종료일을 입주일보다 뒤로 선택해 주세요.", "Chọn ngày rời đi sau ngày vào ở."),
  };
  if (section === 2 && !form.elements.alias.value.trim()) return {
    control: form.elements.alias,
    message: label("상담에서 사용할 별칭을 입력해 주세요.", "Nhập tên dùng khi tư vấn."),
  };
  return null;
}

function intakeReviewGroups(form) {
  const value = (name) => form.elements.namedItem(name)?.value || "";
  const optionText = (name) => form.elements.namedItem(name)?.selectedOptions?.[0]?.textContent || value(name);
  const missing = label("입력 전", "Chưa nhập");
  const schedule = value("workFrom") && value("workTo")
    ? value("workFrom") + "–" + value("workTo") + (value("workTo") < value("workFrom") ? " " + label("(다음 날)", "(ngày hôm sau)") : "") : missing;
  return [
    {
      title: label("근무 조건", "Ca làm"),
      rows: [
        [label("근무지", "Nơi làm việc"), optionText("area") || missing],
        ...(value("workplaceName") ? [[label("사업장", "Cơ sở làm việc"), value("workplaceName")]] : []),
        ...(value("workplaceAddress") ? [[label("사업장 주소", "Địa chỉ nơi làm việc"), value("workplaceAddress")]] : []),
        [label("근무 시간", "Giờ làm việc"), schedule],
        [label("전달할 내용", "Lời nhắn"), value("notes") || label("없음", "Không có")],
      ],
    },
    {
      title: label("주거 조건", "Nhu cầu chỗ ở"),
      rows: [
        [label("입주 기간", "Thời gian ở"), value("moveIn") && value("moveOut") ? displayDate(value("moveIn"), { year: "numeric" }) + " – " + displayDate(value("moveOut"), { year: "numeric" }) : missing],
        [label("함께 거주할 인원", "Số người ở"), value("people") ? value("people") + label("명 (본인 포함)", " người (gồm bạn)") : missing],
        [label("주거·통근 월 예산", "Ngân sách nhà ở và đi lại"), value("budget") ? money(Number(value("budget"))) : missing],
      ],
    },
    {
      title: label("상담 방법", "Cách tư vấn"),
      rows: [
        [label("이용자 별칭", "Tên giả"), value("alias") || missing],
        [label("안내받을 언어", "Ngôn ngữ tư vấn"), optionText("locale") || missing],
        [label("접수 안내 이메일", "Email nhận thông báo"), value("contactEmail") || missing],
      ],
    },
  ];
}

function initIntakeExperience() {
  const form = document.getElementById("apply-form");
  if (!form || form.dataset.staff === "true") return;
  const existing = intakeExperiences.get(form);
  if (existing) {
    existing.refresh();
    return;
  }
  const fieldsets = [...form.querySelectorAll(":scope > fieldset")];
  if (fieldsets.length !== 3) return;
  const privacy = form.querySelector(":scope > p.subtle");
  const consent = form.querySelector(":scope > .checkbox-line");
  const error = form.querySelector("[data-error]");
  const submit = form.querySelector('button[type="submit"]');
  if (!consent || !error || !submit) return;

  const draft = restoreIntakeDraft(form);
  const sections = [fieldsets[2], fieldsets[1], fieldsets[0]];
  const names = [
    label("근무 조건", "Ca làm"),
    label("주거 조건", "Chỗ ở"),
    label("상담 방법", "Liên hệ"),
    label("신청 내용 확인", "Kiểm tra yêu cầu"),
  ];
  const progress = document.createElement("nav");
  progress.className = "intake-progress";
  progress.setAttribute("aria-label", label("상담 신청 단계", "Các bước đăng ký tư vấn"));
  progress.innerHTML = "<ol>" + names.map((name, index) =>
    '<li><button type="button" data-intake-step="' + index + '"><span class="intake-step-number" aria-hidden="true">' +
      (index+1) + "</span><span>" + escapeHtml(name) + "</span></button></li>").join("") + "</ol>";

  const saved = document.createElement("p");
  saved.className = "intake-save-status";
  saved.setAttribute("role", "status");
  const review = document.createElement("section");
  review.className = "intake-review";
  review.setAttribute("aria-label", label("신청 내용 확인", "Kiểm tra yêu cầu"));
  const reviewContent = document.createElement("div");
  reviewContent.className = "intake-review-content";
  review.append(reviewContent);
  const notesField = form.elements.notes.closest(".field");
  const notesLabel = notesField.querySelector("label");
  const notesPanel = document.createElement("details");
  notesPanel.className = "intake-notes field-full";
  notesPanel.open = Boolean(form.elements.notes.value.trim());
  const notesSummary = document.createElement("summary");
  notesSummary.textContent = notesLabel.textContent;
  notesLabel.classList.add("sr-only");
  notesField.before(notesPanel);
  notesPanel.append(notesSummary, notesField);
  if (privacy) {
    privacy.id = "intake-notes-help";
    privacy.classList.add("intake-field-help");
    notesField.append(privacy);
    form.elements.notes.setAttribute("aria-describedby", privacy.id);
  }
  review.append(consent);
  const controls = document.createElement("div");
  controls.className = "intake-controls";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "button button-soft intake-back";
  back.textContent = label("이전", "Quay lại");
  const next = document.createElement("button");
  next.type = "button";
  next.className = "button intake-next";
  controls.append(back, saved, next, submit);
  form.prepend(progress);
  sections.forEach((section) => {
    section.classList.add("intake-stage");
    section.querySelector("legend")?.classList.add("sr-only");
    form.append(section);
  });
  form.append(review, error, controls);
  form.classList.add("intake-enhanced");
  form.noValidate = true;
  const experience = {
    step: Number.isInteger(draft?.step) && draft.step >= 0 && draft.step <= 3 ? draft.step : 0,
    submitted: false, saved, returnToReview: false,
  };
  intakeExperiences.set(form, experience);

  const budgetField = form.elements.budget.closest(".field");
  const budgetHelp = document.createElement("p");
  budgetHelp.id = "intake-budget-help";
  budgetHelp.className = "intake-field-help";
  budgetHelp.textContent = label("월세·관리비·통근비를 합한 예산입니다. 보증금은 별도로 확인합니다.", "Ngân sách gồm tiền thuê, phí quản lý và đi lại. Tiền đặt cọc được kiểm tra riêng.");
  budgetField.append(budgetHelp);
  form.elements.budget.setAttribute("aria-describedby", budgetHelp.id);
  budgetField.querySelector("label").textContent = label("주거·통근 월 예산 (원)", "Ngân sách nhà ở và đi lại (won)");

  const shiftHelp = document.createElement("p");
  shiftHelp.className = "intake-field-help intake-shift-help";
  shiftHelp.id = "intake-shift-help";
  sections[0].append(shiftHelp);
  form.elements.workTo.setAttribute("aria-describedby", shiftHelp.id);
  const duration = document.createElement("p");
  duration.className = "intake-field-help intake-duration";
  sections[1].append(duration);

  function refreshHints() {
    const start = form.elements.workFrom.value;
    const finish = form.elements.workTo.value;
    shiftHelp.textContent = start && finish && finish < start
      ? label("종료 시각은 다음 날 기준으로 연결합니다.", "Giờ kết thúc được tính vào ngày hôm sau.") : "";
    const from = form.elements.moveIn.value;
    const to = form.elements.moveOut.value;
    const days = from && to ? (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z"))/86400000 : 0;
    duration.textContent = days > 0
      ? label("예정 거주 기간", "Thời gian dự kiến") + " " + days + label("일", " ngày") : "";
  }

  function refreshReview() {
    reviewContent.innerHTML = intakeReviewGroups(form).map((group, index) =>
        '<section class="intake-review-group"><div class="intake-review-heading"><h2>' +
        escapeHtml(group.title) + '</h2><button type="button" class="text-button" data-intake-edit="' + index +
        '" aria-label="' + escapeHtml(group.title + " " + label("수정", "Sửa")) + '">' +
        label("수정", "Sửa") + "</button></div><dl>" +
        group.rows.map(([title, content]) => "<div><dt>" + escapeHtml(title) + "</dt><dd>" +
          escapeHtml(content) + "</dd></div>").join("") + "</dl></section>").join("");
  }

  function showStep(index, focus = false) {
    experience.step = index;
    form.dataset.intakeStep = index;
    sections.forEach((section, step) => { section.hidden = step !== index; });
    review.hidden = index !== 3;
    [...progress.querySelectorAll("button")].forEach((button, step) => {
      button.toggleAttribute("aria-current", step === index);
      if (step === index) button.setAttribute("aria-current", "step");
      button.classList.toggle("is-complete", step < index);
    });
    back.hidden = index === 0;
    next.hidden = index === 3;
    submit.hidden = index !== 3;
    next.textContent = experience.returnToReview
      ? label("확인으로 돌아가기", "Trở lại xác nhận")
      : label("다음", "Tiếp tục");
    error.textContent = "";
    refreshHints();
    if (index === 3) refreshReview();
    if (focus) {
      progress.querySelector('[aria-current="step"]').focus({ preventScroll: true });
      form.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
  }

  function displayIssue(issue, section) {
    showStep(section);
    const details = issue.control.closest("details");
    if (details) details.open = true;
    if (issue.control.id) formError(form, issue.message, issue.control.name);
    else {
      error.textContent = issue.message;
      issue.control.setAttribute("aria-invalid", "true");
      issue.control.focus();
    }
  }

  function advance() {
    const issue = intakeValidationIssue(form, experience.step);
    if (issue) return displayIssue(issue, experience.step);
    showStep(experience.returnToReview ? 3 : experience.step+1, true);
    experience.returnToReview = false;
    persistIntakeDraft(form);
  }

  next.addEventListener("click", advance);
  back.addEventListener("click", () => {
    experience.returnToReview = false;
    showStep(Math.max(0, experience.step-1), true);
    persistIntakeDraft(form);
  });
  progress.addEventListener("click", (event) => {
    const button = event.target.closest("[data-intake-step]");
    if (!button) return;
    const target = Number(button.dataset.intakeStep);
    if (target > experience.step) {
      for (let step = 0; step < target; step++) {
        const issue = intakeValidationIssue(form, step);
        if (issue) return displayIssue(issue, step);
      }
    }
    experience.returnToReview = false;
    showStep(target, true);
    persistIntakeDraft(form);
  });
  review.addEventListener("click", (event) => {
    const button = event.target.closest("[data-intake-edit]");
    if (!button) return;
    experience.returnToReview = true;
    showStep(Number(button.dataset.intakeEdit), true);
  });
  const changed = (event) => {
    if (!experience.submitted) {
      if (INTAKE_DRAFT_FIELDS.includes(event.target.name)) delete form.dataset.requestId;
      refreshHints();
      persistIntakeDraft(form);
    }
  };
  form.addEventListener("input", changed);
  form.addEventListener("change", changed);
  form.addEventListener("submit", (event) => {
    if (experience.step !== 3) {
      event.preventDefault();
      event.stopPropagation();
      advance();
      return;
    }
    for (let section = 0; section < 4; section++) {
      const issue = intakeValidationIssue(form, section);
      if (issue) {
        event.preventDefault();
        event.stopPropagation();
        displayIssue(issue, section);
        return;
      }
    }
    persistIntakeDraft(form);
  }, true);
  experience.refresh = () => {
    refreshHints();
    if (experience.step === 3) refreshReview();
  };
  showStep(experience.step);
  if (draft) saved.textContent = label("이전 입력을 불러왔습니다", "Đã khôi phục thông tin đã nhập");
  if (typeof syncApplicationMap === "function") syncApplicationMap(form);
}
