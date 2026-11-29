// Chat stays in memory and outside #main so route changes never send case data
// or discard a conversation. Only typed messages, language and a public route
// are sent to the chat endpoint.
const DORTORY_CHAT_COPY = {
  ko: {
    name: "AI 도토리", open: "AI 도토리에게 물어보기",
    close: "대화 닫기", reset: "새 대화", checking: "연결 확인 중", claude: "Claude 연결됨", guide: "공식 자료 안내 모드", unavailable: "AI 연결 지연 · 자료 안내", unknown: "연결 상태 확인 필요",
    privacy: "AI 사용 시 직접 입력한 대화가 Anthropic으로 전송됩니다. 상담 기록은 자동 전송하지 않아요. 신분증 번호 등 민감한 정보는 입력하지 마세요.",
    memory: "대화는 이 화면에서만 유지돼요.", fallbackLocale: "", suggestions: "이런 내용을 물어보세요", question: "질문", placeholder: "무엇이 궁금하세요?", send: "질문 보내기", sending: "답변을 준비하고 있어요…", you: "나", sources: "참고한 공식 자료", source: "공식 자료", actions: "이어서 할 일", error: "답변을 받지 못했어요. 연결을 확인한 뒤 다시 보내주세요.", retry: "다시 보내기", login: "AI 대화를 이용하려면 구글 로그인이 필요해요. 입력한 질문은 이 화면에 남아 있어요.", loginAction: "구글로 로그인", limit: "질문은 1,200자까지 입력할 수 있어요.", returned: "답변이 도착했어요.", resetDone: "새 대화를 시작했어요.",
    rateLimit: "AI 이용 한도에 도달했어요. 잠시 기다린 뒤 다시 보내주세요. 입력한 질문은 그대로 남아 있어요.", responseLanguage: "답변 언어:",
    prompts: ["집은 어떻게 찾나요?", "퇴근 후 통근편을 확인하고 싶어요", "주거 상담은 어떻게 신청하나요?", "서천 생활 지원은 어디서 찾나요?"]
  },
  vi: {
    name: "AI dortory", open: "Hỏi AI dortory",
    close: "Đóng trò chuyện", reset: "Cuộc trò chuyện mới", checking: "Đang kiểm tra kết nối", claude: "Đã kết nối Claude", guide: "Chế độ hướng dẫn chính thức", unavailable: "AI tạm gián đoạn · Hướng dẫn", unknown: "Cần kiểm tra kết nối",
    privacy: "Khi dùng AI, nội dung trò chuyện bạn nhập được gửi đến Anthropic. Hồ sơ tư vấn không được tự động gửi. Không nhập số giấy tờ tùy thân hoặc thông tin nhạy cảm.",
    memory: "Trò chuyện chỉ được giữ trong trang đang mở.", fallbackLocale: "", suggestions: "Bạn có thể hỏi", question: "Câu hỏi", placeholder: "Bạn cần biết điều gì?", send: "Gửi câu hỏi", sending: "Đang chuẩn bị câu trả lời…", you: "Bạn", sources: "Nguồn chính thức tham khảo", source: "Nguồn chính thức", actions: "Bước tiếp theo", error: "Chưa nhận được câu trả lời. Kiểm tra kết nối rồi gửi lại.", retry: "Gửi lại", login: "Hãy đăng nhập Google để dùng trò chuyện AI. Câu hỏi của bạn vẫn ở trong trang này.", loginAction: "Đăng nhập Google", limit: "Câu hỏi tối đa 1.200 ký tự.", returned: "Đã có câu trả lời.", resetDone: "Đã bắt đầu cuộc trò chuyện mới.",
    rateLimit: "Bạn đã đạt giới hạn sử dụng AI. Hãy đợi một lát rồi gửi lại. Câu hỏi vẫn được giữ ở đây.", responseLanguage: "Ngôn ngữ trả lời:",
    prompts: ["Làm thế nào để tìm nhà?", "Tôi muốn kiểm tra chuyến về sau giờ làm", "Đăng ký tư vấn nhà ở như thế nào?", "Tìm hỗ trợ sinh hoạt tại Seocheon ở đâu?"]
  },
  en: {
    name: "AI dortory", open: "Ask AI dortory",
    close: "Close chat", reset: "New chat", checking: "Checking connection", claude: "Claude connected", guide: "Official guidance mode", unavailable: "AI unavailable · Guide", unknown: "Connection needs checking",
    privacy: "When using AI, the conversation you type is sent to Anthropic. Consultation records are never sent automatically. Do not enter ID numbers or other sensitive information.",
    memory: "Your chat lasts only while this page stays open.", fallbackLocale: "Chat controls are shown in English. You can ask in your selected language.", suggestions: "Try asking", question: "Question", placeholder: "What would you like to know?", send: "Send question", sending: "Preparing your answer…", you: "You", sources: "Official sources used", source: "Official source", actions: "Next steps", error: "We could not receive a reply. Check your connection and send again.", retry: "Send again", login: "Sign in with Google to use AI chat. Your question is still here on this page.", loginAction: "Sign in with Google", limit: "Questions can contain up to 1,200 characters.", returned: "Your answer has arrived.", resetDone: "A new chat has started.",
    rateLimit: "The AI usage limit has been reached. Wait a little before sending again. Your question is still here.", responseLanguage: "Reply language:",
    prompts: ["How do I find a home?", "How can I check my commute home after work?", "How do I request housing support?", "Where can I find local support in Seocheon?"]
  },
  zh: {
    name: "AI 도토리", open: "向 AI 도토리提问",
    close: "关闭对话", reset: "新对话", checking: "正在检查连接", claude: "已连接 Claude", guide: "官方资料指南模式", unavailable: "AI 暂时不可用 · 资料指南", unknown: "需要检查连接",
    privacy: "使用 AI 时，您输入的对话会发送给 Anthropic。咨询记录不会自动发送。请勿输入身份证件号码等敏感信息。",
    memory: "对话仅在当前打开的页面中保留。", fallbackLocale: "", suggestions: "可以这样问", question: "问题", placeholder: "您想了解什么？", send: "发送问题", sending: "正在准备回答…", you: "我", sources: "参考的官方资料", source: "官方资料", actions: "接下来可以做", error: "未能收到回答。请检查网络后重新发送。", retry: "重新发送", login: "使用 AI 对话需要先登录 Google。您输入的问题仍保留在当前页面。", loginAction: "使用 Google 登录", limit: "问题最多可输入 1,200 个字符。", returned: "回答已送达。", resetDone: "已开始新对话。",
    rateLimit: "已达到 AI 使用限制。请稍候再重新发送。您输入的问题仍保留在这里。", responseLanguage: "回答语言：",
    prompts: ["如何寻找住房？", "我想了解下班后回家的通勤交通", "如何申请住房咨询？", "在哪里查找舒川生活支持？"]
  }
};

