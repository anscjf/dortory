// Only the official standalone Roadview widget is used here. No Map or iframe
// is created. Every visible card can retain a widget; only two panoramas are
// initialized concurrently. Offscreen widgets are recycled across catalog pages.
const HOUSING_ROADVIEW_VIEWER_COPY = {
  ko:{load:"로드뷰 불러오기",loading:"건물 방향 로드뷰를 불러오는 중…",retry:"로드뷰 다시 불러오기",failed:"로드뷰를 불러오지 못했습니다. 아래 링크에서 확인해 주세요."},
  vi:{load:"Tải ảnh đường phố",loading:"Đang tải góc nhìn về phía tòa nhà…",retry:"Tải lại ảnh đường phố",failed:"Không tải được ảnh. Hãy mở liên kết bên dưới."},
  en:{load:"Load street view",loading:"Loading the view towards the building…",retry:"Retry street view",failed:"Street view could not be loaded. Use the link below."},
  zh:{load:"加载街景",loading:"正在加载朝向建筑的街景…",retry:"重新加载街景",failed:"无法加载街景，请使用下方链接。"},
  id:{load:"Muat street view",loading:"Memuat tampilan ke arah bangunan…",retry:"Coba lagi street view",failed:"Street view tidak dapat dimuat. Gunakan tautan di bawah."},
  tet:{load:"Hatudu street view",loading:"Kargamentu vista ba edifísiu…",retry:"Koko street view fali",failed:"La bele hatudu street view. Uza ligasaun iha kraik."},
  ne:{load:"स्ट्रिट भ्यु लोड गर्नुहोस्",loading:"भवनतर्फको दृश्य लोड हुँदैछ…",retry:"स्ट्रिट भ्यु फेरि लोड गर्नुहोस्",failed:"स्ट्रिट भ्यु लोड भएन। तलको लिङ्क प्रयोग गर्नुहोस्।"},
  km:{load:"ផ្ទុកទិដ្ឋភាពផ្លូវ",loading:"កំពុងផ្ទុកទិដ្ឋភាពទៅអគារ…",retry:"ផ្ទុកទិដ្ឋភាពផ្លូវម្ដងទៀត",failed:"មិនអាចផ្ទុកទិដ្ឋភាពផ្លូវបានទេ។ សូមប្រើតំណខាងក្រោម។"},
  fil:{load:"I-load ang street view",loading:"Nilo-load ang tanaw patungo sa gusali…",retry:"Subukang muli ang street view",failed:"Hindi ma-load ang street view. Gamitin ang link sa ibaba."},
  th:{load:"โหลดสตรีทวิว",loading:"กำลังโหลดมุมมองไปทางอาคาร…",retry:"โหลดสตรีทวิวอีกครั้ง",failed:"ไม่สามารถโหลดสตรีทวิวได้ โปรดใช้ลิงก์ด้านล่าง"}
};

const housingRoadviewViewer = {
  configPromise:null,appKey:"",sdkPromise:null,records:new Map(),slots:[],observer:null,
  mutationObserver:null,frame:0,running:false,again:false,bound:false,inFlight:new Set(),maxConcurrent:2,
  configAttempts:0,configRetryTimer:0,sdkAttempts:0,sdkRetryAt:0,sdkRetryTimer:0
};
const HOUSING_ROADVIEW_ZOOM = -2;

function housingRoadviewViewerText(key) {
  const locale = typeof uiLanguage === "string" ? uiLanguage : "ko";
  return (HOUSING_ROADVIEW_VIEWER_COPY[locale] || HOUSING_ROADVIEW_VIEWER_COPY.en)[key] || "";
}

function housingRoadviewViewerData(element) {
  const panoId = Number(element.dataset.panoId);
  const cameraX = Number(element.dataset.cameraX);
  const cameraY = Number(element.dataset.cameraY);
  const pan = Number(element.dataset.pan);
  if (!Number.isSafeInteger(panoId) || panoId <= 0 || !Number.isFinite(cameraX) || !Number.isFinite(cameraY)
    || Math.abs(cameraX) > 1e8 || Math.abs(cameraY) > 1e8 || !Number.isFinite(pan)) return null;
  return {panoId,cameraX,cameraY,pan:((pan % 360) + 360) % 360};
}

