import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../site/housing-compare.js", import.meta.url), "utf8");
const memory = new Map();
const documentEvents = new Map();
const windowEvents = new Map();
const announcements = [];
const homes = [
  { id:"home-a",name:"Confirmed A",address:"Seocheon A",origin:"registered",verified:true,ready:true,deposit:1000000,rent:300000,bills:40000,places:2,from:"2026-12-01",checked:"2026-11-22" },
  { id:"home-b",name:"Reference B",address:"Seocheon B",origin:"research",rent:0,bills:0,deposit:0,source:"javascript:alert(1)" },
  { id:"home-a",name:"Duplicate public A",origin:"public",rent:1 },
  { id:"home-c",name:"Confirmed C",address:"Seocheon C",origin:"registered",verified:true,ready:true,deposit:0,rent:0,bills:0 }
];
const routes = [
  { id:"route-a",homeId:"home-a",work:"janghang",ready:true,name:"Verified round trip",outbound:"07:30",arrival:"08:00",inbound:"23:50",rideHome:45,cost:50000,walk:5,transfers:0 },
  { id:"route-b",homeId:"home-a",work:"janghang",ready:true,name:"Other verified route",outbound:"07:20",arrival:"08:00",inbound:"18:00",rideHome:60,cost:20000 },
  { id:"pending",homeId:"home-a",work:"janghang",ready:false,outbound:"07:30",arrival:"08:00",inbound:"18:00",rideHome:1,cost:0 },
  { id:"wrong-work",homeId:"home-a",work:"elsewhere",ready:true,outbound:"07:30",arrival:"08:00",inbound:"18:00",rideHome:0,cost:0 },
  { id:"free-verified",homeId:"home-c",work:"janghang",ready:true,outbound:"07:30",arrival:"08:00",inbound:"18:00",rideHome:0,cost:0 }
];
const context = vm.createContext({
  URL,URLSearchParams,Date,Intl,console,uiLanguage:"ko",catalogEntries:()=>homes,
  publicCatalog:{loaded:true,loading:false,error:"",transits:routes},WORK_AREAS:{janghang:{ko:"장항",en:"Janghang"}},
  localStorage:{getItem:key=>memory.get(key)||null,setItem:(key,value)=>memory.set(key,value)},
  savedHomes:()=>new Set(["home-a"]),readRoute:()=>({path:"/compare",params:new URLSearchParams("work=janghang")}),
  render:()=>{},announce:message=>announcements.push(message),
  document:{addEventListener:(type,handler)=>documentEvents.set(type,handler),getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},
  window:{scrollY:0,scrollTo:()=>{},addEventListener:(type,handler)=>windowEvents.set(type,handler)}
});
vm.runInContext(source,context);
const evaluate = expression => vm.runInContext(expression,context);

assert.equal(evaluate("housingCompareCatalog().size"),3,"Catalog IDs are deduplicated");
assert.equal(evaluate("housingCompareCatalog().get('home-a').name"),"Confirmed A","A public duplicate cannot replace staff-verified information");
assert.equal(evaluate("housingCompareColumn('home-a',new URLSearchParams('work=janghang')).monthly"),390000);
assert.equal(evaluate("housingCompareColumn('home-a',new URLSearchParams()).monthly"),null,"Unknown travel cost must not become zero");
assert.equal(evaluate("housingCompareColumn('home-b',new URLSearchParams('work=janghang')).rent"),null,"Reference listing prices are not confirmed residential costs");
assert.equal(evaluate("housingCompareColumn('home-c',new URLSearchParams('work=janghang')).monthly"),0,"An explicitly verified zero remains a valid value");
assert.equal(evaluate("housingCompareRoutes(housingCompareCatalog().get('home-a'),'janghang').length"),2,"Only ready exact-home exact-work round trips count");
assert.equal(evaluate("housingCompareColumn('home-a',new URLSearchParams('work=janghang&compare-route-home-a=route-b')).monthly"),360000,"Route choices affect the cost comparison");
assert.equal(evaluate("housingCompareHomeArrival({inbound:'23:50',rideHome:45})"),"00:35 · 다음 날");
assert.equal(evaluate("housingCompareHomeArrival({inbound:'18:00',rideHome:null})"),null);
assert.equal(evaluate("housingCompareSafeUrl('javascript:alert(1)')"),"");
assert(evaluate("housingCompareLink('/apply',new URLSearchParams('work=janghang&workplaceId=abc&workLon=126.7&workLat=36.1&compare-route-home-a=route-b'),'home-a')").includes("workplaceId=abc"));
assert(!evaluate("housingCompareLink('/dashboard',new URLSearchParams('work=janghang&compare-route-home-a=route-b'),'home-a')").includes("compare-route-"));

evaluate("housingCompareWrite(['home-a','home-a','home-b']);initHousingCompareExperience();initHousingCompareExperience()");
const toggle = id => documentEvents.get("click")({target:{closest:selector=>selector==="[data-housing-compare-toggle]"?{dataset:{housingCompareToggle:id}}:null}});
toggle("home-c");
toggle("unavailable-home");
assert.equal(evaluate("housingCompareRead().length"),3);
assert.equal(announcements.at(-1),evaluate("housingCompareText('max')"),"The fourth selection explains the limit");
toggle("home-b");
assert.equal(evaluate("housingCompareRead().length"),2,"An existing selection toggles off");
evaluate("housingCompareWrite(['home-a','unavailable-home']);housingCompareMemory=null");
assert.equal(evaluate("housingCompareRead()[1]"),"unavailable-home","Unavailable IDs survive reload for explicit removal");
let html = evaluate("renderHousingComparePage(new URLSearchParams('work=janghang'))");
assert(html.includes("현재 목록에서 찾을 수 없는 집"));
assert(html.includes('data-housing-compare-remove="unavailable-home"'));
evaluate("uiLanguage='zh'");
html = evaluate("renderHousingComparePage(new URLSearchParams('work=janghang'))");
assert(html.includes('lang="en"'));
assert(html.includes("English is shown"));
assert.equal(documentEvents.size,2,"Delegated handlers are installed once");
assert.equal(windowEvents.size,1);
console.log("Housing comparison verified: current-catalog deduplication, confirmed totals, unknown and explicit zero costs, exact route matching, overnight arrival, route choices, safe provenance URLs, context links, max-three feedback, persistence, stale removal and language fallback.");
