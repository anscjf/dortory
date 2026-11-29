import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const context = vm.createContext({Date,Intl,Math,console,uiLanguage:"ko",localeIntl:()=>"ko-KR",uiTextFor:ko=>ko});
const root = new URL("../",import.meta.url);
vm.runInContext(await readFile(new URL("site/data.js",root),"utf8"),context,{filename:"site/data.js"});
const record = {id:"SC-CONSTRAINT",stage:"waiting",channel:"mobile",area:"janghang",people:2,budget:450000,workFrom:"08:30",workTo:"17:30",moveIn:"2026-12-01",moveOut:"2027-06-01",docs:{requested:[]},history:[]};
const home = {id:"HOME",name:"검증 주택",origin:"registered",ready:true,address:"검증용 주소",area:"janghang",from:"2026-11-01",until:"2027-12-31",places:4,deposit:2000000,rent:300000,bills:40000};
const route = {id:"ROUTE",homeId:"HOME",home:"janghang",work:"janghang",ready:true,seats:4,cost:10000,outbound:"08:00",arrival:"08:20",inbound:"18:15",rideHome:25};
function option(recordChanges={},homeChanges={},routeChanges={}) {
  context.testCase={...record,...recordChanges};
  context.testData={cases:[],homes:[{...home,...homeChanges}],transits:routeChanges===null?[]:[{...route,...routeChanges}]};
  return vm.runInContext("candidateOptions(testCase,testData)[0]",context);
}
const has = (candidate,reason) => candidate.reasons.includes(reason);

let result = option();
assert.equal(result.eligible,true);
assert.equal(result.outboundMinutes,20);
assert.equal(result.returnRideMinutes,25);
assert.equal(result.returnMinutes,70,"Existing wait-plus-return measure is preserved");
assert.equal(option({maxCommuteMinutes:30,depositBudget:2000000}).eligible,true,"Equal confirmed deposit and travel limits pass");
assert.equal(option({depositBudget:1999999}).eligible,false);
assert.equal(has(option({depositBudget:1999999}),"deposit"),true);
assert.equal(option({depositBudget:2000000}).eligible,true,"Deposit cap equality is inclusive");
assert.equal(has(option({depositBudget:0}),"deposit"),true,"Explicit zero is a real cap");
assert.equal(option({depositBudget:0},{deposit:0}).eligible,true);
assert.equal(has(option({depositBudget:0},{deposit:null}),"cost"),true,"An unknown deposit keeps the existing cost blocker");
assert.equal(has(option({depositBudget:0},{deposit:null}),"deposit"),false,"Unknown cost is not presented as a measured overrun");

result=option({maxCommuteMinutes:25});
assert.equal(result.eligible,true,"Shift waiting is separate from the measured one-way cap");
assert.equal(result.returnMinutes,70);
assert.equal(has(option({maxCommuteMinutes:24}),"commuteLimit"),true,"Return leg can independently exceed the cap");
assert.equal(has(option({maxCommuteMinutes:30},{},{outbound:"07:49"}),"commuteLimit"),true,"Outbound leg can independently exceed the cap");
for (const routeChanges of [{rideHome:null},{rideHome:"25"},{rideHome:-1},{rideHome:NaN},{outbound:""},{outbound:"25:00"},{outbound:"08:70"},{ready:false}]) {
  result=option({maxCommuteMinutes:30},{},routeChanges);
  assert.equal(result.eligible,false);
  assert.equal(has(result,"commuteUnknown"),true,"Unverified or unmeasured travel does not become zero: "+JSON.stringify(routeChanges));
}
assert.equal(has(option({maxCommuteMinutes:30},{},null),"commuteUnknown"),true);
assert.equal(has(option({maxCommuteMinutes:30},{},null),"route"),true);
result=option({maxCommuteMinutes:10},{},{rideHome:null});
assert.equal(has(result,"commuteLimit"),true);
assert.equal(has(result,"commuteUnknown"),true,"A known overrun and a missing leg are distinct facts");

result=option({workFrom:"00:30",workTo:"08:30",maxCommuteMinutes:30},{},{outbound:"23:40",arrival:"00:10",inbound:"09:00",rideHome:20});
assert.equal(result.outboundMinutes,30,"Clock interval crosses midnight in Korean local time");
assert.equal(result.returnRideMinutes,20);
assert.equal(result.returnMinutes,50);
assert.equal(result.eligible,true);
assert.equal(has(option({workFrom:"00:30",workTo:"08:30",maxCommuteMinutes:29},{},{outbound:"23:40",arrival:"00:10",inbound:"09:00",rideHome:20}),"commuteLimit"),true);
result=option({maxCommuteMinutes:0},{},{outbound:"08:20",arrival:"08:20",rideHome:0});
assert.equal(result.eligible,true,"Confirmed explicit zero-duration legs remain valid zero values");
assert.equal(result.outboundMinutes,0);
assert.equal(result.returnRideMinutes,0);

// Missing optional limits do not impose new completeness requirements on the
// existing matching workflow. Draft analysis facts alone are never canonical.
assert.equal(option({}, {}, {outbound:null,rideHome:null}).eligible,true);
assert.equal(option({depositBudget:null,maxCommuteMinutes:null},{},{outbound:null,rideHome:null}).eligible,true);
for (const value of [undefined,null,"0",-1,NaN,Infinity]) assert.equal(option({depositBudget:value,maxCommuteMinutes:value}).eligible,true);
assert.equal(option({intakeAnalysis:{result:{facts:{depositBudget:{value:0},maxCommuteMinutes:{value:0}}}}}).eligible,true);
result=option({depositBudget:1000000,maxCommuteMinutes:10,homeId:"HOME",transitId:"ROUTE"});
assert.equal(vm.runInContext("eligiblePlacement(testCase,testData)",context),undefined,"Earlier active selections are revalidated against applied canonical limits");
assert.equal(context.testCase.homeId,"HOME","Validation does not reset the selected home");
assert.equal(context.testCase.transitId,"ROUTE");
assert.equal(context.testCase.stage,"waiting");
assert.equal(option({depositBudget:0,maxCommuteMinutes:0},{origin:"public"}).reasons.join(","),"public","Reference listings remain unavailable for matching");

vm.runInContext(await readFile(new URL("site/views.js",root),"utf8"),context,{filename:"site/views.js"});
option({depositBudget:0,maxCommuteMinutes:0});
let html=vm.runInContext("caseInfo(testCase)",context);
assert(html.includes("보증금 한도"));
assert(html.includes("출근·귀가 각각 0분"));
assert(html.includes("대기시간 별도"));
context.testOption=option({depositBudget:1000000,maxCommuteMinutes:10});
html=vm.runInContext("staffCandidate(testOption,testCase,false)",context);
assert(html.includes("보증금 한도 초과"));
assert(html.includes("편도 운행 이동시간 한도 초과"));
assert(html.includes("출근 20분"));
assert(html.includes("귀가 25분"));
context.testOption=option({maxCommuteMinutes:30},{},{rideHome:null});
html=vm.runInContext("staffCandidate(testOption,testCase,false)",context);
assert(html.includes("편도 운행 이동시간 미확인"));
assert(html.includes("귀가 미확인"));
console.log("Housing constraints verified: applied deposit/one-way caps, inclusive and zero boundaries, unknown versus exceeded travel, overnight clock intervals, separate wait buffers, unchanged legacy cases, draft isolation, selection revalidation and staff explanations.");
