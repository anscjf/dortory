// Kakao resolves a coordinate to a nearby panorama when coverage exists.
function housingRoadviewPoint(home) {
  if (!home || String(home.id).startsWith("preview-")) return null;
  const precision = home.coordinatePrecision || home.coordinateSource?.precision;
  if (precision === "area-center" || /예시 주소/.test(home.address || "")) return null;
  const point = catalogHomePoint(home);
  return Array.isArray(point) && validWorkplaceCoordinates(point[0], point[1]) ? point : null;
}

function housingRoadviewUrl(home, point = housingRoadviewPoint(home)) {
  return point ? "https://map.kakao.com/link/roadview/" + point[1].toFixed(6) + "," + point[0].toFixed(6) : "";
}

// An address search is a separate action. It cannot promise a panorama at the house.
function housingAddressMapUrl(home) {
  const address = home?.address?.trim();
  if (!address || String(home.id).startsWith("preview-") || /예시|\*/.test(address)) return "";
  if (!/서천군\s/.test(address) || !/(?:로|길)\s+\d+(?:-\d+)?(?:\s|\(|$)/.test(address)) return "";
  return "https://map.kakao.com/link/search/" + encodeURIComponent(address);
}
function housingRoadviewMatch(home) {
  if (!home || home.origin === "demo" || /^(preview|demo)-/i.test(home.id || "")) return null;
  const id = [home.id, home.sourceId].find((value) => Object.hasOwn(HOUSING_ROADVIEW_MATCHES, value || ""));
  if (!id) return null;
  const target = HOUSING_ROADVIEW_MATCHES[id];
  const [panoId, pan, distanceM, complex] = target;
  const [x, y] = HOUSING_ROADVIEW_CAMERAS[panoId];
  const params = new URLSearchParams({panoid:panoId, pan, zoom:"0", map_type:"TYPE_MAP", map_attribute:"ROADVIEW", urlX:x, urlY:y});
  return {provider:"kakao", panoId:String(panoId), pan, cameraX:x, cameraY:y, sourceUrl:"https://map.kakao.com/?" + params, distanceM, scope:complex ? "complex" : "nearby",
    ...(home.id === "upper-motel-102379-floor4" ? {captureDate:"2024-03"} : {})};
}

