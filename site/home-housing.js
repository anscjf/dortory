const HOME_HOUSING = [
  { id: "green-571", name: "서면 전원주택", area: "서면", road: "서인로", photo: 0 },
  { id: "green-525", name: "서천읍 목조주택", area: "서천읍", road: "화금동길", photo: 3 },
  { id: "green-584", name: "한산면 단독주택", area: "한산면", road: "건지산길", photo: 5 },
  { id: "green-483", name: "문산면 단독주택", area: "문산면", road: "신농길", photo: 3 },
];
const HOME_HOUSING_COPY = {
  ko: ["서천의 집", "매매", "자동 넘김 멈추기", "자동 넘김 시작"],
  vi: ["Nhà ở tại Seocheon", "Bán", "Tạm dừng trình chiếu", "Bắt đầu trình chiếu"],
  en: ["Homes in Seocheon", "For sale", "Pause slideshow", "Play slideshow"],
  id: ["Rumah di Seocheon", "Dijual", "Jeda tayangan", "Mulai tayangan"],
  tet: ["Uma sira iha Seocheon", "Fa'an", "Para rotasaun", "Hahú rotasaun"],
  ne: ["सेओचोनका घरहरू", "बिक्री", "तस्बिर घुमाउन रोक्नुहोस्", "तस्बिर घुमाउन थाल्नुहोस्"],
  km: ["ផ្ទះនៅ Seocheon", "លក់", "ផ្អាកការបញ្ចាំង", "ចាប់ផ្តើមការបញ្ចាំង"],
  fil: ["Mga bahay sa Seocheon", "Ibinebenta", "I-pause ang slideshow", "Simulan ang slideshow"],
  th: ["บ้านในซอชอน", "ขาย", "หยุดการเล่นชั่วคราว", "เริ่มเล่นภาพสไลด์"],
  zh: ["舒川的房屋", "出售", "暂停轮播", "开始轮播"],
};
const HOME_HOUSING_FALLBACK = "./assets/housing-building-illustration.webp";
let disposeHomeHousingListeners;

function homeHousingCard(house, category, repeat) {
  const photo = housingListingPhotos(house)[house.photo];
  const href = "#/dashboard?mode=area&kind=listings&candidate=" + encodeURIComponent(house.id);
  return '<li' + (repeat ? ' aria-hidden="true"' : "") + '><a class="home-housing-card" draggable="false" href="' + href + '"' +
    (repeat ? ' tabindex="-1"' : "") + '><img src="' + escapeHtml(photo?.url || HOME_HOUSING_FALLBACK) +
    '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">' +
    '<div class="home-housing-info"><h3 lang="ko">' + escapeHtml(house.name) + "</h3>" +
    '<p><span lang="ko">' + escapeHtml(house.area + " · " + house.road) + "</span>" +
    '<span>' + escapeHtml(category) + "</span></p></div></a></li>";
}

function renderHomeHousing() {
  const [title, category] = HOME_HOUSING_COPY[uiLanguage] || HOME_HOUSING_COPY.en;
  return '<section class="home-housing wrap" data-home-housing aria-labelledby="home-housing-title">' +
    '<div class="home-housing-heading"><h2 id="home-housing-title">' + escapeHtml(title) + "</h2>" +
    '<div class="home-housing-controls">' +
    '<button type="button" data-housing-play></button>' +
    '<button type="button" data-housing-step="-1" aria-controls="home-housing-row" aria-label="' +
    escapeHtml(label("이전", "Trước")) + '">' + uiIcon("arrow") + "</button>" +
    '<button type="button" data-housing-step="1" aria-controls="home-housing-row" aria-label="' +
    escapeHtml(label("다음", "Tiếp theo")) + '">' + uiIcon("arrow") + "</button></div></div>" +
    '<ul class="home-housing-row" id="home-housing-row" aria-labelledby="home-housing-title">' +
    [true, false, true].map((repeat) => HOME_HOUSING.map((house) => homeHousingCard(house, category, repeat)).join("")).join("") +
    "</ul></section>";
}

function disposeHomeHousing() {
  disposeHomeHousingListeners?.();
  disposeHomeHousingListeners = undefined;
}