const DORTORY_CHAT_PUBLIC_ROUTES = new Set(["/", "/dashboard", "/compare", "/support", "/apply", "/my-case"]);
const dortoryChat = {
  root: null, nodes: null, open: false, locale: "ko", messages: [], draft: "", pending: null,
  mode: "", reason: "", authenticated: false, statusLoaded: false, statusPromise: null,
  error: "", loginRequired: false, failedQuestion: "", transcriptVersion: 0, renderedTranscript: "", previousFocus: null
};

function chatLocale() {
  return typeof uiLanguage === "string" && ["ko", "vi", "en", "zh", "id", "tet", "ne", "km", "fil", "th"].includes(uiLanguage) ? uiLanguage : "ko";
}

function chatCopy() { return DORTORY_CHAT_COPY[dortoryChat.locale] || DORTORY_CHAT_COPY.en; }

function chatLanguageName(language) {
  const locale = DORTORY_CHAT_COPY[dortoryChat.locale] ? dortoryChat.locale : "en";
  try { return new Intl.DisplayNames([locale], { type: "language" }).of(language) || language; }
  catch { return ({ en: "English", ko: "한국어", vi: "Tiếng Việt", zh: "中文" })[language] || language; }
}

function chatElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function chatIcon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", {
    chat: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-2 2V11.5a9.5 9.5 0 0 1 19 0ZM7 11h.01M12 11h.01M17 11h.01",
    close: "m6 6 12 12M6 18 18 6",
    reset: "M3 11a9 9 0 1 1 2.6 7M3 4v7h7",
    send: "M12 19V5m-6 6 6-6 6 6",
    arrow: "M5 12h14m-5-5 5 5-5 5"
  }[name] || "");
  svg.append(path);
  return svg;
}