async function housingRoadviewViewerConfig() {
  const state = housingRoadviewViewer;
  if (state.configPromise) return state.configPromise;
  if (state.configAttempts >= 2) return "";
  state.configAttempts++;
  state.configPromise = fetch("/api/housing/roadview-config", {credentials:"same-origin",signal:AbortSignal.timeout(10000)})
    .then(response => { if (!response.ok) throw new Error("config_unavailable"); return response.json(); })
    .then(config => {
      if (typeof config?.appKey !== "string" || (config.appKey && !/^[A-Za-z0-9_-]{16,128}$/.test(config.appKey))) throw new Error("config_unavailable");
      // A successful empty key is an intentional unconfigured state, not a retry.
      state.appKey = config.appKey;
      return state.appKey;
    }).catch(() => {
      state.configPromise = null;
      if (state.configAttempts < 2 && !state.configRetryTimer) {
        state.configRetryTimer = setTimeout(() => { state.configRetryTimer = 0; initHousingRoadviews(); },1000);
      }
      return "";
    });
  return state.configPromise;
}

function housingRoadviewViewerSdk() {
  const state = housingRoadviewViewer;
  if (!state.appKey) return Promise.reject(new Error("unconfigured"));
  if (window.kakao?.maps?.Roadview && window.kakao.maps.Coords) return Promise.resolve(window.kakao.maps);
  if (!state.sdkPromise && state.sdkAttempts >= 2) return Promise.reject(new Error("sdk_unavailable"));
  if (!state.sdkPromise) state.sdkAttempts++;
  state.sdkPromise ??= new Promise((resolve,reject) => {
    let settled = false;
    const script = document.createElement("script");
    script.id = "dortory-kakao-roadview-sdk";
    script.async = true;
    script.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(state.appKey) + "&autoload=false";
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error || !window.kakao?.maps?.Roadview || !window.kakao.maps.Coords) {
        script.remove();
        reject(new Error("sdk_unavailable"));
      } else resolve(window.kakao.maps);
    };
    const timeout = setTimeout(() => finish(true),15000);
    script.onerror = () => finish(true);
    script.onload = () => {
      try { window.kakao.maps.load(() => finish(false)); }
      catch { finish(true); }
    };
    document.head.append(script);
  });
  return state.sdkPromise;
}

function housingRoadviewViewerControls(record) {
  if (record.button) return;
  record.element.dataset.viewerState = "idle";
  const status = document.createElement("span");
  status.className = "housing-roadview-inline-status";
  status.setAttribute("role","status");
  status.textContent = housingRoadviewViewerText("loading");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "housing-roadview-inline-load";
  button.textContent = housingRoadviewViewerText("load");
  button.hidden = true;
  button.addEventListener("click",() => {
    clearTimeout(record.retryTimer);
    record.retryTimer = 0;
    record.nextAttemptAt = 0;
    record.attempts = 0;
    record.error = false;
    record.manual = true;
    record.near = true;
    record.element.dataset.viewerState = "idle";
    housingRoadviewViewer.sdkPromise = null;
    housingRoadviewViewer.sdkAttempts = 0;
    housingRoadviewViewer.sdkRetryAt = 0;
    scheduleHousingRoadviewViewers();
  });
  record.element.append(status,button);
  record.status = status;
  record.button = button;
}

function housingRoadviewViewerRelease(slot, {force = false} = {}) {
  const record = slot.record;
  if (!record) return;
  // The SDK exposes no cancellation API. A panorama already initializing keeps
  // its concurrency permit until its ready event (or timeout), even after scroll.
  if (slot.busy && !force) { slot.releasePending = true; return; }
  clearTimeout(slot.timeout);
  slot.finish?.(false);
  slot.finish = null;
  slot.busy = false;
  slot.widget.remove();
  slot.record = null;
  record.slot = null;
  record.element.dataset.viewerState = record.error ? "unavailable" : "idle";
  record.button.hidden = !record.error;
  record.status.textContent = housingRoadviewViewerText(record.error ? "failed" : "loading");
}

function housingRoadviewViewerFail(record, {retry = true} = {}) {
  clearTimeout(record.retryTimer);
  const automatic = retry && record.element.isConnected && (record.attempts || 0) < 2;
  record.error = !automatic;
  if (record.slot) housingRoadviewViewerRelease(record.slot,{force:true});
  record.element.dataset.viewerState = automatic ? "loading" : "unavailable";
  record.status.textContent = housingRoadviewViewerText(automatic ? "loading" : "failed");
  record.button.textContent = housingRoadviewViewerText("retry");
  record.button.hidden = automatic;
  if (automatic) {
    record.nextAttemptAt = Date.now() + 1000;
    record.retryTimer = setTimeout(() => {
      record.retryTimer = 0;
      record.nextAttemptAt = 0;
      if (record.element.isConnected) scheduleHousingRoadviewViewers();
    },1000);
  }
}

