// Export the displayed evaluation snapshot; never rank or change a search here.
function openHousingFitReport(run) {
  if (!run?.task?.profile || !Array.isArray(run.reportRows)) return false;
  const rows = run.reportRows.filter(row => row?.home && Array.isArray(row.facts)).slice(0, 3);
  if (!rows.length) return false;
  const t = housingFitText, e = housingFitEsc, p = run.task.profile;
  const work = workplaceDirectory.workplaces.find(row => row.id === p.workplaceId)?.name
    || (WORK_AREAS[p.work] ? localize(WORK_AREAS[p.work]) + " · " + t("workArea") : "");
  const values = {
    ...Object.fromEntries(["from", "until", "people", "departAt", "arriveBy", "returnAt", "travelDate"].map(key => [key, p[key]])),
    monthlyBudget: Number.isFinite(p.monthlyBudget) ? housingFitMoney(p.monthlyBudget) : "",
    depositBudget: Number.isFinite(p.depositBudget) ? housingFitMoney(p.depositBudget) : "",
    area: HOUSING_DISTRICTS[p.area], work, mode: t(p.mode),
    homeType: p.homeType ? t(p.homeType) : "",
    arriveNextDay: p.arriveBy ? t(p.arriveNextDay ? "nextDay" : "sameDay") : "",
    returnNextDay: t(p.returnNextDay ? "nextDay" : "sameDay"),
    maxMinutes: p.maxMinutes ? p.maxMinutes + t("valueMinutes") : "",
    requirements: (p.needs || []).map(t).join(" · "),
  };
  const criteria = Object.entries(values).filter(([,value]) => value != null && value !== "")
    .map(([key,value]) => `<div><dt>${e(t(key))}</dt><dd>${e(value)}</dd></div>`).join("");
  const cards = rows.map(({home,tier,facts}, index) => `<article><h2>${index + 1}. ${e(housingCompareName(home))}</h2>
    <p>${e(housingDisplayAddress(home))}</p><p><b>${e(t({matched:"fitMatched",check:"fitCheck",conflict:"fitConflict"}[tier] || "fitCheck"))}</b>
    · ${e(housingCompareText(housingFitVerified(home) ? "verified" : "unconfirmed"))}</p>
    <table><tbody>${facts.filter(fact => fact.key !== "area").map(fact => {
      const value = housingFitFactValue(fact), status = t({match:"confirmed",check:"pending",conflict:"mismatch"}[fact.status] || "pending");
      return `<tr><th>${e(t({monthlyBudget:"monthlyCost",depositBudget:"depositCost",dates:"availableDates"}[fact.key] || fact.key))}</th>
      <td>${e(value)}${value === status ? "" : " · " + e(status)}</td></tr>`;
    }).join("")}</tbody></table>
    ${housingFitVerified(home) && typeof home.checked === "string" ? `<p>${e(housingCompareText("checked"))} · ${e(housingCompareDate(home.checked.slice(0,10)))}</p>` : ""}
    <footer>${housingCompareSource(home)}</footer></article>`).join("");
  document.getElementById("housing-fit-report")?.remove();
  const frame = document.createElement("iframe");
  frame.id = "housing-fit-report";
  frame.title = t("results");
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  frame.onload = async () => {
    await frame.contentDocument.fonts.ready;
    if (!frame.isConnected) return;
    frame.contentWindow.addEventListener("afterprint", () => frame.remove(), {once:true});
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };
  frame.srcdoc = `<!doctype html><html lang="${e(uiLanguage)}"><meta charset="utf-8"><title>dortory · ${e(t("results"))}</title><style>
    @page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;color:#172b40;font:11px/1.6 "Malgun Gothic",system-ui,sans-serif}h1{font-size:24px;margin:4px 0 10px}h2{font-size:16px;margin:0}header{border-bottom:2px solid;padding-bottom:12px}p{margin:5px 0}dl{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px}dl div{display:flex;gap:10px}dt{color:#526171}dd{margin:0}article{margin-top:22px;break-inside:avoid}table{width:100%;border-collapse:collapse;margin:9px 0}th,td{border-bottom:1px solid #d9dfe5;padding:5px 7px;text-align:left}th{width:38%;font-weight:500}td:last-child{width:22%}footer,small{font-size:9px;color:#526171}small{display:block}a{color:inherit}a:after{content:" · " attr(href)}p,td,dd,footer{overflow-wrap:anywhere}
    </style><body><header>dortory<h1>${e(t("results"))} · ${rows.length}/${run.reportRows.length}</h1>
    <p>${e(new Date().toLocaleString(localeIntl(uiLanguage), {timeZone:"Asia/Seoul"}))} (KST)</p></header>
    <h2>${e(t("criteria"))}</h2><dl>${criteria}</dl>
    ${run.loading || run.error ? `<p>${e(t(run.loading ? "routeLoading" : "routePartial"))}</p>` : ""}
    ${cards}<p>${e(housingCompareText("publicHint"))}</p></body></html>`;
  document.body.append(frame);
  return frame;
}
