const RECEIPT_API = "https://api.resend.com/emails";
const RECEIPT_PORTAL = "https://finder-seocheon-housing.boldchord514.chatgpt.site/#/my-case";
const RECEIPT_LEASE_MS = 20000;
const RECEIPT_REPLAY_MS = 23 * 60 * 60 * 1000;

function normalizeEmail(value) {
  if (typeof value !== "string") return "";
  const email = value.trim();
  const parts = email.split("@");
  if (email.length > 254 || parts.length !== 2 || parts[0].length > 64
    || !/^[\w.!#$%&'*+/=?^{}|~\x60-]+$/.test(parts[0]) || /(^\.|\.$|\.\.)/.test(parts[0])
    || !/^(?=.{1,253}$)(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(parts[1])) return "";
  return parts[0] + "@" + parts[1].toLowerCase();
}

function mailIsConfigured(env) {
  return Boolean(env.GMAIL_SENDER || (env.RESEND_API_KEY?.trim() && normalizeEmail(env.DORTORY_MAIL_FROM)));
}

function receiptView(item, job, env) {
  if (!item.contactEmail) return null;
  if (job?.state === "sent") return { state: "sent", retryable: false };
  if (!mailIsConfigured(env)) return { state: "unavailable", retryable: false };
  if (!job) return { state: "queued", retryable: true };
  const now = Date.now();
  const unknown = ["sending", "unknown"].includes(job.state);
  const stale = now - job.attempted_at >= RECEIPT_LEASE_MS;
  const safelyRetryable = !unknown || (!env.GMAIL_SENDER && now - job.first_attempt_at < RECEIPT_REPLAY_MS);
  return { state: job.state === "sending" && stale ? "unknown" : job.state, retryable: stale && safelyRetryable };
}

async function findReceipt(db, item) {
  return db.prepare(`SELECT state, attempted_at, first_attempt_at
    FROM dortory_receipts WHERE case_id=? AND account_id=?`).bind(item.id, item.accountId).first();
}

const RECEIPT_TEXT = {
  ko: {
    intl: "ko-KR", subject: "주거 상담 신청 접수", intro: "도토리에 주거 상담 신청이 접수되었습니다.",
    caseId: "상담번호", receivedAt: "접수 일시(한국시간)",
    next: "담당자는 운영일 기준 2일 이내에 신청 내용을 확인할 예정입니다.", progress: "진행 상황 확인",
  },
  vi: {
    intl: "vi-VN", subject: "Đã nhận yêu cầu tư vấn nhà ở", intro: "Dortory đã nhận yêu cầu tư vấn nhà ở của bạn.",
    caseId: "Mã hồ sơ", receivedAt: "Thời gian tiếp nhận (giờ Hàn Quốc)",
    next: "Nhân viên dự kiến xem xét yêu cầu trong vòng 2 ngày làm việc của dịch vụ.", progress: "Xem tiến độ trong Hồ sơ của tôi",
  },
  en: {
    intl: "en-GB", subject: "Housing consultation request received", intro: "Dortory has received your housing consultation request.",
    caseId: "Case number", receivedAt: "Received (Korea time)",
    next: "A staff member is expected to review your request within 2 working days.", progress: "Check progress in My case",
  },
  id: {
    intl: "id-ID", subject: "Permohonan konsultasi tempat tinggal diterima", intro: "Dortory telah menerima permohonan konsultasi tempat tinggal Anda.",
    caseId: "Nomor permohonan", receivedAt: "Waktu penerimaan (waktu Korea)",
    next: "Petugas akan berupaya meninjau permohonan Anda dalam 2 hari kerja.", progress: "Lihat perkembangan permohonan saya",
  },
  tet: {
    intl: "en-GB", subject: "Pedidu konsultasaun kona-ba uma simu ona", intro: "Dortory simu ona ita-boot nia pedidu konsultasaun kona-ba uma.",
    caseId: "Númeru pedidu", receivedAt: "Data no oras simu nian (oras Koreia)",
    next: "Ekipa sei haka'as an atu haree ita-boot nia pedidu iha loron servisu 2 nia laran.", progress: "Haree progresu iha Ha'u nia pedidu",
  },
  ne: {
    intl: "ne-NP", subject: "आवास परामर्श अनुरोध प्राप्त भयो", intro: "Dortory ले तपाईंको आवास परामर्श अनुरोध प्राप्त गरेको छ।",
    caseId: "अनुरोध नम्बर", receivedAt: "प्राप्त मिति र समय (कोरियाली समय)",
    next: "कर्मचारीले सेवा सञ्चालन हुने २ दिनभित्र तपाईंको अनुरोध हेर्ने अपेक्षा गरिएको छ।", progress: "मेरो अनुरोधमा प्रगति हेर्नुहोस्",
  },
  fil: {
    intl: "fil-PH", subject: "Natanggap ang kahilingan para sa konsultasyon sa pabahay", intro: "Natanggap na ng Dortory ang iyong kahilingan para sa konsultasyon sa pabahay.",
    caseId: "Numero ng kahilingan", receivedAt: "Petsa at oras ng pagtanggap (oras sa Korea)",
    next: "Inaasahang susuriin ng kawani ang iyong kahilingan sa loob ng 2 araw ng trabaho.", progress: "Tingnan ang progreso sa Aking kahilingan",
  },
  th: {
    intl: "th-TH", subject: "ได้รับคำขอปรึกษาเรื่องที่พักแล้ว", intro: "Dortory ได้รับคำขอปรึกษาเรื่องที่พักของคุณแล้ว",
    caseId: "หมายเลขคำขอ", receivedAt: "วันและเวลาที่รับคำขอ (เวลาเกาหลี)",
    next: "เจ้าหน้าที่จะพยายามตรวจสอบคำขอของคุณภายใน 2 วันทำการของบริการ", progress: "ตรวจสอบความคืบหน้าในคำขอของฉัน",
  },
  zh: {
    intl: "zh-CN", subject: "已收到住房咨询申请", intro: "Dortory 已收到您的住房咨询申请。",
    caseId: "申请编号", receivedAt: "接收时间（韩国时间）",
    next: "工作人员预计将在2个服务工作日内查看申请。", progress: "在“我的申请”中查看进度",
  },
  km: {
    intl: "km-KH", subject: "បានទទួលសំណើប្រឹក្សាអំពីលំនៅឋាន", intro: "Dortory បានទទួលសំណើប្រឹក្សាអំពីលំនៅឋានរបស់អ្នកហើយ។",
    caseId: "លេខសំណើ", receivedAt: "កាលបរិច្ឆេទ និងពេលទទួល (ម៉ោងកូរ៉េ)",
    next: "បុគ្គលិកគ្រោងនឹងពិនិត្យសំណើរបស់អ្នកក្នុងរយៈពេល ២ ថ្ងៃធ្វើការរបស់សេវា។", progress: "មើលវឌ្ឍនភាពនៅក្នុងសំណើរបស់ខ្ញុំ",
  },
};

function receiptMessage(item, from, env = {}) {
  const locale = Object.hasOwn(RECEIPT_TEXT, item.locale) ? item.locale : "ko";
  const text = RECEIPT_TEXT[locale];
  const at = item.history?.find((event) => event.kind === "created")?.at;
  const received = at ? new Date(at) : null;
  const date = received && Number.isFinite(received.getTime()) && new Intl.DateTimeFormat(text.intl, {
    timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short",
  }).format(received);
  const brand = locale === "ko" ? "도토리" : "Dortory";
  const portal = env.DORTORY_SITE_ORIGIN ? env.DORTORY_SITE_ORIGIN + "/#/my-case" : RECEIPT_PORTAL;
  return {
    from: `${brand} <${from}>`,
    to: [item.contactEmail],
    subject: `[${brand}] ${text.subject} (${item.id})`,
    text: [text.intro, `${text.caseId}: ${item.id}`, date && `${text.receivedAt}: ${date}`,
      text.next, `${text.progress}: ${portal}`].filter(Boolean).join("\n\n"),
  };
}

async function deliverReceipt(item, env) {
  if (!item.contactEmail) return null;
  const db = env.DB;
  await db.prepare(`INSERT INTO dortory_receipts (case_id, account_id, state, attempted_at, first_attempt_at)
    VALUES (?, ?, 'queued', 0, 0) ON CONFLICT(case_id) DO NOTHING`).bind(item.id, item.accountId).run();
  const job = await findReceipt(db, item);
  const view = receiptView(item, job, env);
  if (!job || !view.retryable) return view;
  const now = Date.now();
  const priorAttemptUnconfirmed = ["sending", "unknown"].includes(job.state);
  const acquired = await db.prepare(`UPDATE dortory_receipts SET state='sending', attempted_at=?, first_attempt_at=?
    WHERE case_id=? AND account_id=? AND state=? AND attempted_at=?`)
    .bind(now, priorAttemptUnconfirmed ? job.first_attempt_at : now, item.id, item.accountId, job.state, job.attempted_at).run();
  if (!acquired.meta.changes) return receiptView(item, await findReceipt(db, item), env);

  let providerId = null;
  let state = "unknown";
  try {
    if (env.GMAIL_SENDER) {
      const result = await sendGmailReceipt(item, env);
      state = result.state; providerId = result.providerId ?? null;
      if (result.code) console.error(JSON.stringify({ service: "dortory", event: "mail.send", outcome: state, code: result.code }));
    } else {
    const response = await fetch(RECEIPT_API, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY.trim(),
        "Content-Type": "application/json",
        "Idempotency-Key": `dortory/receipt/${item.id}/${item.clientRequest}`,
      },
      body: JSON.stringify(receiptMessage(item, normalizeEmail(env.DORTORY_MAIL_FROM), env)),
      redirect: "manual",
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const payload = await response.json();
      if (typeof payload.id === "string" && payload.id) {
        providerId = payload.id;
        state = "sent";
      }
    } else {
      if (!priorAttemptUnconfirmed && response.status >= 400 && response.status < 500 && response.status !== 409) state = "failed";
      console.error("Dortory receipt provider HTTP", response.status);
    }
    }
  } catch {
    console.error("Dortory receipt provider could not confirm dispatch");
  }
  await db.prepare(`UPDATE dortory_receipts SET state=?, sent_at=?, provider_id=?
    WHERE case_id=? AND account_id=? AND state='sending' AND attempted_at=?`)
    .bind(state, providerId ? Date.now() : null, providerId, item.id, item.accountId, now).run();
  await recordAudit(env, { id: item.accountId, email: "" }, "mail.send", item.id, state === "sent" ? "success" : state, env.GMAIL_SENDER ? "gmail" : "resend");
  return receiptView(item, await findReceipt(db, item), env);
}

async function receiptForResponse(item, env, send) {
  if (!item.contactEmail) return null;
  try {
    env = await receiptRuntime(env);
    return send ? await deliverReceipt(item, env) : receiptView(item, await findReceipt(env.DB, item), env);
  } catch {
    console.error("Dortory receipt status could not be saved");
    return { state: "unknown", retryable: false };
  }
}