function housingRoadviewViewerAttach(record,maps) {
  const state = housingRoadviewViewer;
  let slot = state.slots.find(item => !item.record);
  if (!slot) {
    const widget = document.createElement("div");
    widget.className = "housing-roadview-widget";
    slot = {widget,instance:null,record:null,timeout:0,finish:null,busy:false,loadedPanoId:null};
    state.slots.push(slot);
    if (typeof ResizeObserver !== "undefined") {
      slot.resize = new ResizeObserver(() => { if (slot.record?.element.isConnected) slot.instance?.relayout(); });
      slot.resize.observe(widget);
    }
  }
  slot.record = record;
  slot.busy = true;
  slot.releasePending = false;
  record.attempts = (record.attempts || 0) + 1;
  record.slot = slot;
  const completion = new Promise(resolve => { slot.finish = resolve; });
  record.element.dataset.viewerState = "loading";
  record.status.textContent = housingRoadviewViewerText("loading");
  record.button.hidden = true;
  record.element.prepend(slot.widget);
  slot.widget.style.visibility = "hidden";
  const {panoId,cameraX,cameraY,pan} = record.data;
  try {
    if (!slot.instance) {
      slot.instance = new maps.Roadview(slot.widget,{disableZoomControl:true,pan,tilt:0,zoom:HOUSING_ROADVIEW_ZOOM});
      const ready = () => {
        const owner = slot.record;
        if (!owner || Number(slot.instance.getPanoId()) !== owner.data.panoId) return;
        slot.instance.setViewpoint({pan:owner.data.pan,tilt:0,zoom:HOUSING_ROADVIEW_ZOOM});
        clearTimeout(slot.timeout);
        slot.loadedPanoId = owner.data.panoId;
        slot.busy = false;
        owner.attempts = 0;
        const finish = slot.finish;
        slot.finish = null;
        if (!owner.element.isConnected || !owner.near) housingRoadviewViewerRelease(slot);
        else {
          slot.releasePending = false;
          slot.widget.style.visibility = "visible";
          owner.element.dataset.viewerState = "ready";
          owner.button.hidden = true;
        }
        finish?.(true);
      };
      maps.event.addListener(slot.instance,"init",ready);
      maps.event.addListener(slot.instance,"panoid_changed",ready);
    }
    slot.instance.relayout();
    const cached = slot.loadedPanoId === panoId && Number(slot.instance.getPanoId()) === panoId;
    if (!cached) {
      slot.timeout = setTimeout(() => { if (slot.record === record) housingRoadviewViewerFail(record); },15000);
      slot.instance.setPanoId(panoId,new maps.Coords(cameraX,cameraY).toLatLng());
    }
    slot.instance.setViewpoint({pan,tilt:0,zoom:HOUSING_ROADVIEW_ZOOM});
    // A cached, previously ready panorama may not dispatch another change event.
    // getPanoId equality alone is not evidence that a fresh panorama is ready.
    if (cached) {
      clearTimeout(slot.timeout);
      slot.busy = false;
      slot.widget.style.visibility = "visible";
      record.element.dataset.viewerState = "ready";
      record.attempts = 0;
      const finish = slot.finish;
      slot.finish = null;
      finish?.(true);
    }
  } catch { housingRoadviewViewerFail(record); }
  return completion;
}

function housingRoadviewViewerVisibility(record) {
  const rect = record.element.getBoundingClientRect();
  let left = 0,right = window.innerWidth,top = 0,bottom = window.innerHeight;
  let nearTop = -120,nearBottom = window.innerHeight + 120;
  for (let parent = record.element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    const clipX = /auto|scroll|hidden|clip/.test(style.overflowX);
    const clipY = /auto|scroll|hidden|clip/.test(style.overflowY);
    if (!clipX && !clipY) continue;
    const bounds = parent.getBoundingClientRect();
    if (clipX) { left = Math.max(left,bounds.left); right = Math.min(right,bounds.right); }
    if (clipY) {
      top = Math.max(top,bounds.top); bottom = Math.min(bottom,bounds.bottom);
      nearTop = Math.max(nearTop,bounds.top); nearBottom = Math.min(nearBottom,bounds.bottom);
    }
  }
  if (!housingRoadviewViewer.observer) {
    record.near = rect.bottom > nearTop && rect.top < nearBottom && rect.right > left && rect.left < right;
  }
  const width = Math.max(0,Math.min(rect.right,right) - Math.max(rect.left,left));
  const height = Math.max(0,Math.min(rect.bottom,bottom) - Math.max(rect.top,top));
  record.visible = width > 0 && height > 0;
  record.visibleRatio = rect.width && rect.height ? width * height / (rect.width * rect.height) : 0;
  record.distance = Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2);
}

