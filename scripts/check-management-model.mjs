import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const root = new URL("../",import.meta.url);
const context = vm.createContext({Date,Intl,Math,URLSearchParams,structuredClone,console});
for (const file of ["site/data.js","site/management-model.js"]) vm.runInContext(await readFile(new URL(file,root),"utf8"),context,{filename:file});
const run = expression => vm.runInContext(expression,context);
const today = "2026-11-22";
const base = (id,values={}) => ({id,alias:id,stage:"waiting",channel:"mobile",assigned:"김담당",area:"janghang",locale:"ko",history:[{kind:"created",at:"2026-11-20T00:00:00+09:00"}],docs:{requested:[]},...values});
const records = [
  base("A",{alias:"Alpha",stage:"received",assigned:"주거상담 담당",locale:"vi",due:today,moveIn:"2026-11-29",docs:{requested:["contract","contract",""]},referrals:[{id:"a-open",organization:"기관A",status:"planned",nextContactDate:today},{id:"a-closed",status:"resolved",nextContactDate:"2026-11-01"}]}),
  base("B",{stage:"complete",assigned:"",area:"seomyeon",due:"2026-11-20",history:[{kind:"created",at:"2026-11-01T00:00:00Z"},{kind:"complete",at:"2026-11-11T00:00:00Z"}],referrals:[{id:"b-open",organization:"기관B",status:"contacted",nextContactDate:"2026-11-21"}],aftercare:[{id:"b-repair",status:"working",createdAt:"2026-11-21T00:00:00Z",dueDate:today}]}),
  base("C",{stage:"complete",area:"market",locale:"en",history:[{kind:"created",at:"2026-11-05T00:00:00Z"},{kind:"complete",at:"2026-11-15T00:00:00Z"}],docs:{requested:["contract"]},referrals:[{id:"c-closed",status:"unavailable",nextContactDate:"2026-11-01"}],intakeAnalysis:{id:"analysis-c",result:{},reviewedAt:"2026-11-22T00:15:00Z"}}),
  base("D",{priority:"high",locale:"ne",history:[{kind:"note",at:"2026-11-21T01:00:00Z"}],nextAction:"원문 확인",intakeAnalysis:{id:"analysis-d",result:{},reviewedAt:null}}),
  base("E",{assigned:"이담당",priority:"low",locale:"vi",history:[{kind:"created",at:"2026-11-20T16:00:00Z"}],due:"2026-02-30",moveIn:"2026-11-30",referrals:[{id:"e-open",status:"planned",nextContactDate:"2026-11-21T16:00:00Z"}],intakeAnalysis:{id:"analysis-e",result:{},reviewedAt:"2026-02-30T00:00:00Z"}}),
  base("F",{stage:"complete",assigned:"담당 미지정",area:"market",submittedAt:"2026-02-30",history:[{kind:"complete",at:"2026-11-13T00:00:00Z"}]}),
  base("DEMO",{channel:"demo",assigned:"이담당",history:[{kind:"created",at:"2026-11-22T01:00:00Z"}]})
];
context.fixture = {records,today};
const selected = query => JSON.parse(run(`JSON.stringify(managementSelect(fixture.records,new URLSearchParams(${JSON.stringify(query)}),fixture.today).map(record=>record.id))`));
const sorted = values => [...values].sort();
const expectIds = (query,expected) => assert.deepEqual(sorted(selected(query)),sorted(expected),query || "default selection");

assert.equal(run("managementValidDate('2024-02-29')"),true);
for (const value of ["2026-02-29","2026-02-30","2026-13-01","2026-11-00","2026-1-02","",null]) {
  context.invalid = value;
  assert.equal(run("managementValidDate(invalid)"),false);
}
assert.equal(run("managementDate('2026-11-21T15:00:00Z')"),"2026-11-22","UTC midnight boundary is converted to Korean calendar day");
assert.equal(run("managementDate('2026-11-21T14:59:59Z')"),"2026-11-21");
assert.equal(run("managementDate('2026-11-22T00:00:00+09:00')"),"2026-11-22");
for (const value of ["2026-02-30T00:00:00Z","2026-11-22T24:00:00Z","2026-11-22T10:00:00","11/22/2026","0","not-a-date"]) {
  context.invalid = value;
  assert.equal(run("managementDate(invalid)"),"","Invalid and ambiguous dates stay unknown: "+value);
}
assert.equal(run("managementDays('2026-11-22','2026-11-29')"),7);
assert.equal(run("managementDays('2026-02-30','2026-11-22')"),null);
assert.equal(run("managementProfile(fixture.records[3],fixture.today).createdDate"),"");
assert.equal(run("managementProfile(fixture.records[3],fixture.today).createdAt"),"");
assert.equal(run("managementProfile(fixture.records[3],fixture.today).ageDays"),null);
assert.equal(run("managementProfile(fixture.records[3],fixture.today).idleDays"),1,"An actual note can establish last activity without inventing creation time");
assert.equal(run("managementProfile(fixture.records[4],fixture.today).createdDate"),"2026-11-21");
assert.equal(run("managementProfile(fixture.records[4],fixture.today).ageDays"),1);

