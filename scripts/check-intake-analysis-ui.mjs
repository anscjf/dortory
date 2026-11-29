// Browser integration checks. Every API write is intercepted before it leaves
// this isolated page. Neither the real provider nor the database is called.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const binary = process.env.AGENT_BROWSER_BINARY || (process.platform === "win32" ? join(process.env.APPDATA,"npm/node_modules/agent-browser/bin/agent-browser-win32-x64.exe") : "agent-browser");
const session = "analysis-state-qa";
const baseIndex = process.argv.indexOf("--base-url");
const base = baseIndex >= 0 ? process.argv[baseIndex+1] : "http://127.0.0.1:4183";
assert(["127.0.0.1","localhost"].includes(new URL(base).hostname),"Run UI checks only against a local preview.");
function browser(...args) {
  let output;
  let result;
  try {
    output = execFileSync(binary,["--session",session,"--json",...args],{encoding:"utf8",maxBuffer:2_000_000,timeout:30000});
  } catch (error) {
    // On Windows a newly launched daemon can retain an inherited pipe after
    // the CLI has already exited successfully. Accept only that exact case;
    // an unfinished action, nonzero exit or incomplete JSON remains a failure.
    if (process.platform !== "win32" || error?.code !== "ETIMEDOUT" || error.status !== 0) throw error;
    output = typeof error.stdout === "string" ? error.stdout : error.stdout?.toString("utf8");
    try { result = JSON.parse(output?.trim() || ""); } catch { throw error; }
    if (result?.success !== true) throw error;
    console.warn("Recovered a completed agent-browser command after a Windows daemon pipe timeout.");
  }
  result ??= JSON.parse(output.trim());
  assert.equal(result.success,true,result.error || output);
  return result.data;
}
function evaluate(body) { return browser("eval","--base64",Buffer.from(`(async()=>{${body}})()`).toString("base64")).result; }

