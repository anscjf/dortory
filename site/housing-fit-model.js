const HOUSING_FIT_NEEDS = ["family", "privateKitchen", "furnished", "stepFree", "privateBathroom", "cookingAnytime", "privateBedroom"];
const HOUSING_FIT_TRANSPORT = ["walk", "bus", "car"];
const HOUSING_FIT_TIER_ORDER = { matched: 0, check: 1, conflict: 2 };

function housingFitAmount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function housingFitDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(value + "T00:00:00Z");
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value ? value : null;
}

function housingFitVerified(home) {
  return !["public", "research", "demo"].includes(home.origin)
    && (home.verified === true || (home.ready === true && home.origin === "registered"));
}

function housingFitListingUse(home, verified) {
  if (home.type === "매매" || home.listingType === "매매") return "sale";
  const otherUses = [home.type, home.subtype, home.propertyCategory, home.advertisedUse, home.registeredUseAsAdvertised];
  const nonResidential = otherUses.some(use => /상가|근린생활시설|모텔|숙박시설|commercial|whole-motel/i.test(use || ""));
  const verifiedUse = verified && (home.residentialReady === true || home.housingTerms?.residentialUse === true);
  return nonResidential && !verifiedUse ? "nonResidential" : null;
}

function housingFitHomeType(home) {
  const recorded = home.housingTerms?.homeType;
  if (housingFitVerified(home) && Object.hasOwn(HOUSING_BUILDING_TYPES, recorded)) return recorded;
  const category = home.propertyCategory || home.type;
  if (category === "공동주택" || ["아파트","아파트 현황"].includes(category)) return "apartment";
  if (category === "단독주택") return "house";
  const tag = typeof home.sourceId === "string" && home.sourceId.startsWith("osm-residential-") &&
    /^OpenStreetMap building=(\w+)$/.exec(home.evidence);
  if (tag?.[1] === "apartments") return "apartment";
  if (["house","detached"].includes(tag?.[1])) return "house";
  return "";
}

function housingFitDateFact(home, profile, verified) {
  const from = verified ? housingFitDate(home.from) : null;
  const until = verified ? housingFitDate(home.until) : null;
  const requestFrom = housingFitDate(profile.from);
  const requestUntil = housingFitDate(profile.until);
  const requested = requestFrom !== null && requestUntil !== null && requestFrom < requestUntil;
  const days = requested ? (Date.parse(requestUntil) - Date.parse(requestFrom)) / 86400000 : null;
  const rawTerms = verified ? home.housingTerms : null;
  const minStayDays = housingFitAmount(rawTerms?.minStayDays) ? rawTerms.minStayDays : null;
  const maxStayDays = housingFitAmount(rawTerms?.maxStayDays) && rawTerms.maxStayDays > 0 ? rawTerms.maxStayDays : null;
  const value = { from, until, days, minStayDays, maxStayDays };
  if (!requested) return { status: "check", value, reason: "stayNotSet" };
  if (from && until && from >= until) return { status: "check", value, reason: "dateUnknown" };
  if ((from && requestFrom < from) || (until && requestUntil > until)) return { status: "conflict", value, reason: "outsideWindow" };
  if (minStayDays !== null && maxStayDays !== null && minStayDays > maxStayDays) return { status: "check", value, reason: "termsUnknown" };
  if (minStayDays !== null && days < minStayDays) return { status: "conflict", value, reason: "minimumStay" };
  if (maxStayDays !== null && days > maxStayDays) return { status: "conflict", value, reason: "maximumStay" };
  if (!from || !until) return { status: "check", value, reason: "dateUnknown" };
  if (minStayDays === null || maxStayDays === null) return { status: "check", value, reason: "termsUnknown" };
  return { status: "match", value };
}

