function createStaffDemoWorkspace() {
  const day = 86400000;
  const now = Date.now();
  const date = (offset) => new Date(now + 9 * 3600000 + offset * day).toISOString().slice(0, 10);
  const time = (offset) => new Date(now + offset * day).toISOString();

  const homes = [
    { id: "contest-home-1", name: "장항읍 2인 주택", area: "janghang", address: "서천군 장항읍 시연용 주소 A", rent: 310000, bills: 40000, deposit: 2000000, places: 2 },
    { id: "contest-home-2", name: "마서면 가족 주택", area: "maseo", address: "서천군 마서면 시연용 주소 B", rent: 365000, bills: 45000, deposit: 3000000, places: 4 },
    { id: "contest-home-3", name: "서면 1인 주택", area: "seomyeon", address: "서천군 서면 시연용 주소 C", rent: 270000, bills: 35000, deposit: 1500000, places: 1 },
  ].map((home) => ({ ...home, origin: "registered", ready: true, published: false,
    checked: time(-2), from: date(-60), until: date(365) }));

  const transits = [
    { id: "contest-route-1", name: "장항산단 공동 통근차", homeId: homes[0].id, home: "janghang", work: "janghang",
      mode: "shuttle", outbound: "07:52", arrival: "08:12", inbound: "17:42", rideHome: 22, walk: 4, seats: 3, cost: 25000 },
    { id: "contest-route-2", name: "마서면 공동 통근차", homeId: homes[1].id, home: "maseo", work: "janghang",
      mode: "shuttle", outbound: "07:45", arrival: "08:14", inbound: "17:45", rideHome: 29, walk: 6, seats: 4, cost: 35000 },
    { id: "contest-route-3", name: "서면 수산 현장 도보", homeId: homes[2].id, home: "seomyeon", work: "seomyeon",
      mode: "walk", outbound: "08:05", arrival: "08:19", inbound: "17:30", rideHome: 14, walk: 14, seats: 1, cost: 0 },
  ].map((route) => ({ ...route, origin: "registered", ready: true, transfers: 0, owner: "시연용 운행 기록" }));

  const profile = { channel: "mobile", contact: "onsite", locale: "vi", people: 1, budget: 440000,
    area: "janghang", moveIn: date(7), moveOut: date(187), workFrom: "08:30", workTo: "17:30",
    depositBudget: 2500000, maxCommuteMinutes: 35 };
  const cases = [
    newCase("SC-901", { ...profile, alias: "시연 · 린", stage: "received", due: date(1), people: 2,
      notes: "두 사람이 함께 살 집이 필요합니다. 야간 잔업이 없는 날의 귀가편도 알고 싶습니다." }),
    newCase("SC-902", { ...profile, alias: "시연 · 아딧", locale: "id", stage: "waiting", assigned: "주거상담 담당",
      due: date(2), budget: 470000, depositBudget: 3200000,
      notes: "출퇴근 차량을 이용할 수 있고, 편도 35분 안에 도착하는 집을 희망합니다." }),
    newCase("SC-903", { ...profile, alias: "시연 · 민", stage: "offered", people: 2, assigned: "주거상담 담당",
      due: date(4), notes: "주간 근무 기준으로 장항읍 주택과 통근차를 함께 안내했습니다." }),
    newCase("SC-904", { ...profile, alias: "시연 · 라비", locale: "ne", stage: "visit", people: 3,
      budget: 510000, depositBudget: 3500000, moveIn: date(12), visitDate: date(3), visitTime: "evening",
      assigned: "방문 담당", notes: "가족이 함께 방문할 수 있도록 퇴근 후 일정을 신청했습니다." }),
    newCase("SC-905", { ...profile, alias: "시연 · 수리", locale: "en", area: "seomyeon", stage: "complete",
      moveIn: date(-16), assigned: "사후관리 담당", notes: "서면 수산 현장까지 걸어서 출퇴근합니다." }),
  ];

  for (const [index, record] of cases.entries()) {
    record.history[0].at = time(index === 4 ? -25 : -6 + index);
    if (index < 2) continue;
    const home = homes[index - 2];
    const route = transits[index - 2];
    record.homeId = home.id;
    record.transitId = route.id;
    record.offers = [housingSnapshot({ home, route, monthly: home.rent + home.bills + route.cost })];
    record.history.push({ kind: "offered", at: time(index === 4 ? -23 : -2), actor: "시연 담당" });
    if (index > 2) {
      record.docs.draft = { housingText: home.address, plannedDate: record.moveIn, terms: "월세와 관리비를 분리해 안내" };
      record.docs.checked = ["contract", "occupancy"];
    }
  }

  const completed = cases[4];
  completed.docs.result = "입주와 도보 통근 확인";
  completed.aftercare = [{ id: "c5688598-52af-4f86-a466-61d04e5b1f02", category: "housing",
    message: "창문 잠금장치 점검을 요청했습니다.", status: "received", createdAt: time(-2), updates: [] }];
  completed.moveFollowUp = { checkedOn: date(-1), movedInOn: completed.moveIn, residence: "staying",
    returnTrip: "available", housingCost: 305000, commuteCost: 0, recordedAt: time(-1) };
  completed.history.push({ kind: "moveFollowUpSaved", at: time(-1), actor: "사후관리 담당" });

  return { nextCase: 906, cases, homes, transits };
}