try {
  // Keep the development preview's reload poll stable from the first page load,
  // even when another agent saves an unrelated watched stylesheet during QA.
  browser("network","route","**/__preview/version","--body",JSON.stringify({version:"analysis-state-qa"}));
  browser("open",base+"/#/staff/cases/SC-031/history");
  browser("wait","[data-case-analysis]");
  evaluate(`
    const originalFetch=window.fetch.bind(window);
    const state=window.__analysisUiQa={base:{revision:workspaceRevision,database:structuredClone(adminDatabase),availability:registryAvailability},posts:[],gets:0,mode:'immediate',getFail:false};
    state.id=context.caseId; state.otherId=state.base.database.cases.find(record=>record.id!==state.id).id;
    state.base.database.cases.find(record=>record.id===state.id).intakeAnalysis=null;
    window.fetch=async(input,options={})=>{
      const url=new URL(typeof input==='string'?input:input.url,location.href);
      const method=String(options.method||input?.method||'GET').toUpperCase();
      if(url.pathname==='/api/workspace'){
        if(method==='POST'){
          const body=JSON.parse(options.body); if(!['analyze-case','confirm-case-analysis'].includes(body.action))throw Error('Unexpected API write blocked');
          state.posts.push(body);
          if(state.mode==='deferred')return await new Promise(resolve=>{state.resolvePost=resolve});
          return Response.json(state.response);
        }
        if(method==='GET'){
          state.gets++; return state.getFail?Response.json({error:'Mock workspace reload failed'},{status:503}):Response.json(state.workspace);
        }
        throw Error('Unexpected workspace write blocked');
      }
      if(!['GET','HEAD'].includes(method))throw Error('All non-test writes are blocked');
      return originalFetch(input,options);
    };
    state.reset=()=>{
      adminDatabase=structuredClone(state.base.database);database=adminDatabase;workspaceRevision=state.base.revision;
      dirtyForms.clear();caseAnalysisDrafts.clear();caseAnalysisRequests.clear();writingCaseStep=false;writingWorkspace=false;pendingWorkspace=null;
      state.posts=[];state.gets=0;state.getFail=false;state.mode='immediate';render(false);
    };
    state.record=(reviewed=false)=>{
      const record=structuredClone(state.base.database.cases.find(record=>record.id===state.id));
      record.intakeAnalysis={id:'11111111-1111-4111-8111-111111111111',provider:'mock',model:'browser-state-test',sourceText:'모의 분석 원문',createdAt:new Date().toISOString(),reviewedAt:reviewed?new Date().toISOString():null,reviewedBy:reviewed?'mock-reviewer':'',result:{summary:'모의 분석 저장 결과',facts:Object.fromEntries(Object.keys(CASE_ANALYSIS_FIELDS).map(key=>[key,{value:null,evidence:''}])),needs:[],questions:['모의 확인 질문'],calculated:{shiftSpanMinutes:null,daysUntilMoveIn:null}}};
      record.history.push({kind:reviewed?'analysisConfirmed':'analysisCreated',detail:reviewed?'모의 검토 완료 이력':'모의 분석 생성 이력',actor:'mock-reviewer',at:new Date().toISOString()});return record;
    };
    state.historyHas=(action,detail)=>{
      const history=document.querySelector('details.case-history');
      const entry=history.querySelector('.history-list li');
      return history.open && entry.querySelector('strong').textContent === action
        && entry.querySelector('.history-actor').textContent === 'mock-reviewer'
        && Boolean(entry.querySelector('time[datetime]')) && !entry.textContent.includes(detail);
    };
    state.prepare=()=>{
      const root=document.querySelector('[data-case-analysis]');const form=root.querySelector('[data-analysis-form]');
      form.elements.namedItem('text').value='분석 상태 검증을 위한 모의 원문';form.dispatchEvent(new Event('input',{bubbles:true}));
      state.pending=caseAnalysisSubmit(root,form.querySelector('[type=submit]'));return root;
    };
    state.reset();return {ready:true,revision:workspaceRevision};
  `);

  const started = evaluate(`const q=__analysisUiQa;q.mode='deferred';q.response={record:q.record(),revision:q.base.revision+1};const root=q.prepare();return {pending:caseAnalysisRequests.has(q.id),busy:writingCaseStep,disabled:[...root.querySelectorAll('button,textarea')].every(control=>control.disabled)};`);
  assert.deepEqual(started,{pending:true,busy:true,disabled:true});
  evaluate(`window.confirm=()=>true;location.hash='/staff/cases/'+__analysisUiQa.otherId+'/history';return true;`);
  browser("wait",'[data-case-analysis="SC-032"]');
  evaluate(`location.hash='/staff/cases/'+__analysisUiQa.id+'/history';return true;`);
  browser("wait",'[data-case-analysis="SC-031"]');
  const remounted = evaluate(`const root=document.querySelector('[data-case-analysis]');return {busy:root.getAttribute('aria-busy'),disabled:[...root.querySelectorAll('button,textarea')].every(control=>control.disabled),text:root.querySelector('textarea').value};`);
  assert.equal(remounted.busy,"true");
  assert.equal(remounted.disabled,true);
  assert.equal(remounted.text,"분석 상태 검증을 위한 모의 원문");
  const finished = evaluate(`const q=__analysisUiQa;q.resolvePost(Response.json(q.response));await q.pending;const root=document.querySelector('[data-case-analysis]');return {updated:root.querySelector('[data-analysis-result]').textContent.includes('모의 분석 저장 결과'),history:q.historyHas('상담 분석 초안 저장','모의 분석 생성 이력'),unknownLabel:document.querySelector('.history-list').textContent.includes('undefined'),dirty:dirtyForms.has(root.querySelector('form').id),disabled:root.querySelector('textarea').disabled,pending:caseAnalysisRequests.size};`);
  assert.deepEqual(finished,{updated:true,history:true,unknownLabel:false,dirty:false,disabled:false,pending:0});

  const replay = evaluate(`
    const q=__analysisUiQa;q.reset();const record=q.record();q.workspace=structuredClone(q.base);q.workspace.revision+=4;
    q.workspace.database.cases=q.workspace.database.cases.map(row=>row.id===q.id?record:row.id===q.otherId?{...row,assigned:'다른 담당자의 최신 배정'}:row);
    q.response={record,revision:q.workspace.revision,replayed:true};q.prepare();await q.pending;
    return {gets:q.gets,version:workspaceRevision,expected:q.workspace.revision,other:adminDatabase.cases.find(row=>row.id===q.otherId).assigned,dirty:dirtyForms.size};
  `);
  assert.equal(replay.gets,1);
  assert.equal(replay.version,replay.expected);
  assert.equal(replay.other,"다른 담당자의 최신 배정");
  assert.equal(replay.dirty,0);

  const failed = evaluate(`const q=__analysisUiQa;q.reset();q.getFail=true;q.prepare();await q.pending;const root=document.querySelector('[data-case-analysis]');return {version:workspaceRevision,expected:q.base.revision,hasDraft:caseAnalysisDrafts.has(root.querySelector('form').id),dirty:dirtyForms.has(root.querySelector('form').id),text:root.querySelector('textarea').value,error:root.querySelector('[data-analysis-error]').textContent,disabled:root.querySelector('textarea').disabled,requestId:q.posts[0].requestId};`);
  assert.equal(failed.version,failed.expected);
  assert.equal(failed.hasDraft,true);
  assert.equal(failed.dirty,true);
  assert.equal(failed.text,"분석 상태 검증을 위한 모의 원문");
  assert.equal(failed.error,"Mock workspace reload failed");
  assert.equal(failed.disabled,false);
  const retried = evaluate(`const q=__analysisUiQa;q.getFail=false;q.prepare();await q.pending;return {version:workspaceRevision,expected:q.workspace.revision,reused:q.posts[0].requestId===q.posts[1].requestId,dirty:dirtyForms.size,other:adminDatabase.cases.find(row=>row.id===q.otherId).assigned};`);
  assert.equal(retried.version,retried.expected);
  assert.equal(retried.reused,true);
  assert.equal(retried.dirty,0);
  assert.equal(retried.other,"다른 담당자의 최신 배정");

  const confirmed = evaluate(`const q=__analysisUiQa;const record=q.record(true);q.response={record,revision:workspaceRevision+1};const root=document.querySelector('[data-case-analysis]');await caseAnalysisSubmit(root,root.querySelector('[data-analysis-confirm]'),record.intakeAnalysis.id);return {reviewed:document.querySelector('.analysis-status').textContent,history:q.historyHas('상담 분석 검토 완료','모의 검토 완료 이력'),unknownLabel:document.querySelector('.history-list').textContent.includes('undefined'),confirmButtons:document.querySelectorAll('[data-analysis-confirm]').length};`);
  assert.equal(confirmed.reviewed,"담당자 검토 완료");
  assert.equal(confirmed.history,true);
  assert.equal(confirmed.unknownLabel,false);
  assert.equal(confirmed.confirmButtons,0);
  console.log("Analysis browser state verified with mocked API responses only: pending route remount stays disabled, current DOM/history refresh, global replay snapshot reconciliation, failed reload retains version/draft, same-request retry and confirmed-review state.");
} finally {
  browser("close");
}