expectIds("",["A","B","C","D","E","F"]);
expectIds("showDemo=1",["A","B","C","D","E","F","DEMO"]);
expectIds("filter=active",["A","D","E"]);
expectIds("filter=workload",["A","B","D","E"]);
expectIds("filter=complete",["B","C","F"]);
expectIds("assignee=unassigned",["A","B"]);
expectIds("attention=unassigned",["A","B"]);
expectIds("assignee=unassigned-all",["A","B","F"]);
expectIds("filter=workload&assignee=unassigned-all",["A","B"]);
expectIds("filter=complete&assignee=unassigned-all",["B","F"]);
expectIds("attention=overdue",["B"]);
expectIds("attention=today",["A","B","E"]);
expectIds("attention=week",["A"]);
expectIds("filter=documents",["A"]);
expectIds("attention=referrals",["A","B","E"]);
expectIds("attention=aftercare",["B"]);
expectIds("attention=analysis",["D","E"]);
expectIds("priority=high",["D"]);
expectIds("locale=vi",["A","E"]);
expectIds("assignee="+encodeURIComponent("김담당"),["C","D"]);
expectIds("q=ALPHA",["A"]);
expectIds("area=market",["C","F"]);
expectIds("from=2026-11-21&to=2026-11-21",["E"]);
expectIds("from=2026-11-01&to=2026-11-30",["A","B","C","E"]);
expectIds("from=2026-11-23&to=2026-11-22",[]);
assert.deepEqual(selected("filter=active&order=priority"),["D","A","E"],"Priority is a supplied category, not an invented numeric score");

const summary = JSON.parse(run("JSON.stringify(managementSummary([...fixture.records.slice(0,6),fixture.records[0]],fixture.today))"));
assert.equal(summary.total,6);
assert.equal(summary.active,3);
assert.equal(summary.complete,3);
assert.equal(summary.workloadCases,4);
assert.equal(summary.overdue,1);
assert.equal(summary.unassigned,2,"Unassigned work includes a completed case with pending follow-up");
assert.equal(summary.todayCases,3);
assert.equal(summary.todayTasks,5,"Several tasks on one case must not become several cases");
assert.equal(summary.tasks.length,10);
assert.equal(new Set(summary.tasks.map(task=>task.id)).size,summary.tasks.length);
assert.equal(summary.openReferrals,3);
assert.equal(summary.referralOverdue,1,"ISO timestamps use the same Korean-day boundary as task dates");
assert.equal(summary.docMissingCases,1);
assert.equal(summary.profiles.find(profile=>profile.id==="A").docMissing,1);
assert.equal(summary.aftercareOpen,1);
assert.equal(summary.weekMoveIns,1,"The 7-day boundary is inclusive; day 8 is excluded");
assert.equal(summary.pendingAnalyses,2);
assert.equal(summary.confirmedAnalyses,1);
assert.equal(summary.completionRate,0.5);
assert.equal(summary.medianLeadDays,10);
assert.equal(summary.leadSampleSize,2,"An impossible or missing creation date cannot produce completion lead time");
assert.equal(summary.stages.reduce((total,entry)=>total+entry.count,0),summary.total);
assert.equal(summary.assignees.reduce((total,entry)=>total+entry.workload,0),summary.workloadCases);
assert.equal(summary.assignees.find(entry=>entry.name==="").workload,2);
const followup = summary.profiles.find(profile=>profile.id==="B");
assert.equal(followup.open,false);
assert.equal(followup.workload,true);
assert.equal(followup.overdue,true);
assert.equal(followup.caseOverdue,false,"A closed case deadline is not an open case deadline");
assert.equal(followup.unassigned,true,"Completed cases with pending follow-up still need a named assignee");
assert.equal(followup.tasks.length,2);
assert.equal(summary.profiles.find(profile=>profile.id==="C").workload,false);
assert.equal(summary.profiles.find(profile=>profile.id==="F").unassigned,false,"A closed case without remaining work is not an unassigned work item");
assert.equal(summary.profiles.find(profile=>profile.id==="C").docMissing,0);
assert.equal(summary.profiles.find(profile=>profile.id==="E").analysisState,"draft","An invalid review timestamp cannot confirm an AI analysis");
assert.equal(run("managementAnalysisState({})"),"none");
assert.equal(run("managementAnalysisState({intakeAnalysis:{}})"),"none");
const empty = JSON.parse(run("JSON.stringify(managementSummary([],fixture.today))"));
assert.equal(empty.total,0);
assert.equal(empty.completionRate,0,"Zero-cohort UI convention is preserved");
assert.equal(empty.medianLeadDays,null);
assert.equal(empty.leadSampleSize,0);
assert.equal(empty.pendingAnalyses,0);
const tomorrow = JSON.parse(run("JSON.stringify(managementSummary(fixture.records.slice(0,6),'2026-11-23'))"));
assert.equal(tomorrow.overdue,3);
assert.equal(tomorrow.todayCases,0);
assert.equal(tomorrow.weekMoveIns,2);
assert.equal(run("managementProfile({id:'malformed-optional',stage:'waiting',history:[null],referrals:{},aftercare:{}},fixture.today).tasks.length"),0);

