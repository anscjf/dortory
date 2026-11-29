async function initializeRoadviewFrame() {
  if (location.origin !== HOUSING_ROADVIEW_SITE_ORIGIN || parent === window
    || !document.referrer.startsWith(HOUSING_ROADVIEW_PORTAL_ORIGIN + "/")) return;
  const point = location.hash.slice(1).split(",").map(Number);
  if (point.length !== 2 || !validWorkplaceCoordinates(point[0], point[1])) return;
  const signal = AbortSignal.timeout(18000);
  let meters;
  try {
    meters = await renderHousingNearbyPanorama(document.getElementById("roadview"), point, signal);
  } catch {
    meters = undefined;
  }
  parent.postMessage({ type: "dortory-roadview", meters }, HOUSING_ROADVIEW_PORTAL_ORIGIN);
}

void initializeRoadviewFrame();