function chatSafeSourceUrl(value) {
  if (typeof value !== "string" || value.length > 2000) return "";
  try {
    const parsed = new URL(value);
    return ["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : "";
  } catch { return ""; }
}

function chatSafeActionHref(value) {
  if (typeof value !== "string" || value.length > 500 || /[\u0000-\u0020\u007f]/u.test(value) || !value.startsWith("#/")) return "";
  const path = value.slice(1).split("?")[0];
  return DORTORY_CHAT_PUBLIC_ROUTES.has(path) && !value.slice(2).includes("#") ? value : "";
}

function chatPage() {
  const path = typeof readRoute === "function" ? readRoute().path : "/";
  return DORTORY_CHAT_PUBLIC_ROUTES.has(path) ? path : "/";
}

function chatOutboundMessages(question) {
  const messages = dortoryChat.messages.map(({ role, content }) => ({ role, content: content.slice(0, role === "assistant" ? 6000 : 1200) }));
  messages.push({ role: "user", content: question });
  while (messages.length > 12 || messages.reduce((sum, message) => sum + message.content.length, 0) > 16000) messages.splice(0, 2);
  return messages;
}

function chatModeText(mode = dortoryChat.mode, reason = dortoryChat.reason) {
  const copy = chatCopy();
  if (mode === "claude") return copy.claude;
  if (mode === "guide") return reason === "unavailable" ? copy.unavailable : copy.guide;
  return dortoryChat.statusPromise ? copy.checking : copy.unknown;
}

function chatSetOpen(open, { restoreFocus = true } = {}) {
  const state = dortoryChat;
  if (open && !state.open) state.previousFocus = document.activeElement;
  state.open = open;
  chatUpdateInterface();
  if (open) {
    state.nodes.input.focus({ preventScroll: true });
    if (!state.statusLoaded) void chatLoadStatus();
  } else if (restoreFocus) {
    const previous = state.previousFocus;
    (previous?.isConnected && previous !== document.body && !state.nodes.panel.contains(previous) ? previous : state.nodes.launcher).focus({ preventScroll: true });
  }
}

async function chatLoadStatus() {
  if (dortoryChat.statusPromise) return dortoryChat.statusPromise;
  dortoryChat.statusPromise = (async () => {
    try {
      const response = await fetch("/api/chat/status", { credentials: "same-origin", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("status");
      const status = await response.json();
      if (!["claude", "guide"].includes(status.mode)) throw new Error("status");
      dortoryChat.mode = status.mode;
      dortoryChat.reason = status.mode === "guide" ? "unconfigured" : "";
      dortoryChat.authenticated = status.authenticated === true;
      dortoryChat.statusLoaded = true;
    } catch {
      // A question can still retry the API after a status connection failure.
    } finally {
      dortoryChat.statusPromise = null;
      chatUpdateInterface();
    }
  })();
  chatUpdateInterface();
  return dortoryChat.statusPromise;
}

function chatBuildInterface() {
  const state = dortoryChat;
  const root = chatElement("aside", "dortory-chat");
  root.id = "dortory-chat";
  const launcher = chatElement("button", "chat-launcher");
  launcher.type = "button";
  launcher.setAttribute("aria-controls", "dortory-chat-panel");
  const launcherText = chatElement("span");
  launcher.append(chatIcon("chat"), launcherText);
  launcher.addEventListener("click", () => chatSetOpen(true));

  const panel = chatElement("section", "chat-panel");
  panel.id = "dortory-chat-panel";
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-labelledby", "dortory-chat-title");
  const head = chatElement("header", "chat-header");
  const identity = chatElement("div", "chat-identity");
  const mark = chatElement("img", "chat-mark");
  mark.src = "./assets/mark.png";
  mark.alt = "";
  mark.width = 36;
  mark.height = 36;
  const title = chatElement("h2");
  title.id = "dortory-chat-title";
  const mode = chatElement("span", "chat-mode");
  const titleGroup = chatElement("div", "chat-title-group");
  titleGroup.append(title, mode);
  identity.append(mark, titleGroup);
  const controls = chatElement("div", "chat-header-controls");
  const reset = chatElement("button", "chat-icon-button");
  reset.type = "button";
  reset.append(chatIcon("reset"));
  reset.addEventListener("click", () => {
    if (state.pending) return;
    state.messages = [];
    state.draft = "";
    state.error = "";
    state.failedQuestion = "";
    state.loginRequired = false;
    state.transcriptVersion++;
    chatUpdateInterface();
    state.nodes.live.textContent = chatCopy().resetDone;
    state.nodes.input.focus({ preventScroll: true });
  });
  const close = chatElement("button", "chat-icon-button");
  close.type = "button";
  close.append(chatIcon("close"));
  close.addEventListener("click", () => chatSetOpen(false));
  controls.append(reset, close);
  head.append(identity, controls);

  const viewport = chatElement("div", "chat-scroll");
  const welcome = chatElement("div", "chat-welcome");
  const fallbackLocale = chatElement("p", "chat-language-hint");
  const suggested = chatElement("div", "chat-suggestions");
  welcome.append(fallbackLocale, suggested);
  const transcript = chatElement("div", "chat-transcript");
  transcript.setAttribute("role", "log");
  transcript.setAttribute("aria-live", "polite");
  transcript.setAttribute("aria-relevant", "additions");
  transcript.setAttribute("aria-atomic", "false");
  viewport.append(welcome, transcript);

  const errorBox = chatElement("div", "chat-error");
  errorBox.setAttribute("role", "alert");
  const errorText = chatElement("p");
  const retry = chatElement("button", "chat-text-button");
  retry.type = "button";
  retry.addEventListener("click", () => void chatSendQuestion(state.draft || state.failedQuestion));
  const login = chatElement("a", "chat-login-link");
  login.target = "_top";
  errorBox.append(errorText, retry, login);

  const form = chatElement("form", "chat-composer");
  form.id = "dortory-chat-form";
  const inputLabel = chatElement("label", "sr-only");
  inputLabel.htmlFor = "dortory-chat-question";
  const input = chatElement("textarea");
  input.id = "dortory-chat-question";
  input.name = "chatQuestion";
  input.rows = 2;
  input.maxLength = 1200;
  input.required = true;
  input.setAttribute("aria-describedby", "dortory-chat-privacy");
  input.addEventListener("input", () => {
    state.draft = input.value;
    send.disabled = Boolean(state.pending) || !state.draft.trim();
    count.textContent = `${state.draft.length.toLocaleString()} / 1,200`;
    count.hidden = !state.draft;
    state.error = "";
    if (!state.loginRequired) errorBox.hidden = true;
  });
  const count = chatElement("span", "chat-character-count");
  count.setAttribute("aria-hidden", "true");
  const send = chatElement("button", "chat-send");
  send.type = "submit";
  send.append(chatIcon("send"));
  form.append(inputLabel, input, count, send);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void chatSendQuestion(state.draft);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void chatSendQuestion(state.draft);
    }
  });
  const privacy = chatElement("p", "chat-privacy");
  privacy.id = "dortory-chat-privacy";
  const live = chatElement("span", "sr-only");
  live.setAttribute("role", "status");
  live.setAttribute("aria-live", "polite");
  panel.append(head, viewport, errorBox, form, privacy, live);
  root.append(launcher, panel);
  // The rest of the app has document-wide form/input/action handlers.
  for (const name of ["click", "input", "change"]) root.addEventListener(name, (event) => event.stopPropagation());
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.open) {
      event.preventDefault();
      event.stopPropagation();
      chatSetOpen(false);
    }
  });
  document.body.append(root);
  state.root = root;
  state.nodes = { launcher, launcherText, panel, title, reset, close, mode, viewport, welcome, fallbackLocale, suggested, transcript, errorBox, errorText, retry, login, form, inputLabel, input, send, count, privacy, live };
  const resize = () => {
    const viewport = window.visualViewport;
    root.style.setProperty("--chat-viewport-height", `${viewport?.height || window.innerHeight}px`);
    root.style.setProperty("--chat-viewport-bottom", `${Math.max(0, window.innerHeight - (viewport?.height || window.innerHeight) - (viewport?.offsetTop || 0))}px`);
  };
  window.addEventListener("resize", resize, { passive: true });
  window.visualViewport?.addEventListener("resize", resize, { passive: true });
  window.visualViewport?.addEventListener("scroll", resize, { passive: true });
  resize();
}