function scheduleHousingRoadviewViewers() {
  const state = housingRoadviewViewer;
  if (state.running) { state.again = true; return; }
  if (state.frame) return;
  state.frame = requestAnimationFrame(async () => {
    state.frame = 0;
    state.running = true;
    try {
      for (const record of state.records.values()) if (record.element.isConnected && (record.near || record.slot || !state.observer)) housingRoadviewViewerVisibility(record);
      for (const slot of state.slots) if (slot.record && (!slot.record.element.isConnected || !slot.record.near)) housingRoadviewViewerRelease(slot);
      const candidates = [...state.records.values()].filter(record => record.element.isConnected && record.near && !record.error && !record.slot && !state.inFlight.has(record) && (record.nextAttemptAt || 0) <= Date.now());
      candidates.sort((a,b) => Number(b.visible) - Number(a.visible) || Number(b.manual) - Number(a.manual)
        || b.visibleRatio - a.visibleRatio || a.distance - b.distance);
      const available = Math.max(0,state.maxConcurrent - state.inFlight.size);
      const selected = candidates.slice(0,available);
      if (!selected.length || !await housingRoadviewViewerConfig()) return;
      if (Date.now() < state.sdkRetryAt) return;
      let maps;
      try { maps = await housingRoadviewViewerSdk(); }
      catch {
        if (state.sdkAttempts < 2) {
          state.sdkPromise = null;
          state.sdkRetryAt = Date.now() + 1000;
          if (!state.sdkRetryTimer) state.sdkRetryTimer = setTimeout(() => {
            state.sdkRetryTimer = 0;
            state.sdkRetryAt = 0;
            scheduleHousingRoadviewViewers();
          },1000);
        } else {
          // Exhaustion applies to all visible candidates, so a static viewport
          // cannot strand cards in idle after the selected SDK requests fail.
          for (const record of state.records.values()) if (record.element.isConnected && record.near && !record.slot && !record.error) housingRoadviewViewerFail(record,{retry:false});
        }
        return;
      }
      for (const record of selected) {
        if (!record.element.isConnected || !record.near || record.slot) continue;
        state.inFlight.add(record);
        void housingRoadviewViewerAttach(record,maps).finally(() => {
          state.inFlight.delete(record);
          scheduleHousingRoadviewViewers();
        });
      }
    } finally {
      state.running = false;
      if (state.again) { state.again = false; scheduleHousingRoadviewViewers(); }
    }
  });
}

function initHousingRoadviews() {
  const state = housingRoadviewViewer;
  if (!state.bound) {
    state.bound = true;
    // The fallback also supports no-click loading without IntersectionObserver.
    document.addEventListener("scroll",scheduleHousingRoadviewViewers,{capture:true,passive:true});
    window.addEventListener("resize",scheduleHousingRoadviewViewers,{passive:true});
    if (typeof IntersectionObserver !== "undefined") {
      state.observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const record = state.records.get(entry.target);
          if (!record) continue;
          record.near = entry.isIntersecting;
          record.ratio = entry.intersectionRatio;
          if (!record.near) record.manual = false;
        }
        scheduleHousingRoadviewViewers();
      },{rootMargin:"120px 0px",threshold:[0,.25,.75,1]});
    }
    if (typeof MutationObserver !== "undefined") {
      state.mutationObserver = new MutationObserver(changes => {
        if (changes.some(change => [...change.addedNodes,...change.removedNodes].some(node => node.nodeType === 1
          && (node.matches?.("[data-housing-roadview]") || node.querySelector?.("[data-housing-roadview]"))))) initHousingRoadviews();
      });
      state.mutationObserver.observe(document.getElementById("main") || document.body,{childList:true,subtree:true});
    }
  }
  for (const [element,record] of state.records) {
    if (element.isConnected) continue;
    clearTimeout(record.retryTimer);
    if (record.slot) housingRoadviewViewerRelease(record.slot);
    state.observer?.unobserve(element);
    state.records.delete(element);
  }
  for (const element of document.querySelectorAll("[data-housing-roadview]")) {
    if (state.records.has(element)) continue;
    const data = housingRoadviewViewerData(element);
    if (data) state.records.set(element,{element,data,near:false,ratio:0,manual:false,error:false,slot:null,attempts:0,retryTimer:0,nextAttemptAt:0});
  }
  if (!state.records.size) return;
  void housingRoadviewViewerConfig().then(key => {
    if (!key) return;
    for (const record of state.records.values()) {
      housingRoadviewViewerControls(record);
      record.element.hidden = false;
      if (record.observed) continue;
      record.observed = true;
      if (state.observer) state.observer.observe(record.element);
    }
    scheduleHousingRoadviewViewers();
  });
}