function housingFitClockMinutes(value) {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function housingFitCommuteFact(result, limit, mode, shift = null) {
  const minutes = Number.isFinite(result?.minutes) && result.minutes >= 0 ? result.minutes : null;
  const carEstimate = mode === "car" && result?.status === "ok" && result?.verified !== true;
  const estimated = carEstimate || result?.status === "estimate" || result?.status === "partial";
  const evidence = { value: minutes, mode, routeReason:result?.reason, ...(limit !== null && { limit }), ...(estimated && { estimated: true }) };
  if (result?.status === "no-route" || result?.status === "no-service") {
    return { status: "conflict", reason: result.status, ...evidence };
  }
  if (minutes === null || (!estimated && result?.status !== "ok")) {
    return { status: "check", reason: "commuteUnknown", ...evidence };
  }
  const departure = housingFitClockMinutes(shift?.departAt);
  const workStart = housingFitClockMinutes(shift?.arriveBy);
  if (departure !== null && workStart !== null) {
    const overnight = shift.arriveNextDay ?? (departure >= 18 * 60 && workStart < 6 * 60);
    const deadlineMinute = workStart + (overnight ? 1440 : 0);
    const arrival = Number.isFinite(result.arrivalMinute) && result.arrivalMinute >= 0 ? result.arrivalMinute : departure + minutes;
    const arrivalMinute = arrival < departure ? arrival + 1440 : arrival;
    if (arrivalMinute > deadlineMinute && !estimated) {
      return { status: "conflict", reason: "lateArrival", arrivalMinute, deadlineMinute, ...evidence };
    }
  }
  if (limit !== null && minutes > limit && !estimated) return { status: "conflict", reason: "overCommute", ...evidence };
  if (estimated) return { status: "check", reason: carEstimate ? "carEstimate" : result.status === "partial" ? "partialRoute" : "commuteEstimate", ...evidence };
  return { status: "match", ...evidence };
}

function housingFitRouteEvidence(result, limit, mode, shift) {
  if (mode !== "public") return housingFitCommuteFact(result?.[mode], limit, mode, shift);
  const walk = housingFitCommuteFact(result?.walk, limit, "walk", shift);
  const bus = housingFitCommuteFact(result?.bus, limit, "bus", shift);
  const priorities = { match: 0, check: 1, conflict: 2 };
  return [walk, bus].sort((a, b) => priorities[a.status] - priorities[b.status]
    || (a.value ?? Infinity) - (b.value ?? Infinity))[0];
}

function evaluateHousingFit(home, profile = {}, route = null) {
  const verified = housingFitVerified(home);
  const use = housingFitListingUse(home, verified);
  if (use) {
    return { home, tier: "conflict", facts: [{ key: "availability", status: "conflict", value: use, reason: use }], score: 0, route, excluded: true };
  }
  const available = verified && home.isAvailable !== false;
  const published = home.listing === true || home.availability === "published-listing";
  const facts = [{ key: "availability", status: available ? "match" : verified ? "conflict" : "check",
    value: available ? "registered" : verified ? "unavailable" : published ? "published" : "stock",
    ...(!available && { reason: verified ? "unavailable" : published ? "listingUnverified" : "stockOnly" }) }];
  facts.push({ key: "dates", ...housingFitDateFact(home, profile, verified) });
  if (profile.homeType) {
    const type = housingFitHomeType(home);
    facts.push({ key: "homeType", status: !type ? "check" : type === profile.homeType ? "match" : "conflict", value: type });
  }

  const people = Number.isSafeInteger(profile.people) && profile.people > 0 ? profile.people : null;
  const places = verified && housingFitAmount(home.places) ? home.places : null;
  const capacityConflict = places !== null && people !== null && places < people;
  facts.push({ key: "capacity", status: capacityConflict ? "conflict" : places !== null ? "match" : "check", value: places,
    ...(people !== null && { limit: people }), ...(capacityConflict ? { reason: "tooSmall" } : places === null ? { reason: "capacityUnknown" } : {}) });

  const monthly = verified && housingFitAmount(home.rent) && housingFitAmount(home.bills) && housingFitAmount(home.rent + home.bills)
    ? home.rent + home.bills : null;
  const deposit = verified && housingFitAmount(home.deposit) ? home.deposit : null;
  const costs = [
    ["monthlyBudget", monthly, profile.monthlyBudget],
    ["depositBudget", deposit, profile.depositBudget],
  ];
  for (const [key, value, rawLimit] of costs) {
    const limit = housingFitAmount(rawLimit) ? rawLimit : null;
    if (key === "depositBudget" && limit === null) continue;
    const tooHigh = value !== null && limit !== null && value > limit;
    facts.push({ key, value, status: tooHigh ? "conflict" : value === null ? "check" : "match",
      ...(limit !== null && { limit }), ...(tooHigh ? { reason: "overBudget" } : value === null ? { reason: "costUnknown" } : {}) });
  }

  if (profile.area) facts.push({ key: "area", status: home.area === profile.area ? "match" : "check",
    value: home.area || null, ...(home.area !== profile.area && { reason: "preferredAreaElsewhere" }) });

  for (const need of HOUSING_FIT_NEEDS) {
    if (!profile.needs?.includes(need)) continue;
    const value = verified && typeof home.housingTerms?.[need] === "boolean" ? home.housingTerms[need] : null;
    facts.push({ key: need, status: value === true ? "match" : value === false ? "conflict" : "check", value,
      ...(value === true ? {} : { reason: value === false ? "needUnavailable" : "needUnknown" }) });
  }

  const wantsCommute = route || profile.commuteRequested || profile.work || profile.workplaceId
    || (Number.isFinite(profile.workLon) && Number.isFinite(profile.workLat));
  const mode = HOUSING_FIT_TRANSPORT.includes(profile.mode) ? profile.mode : "public";
  const limit = housingFitAmount(profile.maxMinutes) && profile.maxMinutes > 0 ? profile.maxMinutes : null;
  if (wantsCommute) for (const [direction, key] of [["outbound", "commuteOutbound"], ["inbound", "commuteInbound"]]) {
    facts.push({ key, ...housingFitRouteEvidence(route?.[direction], limit, mode, direction === "outbound" ? profile : null) });
  }
  const tier = facts.some(fact => fact.status === "conflict") ? "conflict"
    : facts.some(fact => fact.key !== "area" && fact.status === "check") ? "check" : "matched";
  const score = facts.reduce((total, fact) => total + (fact.status === "match" ? (fact.key === "area" ? 2 : 1) : fact.status === "conflict" ? -1 : 0), 0);
  return { home, tier, facts, score, route, excluded: false };
}

function housingFitRoundTrip(facts) {
  const legs = facts.filter(fact => (fact.key === "commuteOutbound" || fact.key === "commuteInbound") && fact.status === "match");
  return legs.length === 2 ? legs[0].value + legs[1].value : Infinity;
}

function rankHousingFit(homes, profile, routes = new Map()) {
  return homes.map(home => evaluateHousingFit(home, profile, routes.get(home.id)))
    .filter(result => !result.excluded)
    .sort((a, b) => HOUSING_FIT_TIER_ORDER[a.tier] - HOUSING_FIT_TIER_ORDER[b.tier] || b.score - a.score
      || housingFitRoundTrip(a.facts) - housingFitRoundTrip(b.facts)
      || (a.facts.find(fact => fact.key === "monthlyBudget")?.value ?? Infinity)
        - (b.facts.find(fact => fact.key === "monthlyBudget")?.value ?? Infinity)
      || Number(Boolean(b.home.coordinate)) - Number(Boolean(a.home.coordinate))
      || Number(b.home.addressPrecision === "street-number") - Number(a.home.addressPrecision === "street-number"));
}