function chatAppendMessage(message) {
  const copy = chatCopy();
  const article = chatElement("article", `chat-message chat-message-${message.role}`);
  article.lang = message.language || "ko";
  const speaker = chatElement("span", "chat-speaker", message.role === "user" ? copy.you : copy.name);
  const body = chatElement("p", "chat-message-text", message.content);
  article.append(speaker, body);
  if (message.role === "assistant") {
    const messageMode = chatElement("span", "chat-reply-mode", chatModeText(message.mode, message.reason));
    messageMode.dataset.mode = message.mode || "guide";
    article.append(messageMode);
    if (message.language && message.language !== dortoryChat.locale) {
      article.append(chatElement("span", "chat-response-language", `${copy.responseLanguage} ${chatLanguageName(message.language)}`));
    }
    const evidence = Array.isArray(message.evidence) ? message.evidence.map((source, index) => ({ source, number: index + 1 })).filter(({ source }) => source && chatSafeSourceUrl(source.url)).slice(0, 5) : [];
    if (evidence.length) {
      const details = chatElement("details", "chat-sources");
      details.append(chatElement("summary", "", `${copy.sources} · ${evidence.length}`));
      const list = chatElement("ul");
      for (const { source, number } of evidence) {
        const item = chatElement("li");
        const link = chatElement("a", "", `[${number}] ${String(source.title || copy.source).slice(0, 220)}`);
        link.href = chatSafeSourceUrl(source.url);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const metadata = [source.publisher, source.date, source.locator].filter(value => typeof value === "string" && value).map(value => value.slice(0, 150)).join(" · ");
        item.append(link);
        if (metadata) item.append(chatElement("p", "chat-source-meta", metadata));
        list.append(item);
      }
      details.append(list);
      article.append(details);
    }
    const actions = Array.isArray(message.actions) ? message.actions.filter(action => action && chatSafeActionHref(action.href)).slice(0, 4) : [];
    if (actions.length) {
      const nav = chatElement("nav", "chat-next-actions");
      nav.setAttribute("aria-label", copy.actions);
      for (const action of actions) {
        const link = chatElement("a", "", String(action.label || copy.actions).slice(0, 120));
        link.href = chatSafeActionHref(action.href);
        link.append(chatIcon("arrow"));
        link.addEventListener("click", () => chatSetOpen(false, { restoreFocus: false }));
        nav.append(link);
      }
      article.append(nav);
    }
  }
  dortoryChat.nodes.transcript.append(article);
}

