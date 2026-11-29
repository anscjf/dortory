const HOUSING_NEARBY_ROADVIEW_RADIUS = 100;
const HOUSING_ROADVIEW_SITE_ORIGIN = "https://dortory-seocheon.moonfe12.chatgpt.site";
const HOUSING_ROADVIEW_PORTAL_ORIGIN = "https://dortory-seocheon.vercel.app";
const HOUSING_NEARBY_ROADVIEW_COPY = {
  ko: { title: "주택 주변 로드뷰", loading: "주변 100m 이내의 로드뷰를 찾고 있습니다.", missing: "100m 이내에 로드뷰 촬영 지점이 없습니다.", failed: "로드뷰를 불러오지 못했습니다.", location: "촬영 지점", close: "닫기", open: "카카오맵에서 열기" },
  vi: { title: "Ảnh đường phố quanh nhà", loading: "Đang tìm ảnh đường phố trong bán kính 100 m.", missing: "Không có ảnh đường phố trong bán kính 100 m.", failed: "Không thể tải ảnh đường phố.", location: "Điểm chụp", close: "Đóng", open: "Mở trong KakaoMap" },
  en: { title: "Street view near the home", loading: "Looking for street view within 100 m.", missing: "No street view was captured within 100 m.", failed: "Street view could not be loaded.", location: "Camera location", close: "Close", open: "Open in KakaoMap" },
};
let housingNearbyRoadviewsBound = false;

function housingRoadviewUntil(promise, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

function housingRoadviewInVercel() {
  return window.location.origin === HOUSING_ROADVIEW_PORTAL_ORIGIN;
}

async function renderHousingNearbyPanorama(canvas, point, signal) {
  if (!await housingRoadviewUntil(housingRoadviewViewerConfig(), signal)) throw new Error("unconfigured");
  const maps = await housingRoadviewUntil(housingRoadviewViewerSdk(), signal);
  const position = new maps.LatLng(point[1], point[0]);
  const client = new maps.RoadviewClient();
  const panoId = await housingRoadviewUntil(new Promise(resolve => client.getNearestPanoId(position, HOUSING_NEARBY_ROADVIEW_RADIUS, resolve)), signal);
  if (!panoId) return null;
  canvas.hidden = false;
  const roadview = new maps.Roadview(canvas);
  let ready;
  try {
    await housingRoadviewUntil(new Promise(resolve => {
      ready = resolve;
      maps.event.addListener(roadview, "init", ready);
      roadview.setPanoId(panoId, position);
    }), signal);
  } finally {
    if (ready) maps.event.removeListener(roadview, "init", ready);
  }
  const camera = roadview.getPosition();
  const meters = Math.round(new maps.Polyline({ path: [camera, position] }).getLength());
  const viewpoint = meters > 2 ? roadview.getProjection().viewpointFromCoords(position, 0) : null;
  if (Number.isFinite(viewpoint?.pan)) roadview.setViewpoint({ pan: viewpoint.pan, tilt: 0, zoom: -1 });
  return meters;
}

async function embedHousingNearbyPanorama(canvas, point, title, signal) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.referrerPolicy = "origin";
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups");
  frame.style.cssText = "width:100%;height:100%;border:0;display:block";
  let receive;
  const response = new Promise((resolve, reject) => {
    receive = event => {
      if (event.origin !== HOUSING_ROADVIEW_SITE_ORIGIN || event.source !== frame.contentWindow || event.data?.type !== "dortory-roadview") return;
      const { meters } = event.data;
      if (meters === null || Number.isFinite(meters) && meters >= 0) resolve(meters);
      else reject(new Error("roadview_unavailable"));
    };
    window.addEventListener("message", receive);
  });
  frame.src = HOUSING_ROADVIEW_SITE_ORIGIN + "/roadview-embed.html#" + point.join(",");
  canvas.hidden = false;
  canvas.append(frame);
  try {
    return await housingRoadviewUntil(response, signal);
  } finally {
    window.removeEventListener("message", receive);
  }
}

async function openHousingNearbyRoadview(link, point) {
  const copy = HOUSING_NEARBY_ROADVIEW_COPY[typeof uiLanguage === "string" ? uiLanguage : "ko"] || HOUSING_NEARBY_ROADVIEW_COPY.en;
  const panel = document.createElement("dialog");
  panel.className = "housing-roadview-nearby";
  panel.setAttribute("aria-label", copy.title);
  panel.innerHTML = `<div class="housing-roadview-nearby-header"><h2>${copy.title}</h2><button class="text-button" type="button" autofocus>${copy.close}</button></div>
    <div class="housing-roadview-nearby-canvas" hidden></div>
    <div class="housing-roadview-nearby-footer"><p role="status">${copy.loading}</p><a target="_blank" rel="noopener noreferrer">${copy.open}</a></div>`;
  const canvas = panel.querySelector(".housing-roadview-nearby-canvas");
  const status = panel.querySelector("[role=status]");
  panel.querySelector("a").href = link.href;
  panel.querySelector("button").addEventListener("click", () => panel.close());
  panel.addEventListener("click", event => { if (event.target === panel) panel.close(); });
  const cancel = new AbortController();
  const signal = AbortSignal.any([cancel.signal, AbortSignal.timeout(20000)]);
  panel.addEventListener("close", () => {
    cancel.abort();
    panel.remove();
    if (link.isConnected) link.focus({ preventScroll: true });
  }, { once: true });
  document.body.append(panel);
  panel.showModal();
  try {
    const meters = housingRoadviewInVercel()
      ? await embedHousingNearbyPanorama(canvas, point, copy.title, signal)
      : await renderHousingNearbyPanorama(canvas, point, signal);
    if (!panel.open) return;
    if (meters === null) {
      canvas.hidden = true;
      canvas.replaceChildren();
      status.textContent = copy.missing;
      return;
    }
    status.textContent = copy.location + " · " + meters + " m";
  } catch {
    if (!panel.open) return;
    canvas.hidden = true;
    canvas.replaceChildren();
    status.textContent = copy.failed;
  }
}

function bindHousingNearbyRoadviews() {
  if (housingNearbyRoadviewsBound) return;
  housingNearbyRoadviewsBound = true;
  document.addEventListener("click", event => {
    const link = event.target.closest?.("a[data-housing-roadview-nearby]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      || typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
    const point = link.dataset.housingRoadviewNearby.split(",").map(Number);
    if (point.length !== 2 || !validWorkplaceCoordinates(point[0], point[1])) return;
    event.preventDefault();
    void openHousingNearbyRoadview(link, point);
  });
}