// Applicant follow-up uses only the latest general contact. Agency contact
// records keep their canonical referral date and never create duplicate tasks.
const contact = (id,outcome,nextCheckDate,referralId="") => ({id,referralId,outcome,nextCheckDate,note:"검증용 연락 기록",at:"2026-11-22T01:00:00Z",actor:"담당자"});
const closedContact = (id,contactLog,extra={}) => base(id,{stage:"complete",assigned:"",contactLog,...extra});
context.contactFixtures = {
  today:closedContact("CONTACT-TODAY",[contact("old","waiting","2026-11-21"),contact("latest","waiting",today)]),
  future:closedContact("CONTACT-FUTURE",[contact("first","no_answer","2026-11-20"),contact("latest","no_answer","2026-11-26")]),
  overdue:closedContact("CONTACT-OVERDUE",[contact("latest","connected","2026-11-21")]),
  cleared:closedContact("CONTACT-CLEARED",[contact("old","waiting","2026-11-21"),contact("latest","connected","")]),
  invalid:closedContact("CONTACT-INVALID",[contact("latest","waiting","2026-02-30")]),
  agency:closedContact("CONTACT-AGENCY",[contact("general","waiting","2026-11-26"),contact("agency-a","no_answer","2026-11-20","ref-agency"),contact("agency-b","waiting","2026-11-21","ref-agency")],{referrals:[{id:"ref-agency",organization:"기관",status:"contacted",nextContactDate:"2026-11-24"}]}),
  agencyOnly:closedContact("CONTACT-AGENCY-ONLY",[contact("agency","no_answer",today,"ref-only")],{referrals:[{id:"ref-only",organization:"기관",status:"contacted",nextContactDate:today}]}),
};
const contactProfile = key => JSON.parse(run(`JSON.stringify(managementProfile(contactFixtures[${JSON.stringify(key)}],fixture.today))`));
const todayContact = contactProfile("today");
assert.equal(todayContact.open,false);
assert.equal(todayContact.workload,true);
assert.equal(todayContact.unassigned,true);
assert.equal(todayContact.contactCount,2);
assert.equal(todayContact.latestContact.id,"latest");
assert.equal(todayContact.lastActivityDate,today,"An actual contact timestamp counts as activity");
assert.equal(todayContact.tasks.length,1,"Older general checks do not survive a later contact");
assert.equal(todayContact.tasks[0].type,"contact");
assert.equal(todayContact.tasks[0].id,"CONTACT-TODAY:contact");
assert.equal(todayContact.tasks[0].label,"신청자 회신 확인");
assert.equal(todayContact.tasks[0].dueDate,today);
assert.equal(todayContact.tasks[0].overdue,false);
const futureContact = contactProfile("future");
assert.equal(futureContact.tasks.length,1);
assert.equal(futureContact.tasks[0].dueDate,"2026-11-26");
assert.equal(futureContact.tasks[0].label,"신청자 다시 연락");
assert.equal(futureContact.overdue,false);
assert.equal(futureContact.workload,true);
const overdueContact = contactProfile("overdue");
assert.equal(overdueContact.tasks[0].label,"신청자 후속 확인");
assert.equal(overdueContact.overdue,true);
assert.equal(overdueContact.caseOverdue,false);
for (const key of ["cleared","invalid"]) {
  const profile = contactProfile(key);
  assert.equal(profile.tasks.length,0,"A cleared or invalid latest date cannot resurrect an old check");
  assert.equal(profile.workload,false);
  assert.equal(profile.unassigned,false);
}
const agency = contactProfile("agency");
assert.equal(agency.latestContact.id,"general","A newer agency contact does not replace applicant follow-up");
assert.equal(agency.contactCount,3);
assert.equal(agency.tasks.length,2);
assert.equal(agency.tasks.filter(task=>task.type==="contact").length,1);
assert.equal(agency.tasks.find(task=>task.type==="contact").dueDate,"2026-11-26");
assert.equal(agency.tasks.find(task=>task.type==="referral").dueDate,"2026-11-24","The backend-maintained referral date is authoritative");
assert.equal(agency.tasks.find(task=>task.type==="referral").referralId,"ref-agency");
assert.equal(agency.overdue,false,"Historical agency log dates do not create overdue tasks");
const agencyOnly = contactProfile("agencyOnly");
assert.equal(agencyOnly.latestContact,null);
assert.equal(agencyOnly.tasks.length,1);
assert.equal(agencyOnly.tasks[0].type,"referral");
assert.equal(agencyOnly.tasks[0].referralId,"ref-only");
const contactSummary = JSON.parse(run("JSON.stringify(managementSummary(Object.values(contactFixtures),fixture.today))"));
assert.equal(contactSummary.active,0);
assert.equal(contactSummary.workloadCases,5);
assert.equal(contactSummary.unassigned,5);
assert.equal(contactSummary.overdue,1);
assert.equal(contactSummary.todayCases,2);
assert.equal(contactSummary.todayTasks,2);
assert.equal(contactSummary.tasks.length,6);
const contactSelected = query => JSON.parse(run(`JSON.stringify(managementSelect(Object.values(contactFixtures),new URLSearchParams(${JSON.stringify(query)}),fixture.today).map(record=>record.id))`));
assert.deepEqual(sorted(contactSelected("attention=today")),["CONTACT-AGENCY-ONLY","CONTACT-TODAY"]);
assert.deepEqual(contactSelected("attention=overdue"),["CONTACT-OVERDUE"]);
assert.equal(contactSelected("filter=workload&assignee=unassigned").length,5);
assert.equal(contactSelected("filter=active").length,0,"Follow-up does not reopen a completed case");
assert.equal(run("managementProfile({id:'no-contacts',stage:'complete',history:[],contactLog:{}},fixture.today).latestContact"),null);

// Exercise the product export against the same contact fixtures, without
// introducing a new worksheet or substituting text for the task's Excel date.
for (const file of ["site/vendor/xlsx.mini.min.js","site/management-exports.js"]) vm.runInContext(await readFile(new URL(file,root),"utf8"),context,{filename:file});
const contactWorkbook = run("createManagementWorkbook([contactFixtures.today],{homes:[],transits:[]},XLSX,{today:fixture.today})");
assert.equal(contactWorkbook.SheetNames.length,4);
assert.equal(contactWorkbook.Sheets["할일목록"].E2.v,"신청자 후속 확인");
assert.equal(contactWorkbook.Sheets["할일목록"].F2.v,"신청자 회신 확인");
assert.equal(contactWorkbook.Sheets["할일목록"].G2.t,"n");
assert.equal(contactWorkbook.Sheets["할일목록"].G2.z,"yyyy-mm-dd");
assert.equal(contactWorkbook.Sheets["할일목록"].J2.v,"CONTACT-TODAY:contact");
console.log("Management model verified: strict dates and Korean-day boundaries, deduplicated case/task counts, completed follow-up workload, applicant contact lifecycle and canonical agency dates, unassigned drill-downs, date cohorts, unknown creation dates, AI state and matching Excel task labels.");