function chatUpdateTranscript() {
  const state = dortoryChat;
  const signature = `${state.locale}:${state.transcriptVersion}:${state.pending ? "pending" : "idle"}:${state.failedQuestion}`;
  if (signature === state.renderedTranscript) return;
  state.renderedTranscript = signature;
  const log = state.nodes.transcript;
  log.replaceChildren();
  for (const message of state.messages) chatAppendMessage(message);
  const question = state.pending?.question || state.failedQuestion;
  if (question) chatAppendMessage({ role: "user", content: question, language: state.pending?.language || state.locale });
  if (state.pending) {
    const waiting = chatElement("p", "chat-waiting", chatCopy().sending);
    waiting.append(chatElement("span", "chat-waiting-dots", "•••"));
    log.append(waiting);
  }
  requestAnimationFrame(() => { state.nodes.viewport.scrollTop = state.nodes.viewport.scrollHeight; });
}

function chatUpdateInterface() {
  const state = dortoryChat;
  if (!state.nodes) return;
  const nodes = state.nodes;
  const copy = chatCopy();
  state.root.lang = DORTORY_CHAT_COPY[state.locale] ? state.locale : "en";
  state.root.dataset.open = String(state.open);
  nodes.launcher.hidden = state.open;
  nodes.launcher.setAttribute("aria-expanded", String(state.open));
  nodes.launcher.setAttribute("aria-label", copy.open);
  nodes.launcherText.textContent = copy.name;
  nodes.panel.hidden = !state.open;
  nodes.title.textContent = copy.name;
  for (const [button, key] of [[nodes.reset, "reset"], [nodes.close, "close"], [nodes.send, "send"]]) {
    button.setAttribute("aria-label", copy[key]);
    button.title = copy[key];
  }
  nodes.reset.disabled = Boolean(state.pending);
  nodes.mode.textContent = chatModeText();
  nodes.mode.dataset.mode = state.mode || "unknown";
  nodes.mode.dataset.reason = state.reason;
  const localizedControls = Boolean(DORTORY_CHAT_COPY[state.locale]);
  const hasConversation = Boolean(state.messages.length || state.pending || state.failedQuestion);
  state.root.dataset.conversation = hasConversation ? "active" : "empty";
  nodes.fallbackLocale.textContent = localizedControls ? "" : copy.fallbackLocale;
  nodes.fallbackLocale.hidden = localizedControls;
  nodes.suggested.hidden = hasConversation;
  nodes.welcome.hidden = localizedControls && hasConversation;
  nodes.suggested.setAttribute("aria-label", copy.suggestions);
  if (nodes.suggested.dataset.locale !== state.locale) {
    nodes.suggested.dataset.locale = state.locale;
    nodes.suggested.replaceChildren();
    for (const question of copy.prompts) {
      const button = chatElement("button", "chat-suggestion", question);
      button.type = "button";
      button.append(chatIcon("arrow"));
      button.addEventListener("click", () => {
        state.draft = question;
        nodes.input.value = question;
        nodes.input.focus({ preventScroll: true });
        chatUpdateInterface();
      });
      nodes.suggested.append(button);
    }
  }
  nodes.inputLabel.textContent = copy.question;
  nodes.input.placeholder = copy.placeholder;
  if (nodes.input.value !== state.draft) nodes.input.value = state.draft;
  nodes.count.textContent = `${state.draft.length.toLocaleString()} / 1,200`;
  nodes.count.hidden = !state.draft;
  nodes.send.disabled = Boolean(state.pending) || !state.draft.trim();
  nodes.form.setAttribute("aria-busy", String(Boolean(state.pending)));
  nodes.privacy.textContent = copy.privacy + " " + copy.memory;
  nodes.errorBox.hidden = !state.error && !state.loginRequired;
  nodes.errorText.textContent = state.loginRequired ? copy.login : state.error === "limit" ? copy.limit : state.error === "rate_limited" ? copy.rateLimit : copy.error;
  nodes.retry.textContent = copy.retry;
  nodes.retry.hidden = state.loginRequired || !state.failedQuestion;
  nodes.retry.disabled = Boolean(state.pending);
  nodes.login.textContent = copy.loginAction;
  nodes.login.hidden = !state.loginRequired;
  const returnTo = "/" + (location.hash.startsWith("#/") ? location.hash : "#/dashboard");
  nodes.login.href = typeof portalSignIn === "function" ? portalSignIn(returnTo) : "/auth/google/start?return_to=" + encodeURIComponent(returnTo);
  chatUpdateTranscript();
}