function initHomeHousing() {
  const section = document.querySelector("[data-home-housing]");
  if (!section) return;
  const row = section.querySelector(".home-housing-row");
  const play = section.querySelector("[data-housing-play]");
  const [previous, next] = section.querySelectorAll("[data-housing-step]");
  const [, , pauseLabel, playLabel] = HOME_HOUSING_COPY[uiLanguage] || HOME_HOUSING_COPY.en;
  const cards = [...row.children];
  const count = HOME_HOUSING.length;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let playing = !motion.matches;
  let visible = !("IntersectionObserver" in window);
  let pointerOver = false;
  let spotlight;
  let origin = 0;
  let span = 0;
  let offsets = [];
  let position = 0;
  let rendered = 0;
  let frame;
  let lastFrame;
  let resumeTimer;
  let step;
  let coast = 0;
  let drag;
  let suppressClickUntil = 0;

  function wrap(value) {
    return ((value % span) + span) % span;
  }

  function move(value) {
    position = value;
    if (!span) return;
    // The matching cards on both sides let the viewport loop without a visible jump.
    row.scrollLeft = origin + wrap(value);
    rendered = row.scrollLeft;
  }

  function keyboardFocus() {
    return row.contains(document.activeElement) && document.activeElement.matches(":focus-visible");
  }

  function canPlay() {
    return playing && !pointerOver && resumeTimer === undefined && !keyboardFocus();
  }

  function canMove() {
    return !controller.signal.aborted && span > 0 && visible && !drag && !document.hidden && (step || coast || canPlay());
  }

  function tick(now) {
    frame = undefined;
    if (!canMove()) return;
    const delta = Math.min(.05, (now - lastFrame) / 1000);
    lastFrame = now;
    if (step) {
      const progress = Math.min(1, (now - step.start) / 520);
      move(step.from + (step.to - step.from) * (1 - (1 - progress) ** 3));
      if (progress === 1) step = undefined;
    } else if (coast) {
      move(position + coast * delta);
      coast *= Math.exp(-5.6 * delta);
      if (Math.abs(coast) < 12) coast = 0;
    } else {
      move(position + 48 * delta);
    }
    wake();
  }

  function wake() {
    if (frame !== undefined || !canMove()) return;
    if (!lastFrame || performance.now() - lastFrame > 75) lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function pauseAfterInput() {
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      resumeTimer = undefined;
      if (!keyboardFocus()) move(position);
      wake();
    }, 700);
  }

  function measure() {
    if (controller.signal.aborted) return;
    const start = cards[count].getBoundingClientRect().left;
    const nextSpan = cards[count * 2].getBoundingClientRect().left - start;
    if (nextSpan <= 0) return;
    const fraction = span ? wrap(position) / span : 0;
    origin = start - row.getBoundingClientRect().left + row.scrollLeft;
    span = nextSpan;
    offsets = cards.slice(count, count * 2).map((card) => card.getBoundingClientRect().left - start);
    step = undefined;
    move(fraction * span);
    wake();
  }

  function setPlaying(value) {
    playing = value;
    const title = playing ? pauseLabel : playLabel;
    play.setAttribute("aria-label", title);
    play.title = title;
    play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (playing
      ? '<path d="M9 5v14m6-14v14" fill="none" stroke="currentColor" stroke-width="2"/>'
      : '<path d="m9 5 11 7-11 7z" fill="currentColor"/>') + "</svg>";
    wake();
  }

  function scrollToCard(direction) {
    if (!span) return;
    const local = wrap(position);
    const offset = direction > 0 ? (offsets.find((value) => value > local + 3) ?? span)
      : (offsets.findLast((value) => value < local - 3) ?? offsets[count - 1] - span);
    const goal = position + offset - local;
    coast = 0;
    step = undefined;
    pauseAfterInput();
    if (motion.matches) move(goal);
    else step = { from: position, to: goal, start: performance.now() };
    wake();
  }

  function highlight(card, event) {
    if (card !== spotlight) {
      spotlight?.classList.remove("is-spotlight");
      spotlight = card;
      spotlight?.classList.add("is-spotlight");
    }
    if (spotlight && event && !motion.matches) {
      const bounds = spotlight.parentElement.getBoundingClientRect();
      const tilt = (point, start, size) => Math.min(1, Math.max(-1, 2 * (point - start) / size - 1));
      spotlight.style.setProperty("--housing-tilt-x", -4 * tilt(event.clientY, bounds.top, bounds.height) + "deg");
      spotlight.style.setProperty("--housing-tilt-y", 5 * tilt(event.clientX, bounds.left, bounds.width) + "deg");
    }
  }

  play.addEventListener("click", () => setPlaying(!playing), options);
  previous.addEventListener("click", () => scrollToCard(-1), options);
  next.addEventListener("click", () => scrollToCard(1), options);
  row.addEventListener("scroll", () => {
    if (Math.abs(row.scrollLeft - rendered) < 1) return;
    position += row.scrollLeft - rendered;
    rendered = row.scrollLeft;
    step = undefined;
    coast = 0;
    pauseAfterInput();
  }, { ...options, passive: true });
  row.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") pointerOver = true;
  }, options);
  row.addEventListener("pointerleave", () => { pointerOver = false; highlight(); wake(); }, options);
  row.addEventListener("focusout", () => queueMicrotask(wake), options);
  row.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || !span) return;
    step = undefined;
    coast = 0;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: position,
      lastX: event.clientX, at: performance.now(), speed: 0, moved: false };
  }, options);
  window.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.id) {
      if (!drag && pointerOver && event.pointerType === "mouse" && row.contains(event.target)) {
        highlight(event.target.closest(".home-housing-card"), event);
      }
      return;
    }
    const distance = event.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(distance) < 6 || Math.abs(distance) < Math.abs(event.clientY - drag.y) * 1.18) return;
      drag.moved = true;
      highlight();
      row.classList.add("is-scrubbing");
      row.setPointerCapture(event.pointerId);
    }
    const now = performance.now();
    const speed = (drag.lastX - event.clientX) * 1000 / Math.max(12, now - drag.at);
    drag.speed = .42 * drag.speed + .58 * speed;
    drag.lastX = event.clientX;
    drag.at = now;
    move(drag.from - distance);
  }, options);

  function stopDrag(event) {
    if (event.pointerId !== drag?.id) return;
    if (drag.moved) {
      suppressClickUntil = performance.now() + 250;
      if (!motion.matches && event.type === "pointerup" && performance.now() - drag.at < 90) {
        coast = Math.max(-1150, Math.min(1150, drag.speed * .79));
      }
      pauseAfterInput();
    }
    drag = undefined;
    row.classList.remove("is-scrubbing");
    wake();
  }
  window.addEventListener("pointerup", stopDrag, options);
  window.addEventListener("pointercancel", stopDrag, options);
  row.addEventListener("lostpointercapture", (event) => {
    if (event.target === row) stopDrag(event);
  }, options);
  row.addEventListener("click", (event) => {
    if (event.detail > 0 && performance.now() < suppressClickUntil) event.preventDefault();
  }, options);
  row.addEventListener("error", (event) => {
    if (event.target instanceof HTMLImageElement && event.target.getAttribute("src") !== HOME_HOUSING_FALLBACK) {
      event.target.src = HOME_HOUSING_FALLBACK;
    }
  }, { ...options, capture: true });
  document.addEventListener("visibilitychange", wake, options);
  motion.addEventListener("change", () => {
    if (!motion.matches) return;
    setPlaying(false);
    coast = 0;
    if (step) move(step.to);
    step = undefined;
  }, options);
  const observer = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .35;
    wake();
  }, { threshold: .35 }) : null;
  const resizeObserver = "ResizeObserver" in window ? new ResizeObserver(measure) : null;
  observer?.observe(row);
  resizeObserver?.observe(row);
  window.addEventListener("resize", measure, options);
  measure();
  setPlaying(playing);
  disposeHomeHousingListeners = () => {
    controller.abort();
    observer?.disconnect();
    resizeObserver?.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(resumeTimer);
  };
}