async function chatSendQuestion(value) {
  const state = dortoryChat;
  const question = typeof value === "string" ? value.trim() : "";
  if (!question || state.pending) return;
  if (question.length > 1200) {
    state.error = "limit";
    chatUpdateInterface();
    return;
  }
  if (state.mode === "claude" && !state.authenticated) {
    state.draft = question;
    state.loginRequired = true;
    chatUpdateInterface();
    return;
  }
  const language = state.locale;
  const focusComposer = [state.nodes.send, state.nodes.retry].includes(document.activeElement);
  state.pending = { question, language };
  state.draft = "";
  state.error = "";
  state.loginRequired = false;
  state.failedQuestion = "";
  chatUpdateInterface();
  if (focusComposer) state.nodes.input.focus({ preventScroll: true });
  try {
    const response = await fetch("/api/chat", {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: chatOutboundMessages(question), language, page: chatPage() }),
      signal: AbortSignal.timeout(45000)
    });
    const answer = await response.json();
    if (response.status === 401 && answer?.code === "login_required") {
      state.loginRequired = true;
      throw new Error("login");
    }
    if (response.status === 429 && answer?.code === "rate_limited") {
      state.error = "rate_limited";
      throw new Error("rate_limited");
    }
    if (!response.ok || typeof answer?.answer !== "string" || !answer.answer.trim() || answer.answer.length > 24000 || !["claude", "guide"].includes(answer.mode)) throw new Error("reply");
    state.mode = answer.mode;
    state.reason = ["unconfigured", "unavailable"].includes(answer.reason) ? answer.reason : "";
    state.messages.push({ role: "user", content: question, language }, {
      role: "assistant", content: answer.answer, language: typeof answer.language === "string" ? answer.language.slice(0, 12) : language,
      mode: answer.mode, reason: state.reason, evidence: answer.evidence, actions: answer.actions
    });
    if (state.messages.length > 18) state.messages.splice(0, state.messages.length - 18);
    state.transcriptVersion++;
    state.nodes.live.textContent = chatCopy().returned;
  } catch {
    state.failedQuestion = question;
    if (!state.draft) state.draft = question;
    if (!state.loginRequired && state.error !== "rate_limited") state.error = "network";
  } finally {
    state.pending = null;
    chatUpdateInterface();
  }
}

function initChatExperience() {
  const state = dortoryChat;
  if (context.staffDemo) {
    if (state.root) state.root.hidden = true;
    return;
  }
  if (!state.root) chatBuildInterface();
  state.root.hidden = false;
  const anchor = document.querySelector("[data-chat-anchor]");
  const launcher = state.nodes.launcher;
  if (launcher.parentNode !== (anchor || state.root)) {
    if (anchor) anchor.append(launcher);
    else state.root.prepend(launcher);
  }
  const nextLocale = chatLocale();
  if (state.locale !== nextLocale) {
    state.locale = nextLocale;
    state.transcriptVersion++;
  }
  chatUpdateInterface();
}
