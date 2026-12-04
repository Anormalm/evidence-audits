/** Fixed-suite evaluation and portable reports. No key is retained in a report. */
import {buildRequest, runCase, compareAnswer, parseAnswer, MAX_OUTPUT_TOKENS, PROMPT_TEMPLATE_VERSION} from './model-client.mjs';

export const REPORT_SCHEMA = 'evidence-audits/evaluation-v1';
const AUDITS = ['none', 'partial', 'full'];
const range = (start, count) => Array.from({length: count}, (_, i) => 'R' + String(start + i).padStart(3, '0'));
export const SUITES = Object.freeze([
  {id:'quick',label:'Quick check',cohort:'fresh4',case_ids:['R001','R002','R013','R024'],request_count:12},
  {id:'sampled',label:'All sampled cases',cohort:'fresh4',case_ids:range(1,24),request_count:72},
  {id:'stress',label:'Designed stress cases',cohort:'stress8',case_ids:range(25,24),request_count:72},
].map(suite => Object.freeze({...suite, case_ids:Object.freeze(suite.case_ids)})));
const ROW_STATUSES = ['success','failed','cancelled','skipped'];
const RUN_STATUSES = ['running','completed','stopped','cancelled'];
const ACTIONS = ['true','false','abstain'];
const clone = value => JSON.parse(JSON.stringify(value));
const fail = message => {throw new Error(message);};
const finite = (value, low=0, high=Infinity) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
const text = (value, max=200) => typeof value === 'string' && value.length <= max;
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const auditName = audit => ({none:'Origins not checked',partial:'Some source links checked',full:'All source links checked'})[audit];
const actionName = action => ({true:'Treat as closed',false:'Treat as open',abstain:'Hold off'})[action];

function suiteById(id) {return SUITES.find(s => s.id === id) || fail('Choose a supported evaluation suite.');}
function cleanInput(input) {
  buildRequest({model:'validation/model',input});
  return {readings:[...input.readings],prior:input.prior,reliability:input.reliability,
    same_source:(input.same_source??[]).map(pair=>[...pair]),different_source:(input.different_source??[]).map(pair=>[...pair])};
}
function cleanReference(ref) {
  if (!ref || !finite(ref.lower,0,1) || !finite(ref.upper,0,1) || ref.lower>ref.upper || ref.abstention_cost!==0.2 || !ACTIONS.includes(ref.prescribed_action)) fail('A case has an invalid reference.');
  for (const key of ['lower_exact','upper_exact']) {
    if(!text(ref[key],80) || !/^\d+(?:\/\d+)?$/.test(ref[key])) fail('A reference needs exact fraction bounds.');
    const parts=ref[key].split('/').map(Number), value=parts.length===2?parts[0]/parts[1]:parts[0];
    const displayed=ref[key==='lower_exact'?'lower':'upper'];
    if(!Number.isFinite(value) || Math.abs(value-displayed)>1e-12) fail('Exact and numerical reference bounds disagree.');
  }
  const risks={true:1-ref.lower,false:ref.upper,abstain:0.2}, minimum=Math.min(...Object.values(risks));
  if(Math.abs(risks[ref.prescribed_action]-minimum)>1e-12) fail('The reference decision is not optimal.');
  return {lower:ref.lower,upper:ref.upper,lower_exact:ref.lower_exact,upper_exact:ref.upper_exact,
    abstention_cost:0.2,prescribed_action:ref.prescribed_action,
    optimal_actions:ACTIONS.filter(action=>Math.abs(risks[action]-minimum)<1e-12)};
}
function cleanUsage(usage) {
  const result={};for(const key of ['prompt_tokens','completion_tokens','total_tokens','cost']) if(finite(usage?.[key])) result[key]=usage[key];return result;
}
export function selectSuite(records, suiteId) {
  if(!Array.isArray(records)) fail('The reference dataset is unavailable.');
  const suite=suiteById(suiteId);
  return suite.case_ids.flatMap(caseId=>AUDITS.map(audit=>{
    const matches=records.filter(row=>row.case_id===caseId && row.audit_level===audit);
    if(matches.length!==1 || matches[0].cohort!==suite.cohort) fail('The fixed suite is incomplete or contains duplicate cases.');
    const row=matches[0];
    return {reference_id:caseId+'_'+audit,case_id:caseId,cohort:suite.cohort,audit_level:audit,
      input:cleanInput(row.input),reference:cleanReference(row.reference)};
  }));
}
function summarizeRows(rows) {
  const valid=rows.filter(row=>row.status==='success'), failed=rows.filter(row=>row.status==='failed').length,
    cancelled=rows.filter(row=>row.status==='cancelled').length, skipped=rows.filter(row=>row.status==='skipped').length;
  const costs=valid.filter(row=>finite(row.usage?.cost));
  return {planned:rows.length,attempted:valid.length+failed+cancelled,valid:valid.length,failed,cancelled,skipped,
    mean_endpoint_mae_pp:valid.length?valid.reduce((sum,row)=>sum+row.metrics.endpoint_mae_pp,0)/valid.length:null,
    mean_regret:valid.length?valid.reduce((sum,row)=>sum+row.metrics.regret,0)/valid.length:null,
    costly_decisions:valid.filter(row=>row.metrics.regret>0).length,
    reported_cost_usd:costs.length?costs.reduce((sum,row)=>sum+row.usage.cost,0):null,cost_coverage:costs.length};
}
function refresh(report) {
  report.summary={...summarizeRows(report.rows),by_audit:Object.fromEntries(AUDITS.map(audit=>[audit,summarizeRows(report.rows.filter(row=>row.audit_level===audit))]))};
  return report;
}
function dateString(now) {
  const date=now();const iso=date instanceof Date?date.toISOString():new Date(date).toISOString();return iso;
}
function createReport({records,suiteId,model,additionalInstruction='',datasetSha256,now}) {
  if(typeof datasetSha256!=='string' || !/^[a-f0-9]{64}$/.test(datasetSha256)) fail('A SHA-256 identifier for the reference dataset is required.');
  const rows=selectSuite(records,suiteId);
  const request=buildRequest({model,input:rows[0].input,additionalInstruction});
  return refresh({schema:REPORT_SCHEMA,synthetic:false,suite:clone(suiteById(suiteId)),dataset_sha256:datasetSha256,
    config:{model:request.model,additional_instruction:additionalInstruction.trim(),prompt_template_version:PROMPT_TEMPLATE_VERSION,max_output_tokens:MAX_OUTPUT_TOKENS},
    started_at:dateString(now),finished_at:null,status:'running',
    rows:rows.map(row=>({...row,status:'skipped'}))});
}
function safeError(error, timedOut, cancelled) {
  if(cancelled) return 'Request cancelled locally. OpenRouter may still finish and bill a request already received.';
  if(timedOut) return 'Request timed out after 90 seconds. OpenRouter may still finish and bill a request already received.';
  const message=String(error?.message??'');
  if(/authorize|permissions/.test(message)) return 'OpenRouter could not authorize the request. Check the key and its permissions.';
  if(/credit|spending limit/.test(message)) return 'The key has insufficient credit or reached its spending limit.';
  if(/rate.limit/i.test(message)) return 'OpenRouter rate-limited the request.';
  if(/1,024.token|output limit/.test(message)) return 'The model reached the 1,024-token output limit without a scored answer.';
  if(/declined/.test(message)) return 'The model declined the case.';
  if(/JSON|probability bounds|answer object|explanation|readable answer|supported decision/.test(message)) return 'The model did not return a valid answer in the requested format.';
  return 'The request failed. The run stopped without an automatic retry.';
}
async function oneRequest(args, timeoutMs, parentSignal) {
  if(parentSignal?.aborted)return {error:new Error('cancelled'),timedOut:false,cancelled:true};
  const controller=new AbortController();let timer, timedOut=false, abortListener;
  const stopped=new Promise((resolve,reject)=>{
    abortListener=()=>{controller.abort();reject(new Error('cancelled'));};
    if(parentSignal?.aborted) abortListener(); else parentSignal?.addEventListener('abort',abortListener,{once:true});
    timer=setTimeout(()=>{timedOut=true;controller.abort();reject(new Error('timeout'));},timeoutMs);
  });
  try {
    const result=await Promise.race([Promise.resolve().then(()=>{
      if(controller.signal.aborted)throw new Error('cancelled');
      return args.runCaseFn({...args.request,signal:controller.signal});
    }),stopped]);
    if(controller.signal.aborted) throw new Error('cancelled');
    return {result};
  } catch(error){return {error,timedOut,cancelled:parentSignal?.aborted===true};}
  finally{clearTimeout(timer);parentSignal?.removeEventListener('abort',abortListener);}
}

export async function runEvaluation({records,suiteId,apiKey,model,additionalInstruction='',datasetSha256,onProgress,signal,runCaseFn=runCase,now=()=>new Date(),timeoutMs=90000}={}) {
  if(typeof apiKey!=='string' || !apiKey.trim() || /[\r\n]/.test(apiKey)) fail('Enter your OpenRouter API key before starting.');
  if(typeof runCaseFn!=='function' || !finite(timeoutMs,1,90000)) fail('Invalid evaluation runner configuration.');
  const key=apiKey.trim();
  if((typeof additionalInstruction==='string' && key.length>=8 && additionalInstruction.includes(key)) || model===key) fail('Keep the key out of the model and instruction fields.');
  const report=createReport({records,suiteId,model,additionalInstruction,datasetSha256,now});
  const emit=()=>{refresh(report);if(onProgress)onProgress(clone(report));};emit();
  for(const row of report.rows){
    if(signal?.aborted){report.status='cancelled';break;}
    const outcome=await oneRequest({runCaseFn,request:{apiKey:key,model:report.config.model,input:clone(row.input),additionalInstruction:report.config.additional_instruction}},timeoutMs,signal);
    if(outcome.error){row.status=outcome.cancelled?'cancelled':'failed';row.error=safeError(outcome.error,outcome.timedOut,outcome.cancelled);report.status=outcome.cancelled?'cancelled':'stopped';emit();break;}
    try{
      const answer=parseAnswer(JSON.stringify(outcome.result?.answer));
      answer.explanation=answer.explanation.replaceAll(key,'[redacted]');
      row.answer=answer;row.metrics=compareAnswer(answer,row.reference);
      row.model=text(outcome.result.model,200)?outcome.result.model.replaceAll(key,'[redacted]'):report.config.model;
      row.usage=cleanUsage(outcome.result.usage);row.status='success';
    }catch(error){row.status='failed';row.error=safeError(error,false,false);report.status='stopped';emit();break;}
    emit();
  }
  if(report.rows.every(row=>row.status==='success'))report.status='completed';
  else if(report.status==='running')report.status=signal?.aborted?'cancelled':'stopped';
  report.finished_at=dateString(now);emit();return validateReport(report,records);
}

function checkTimestamp(value,nullable=false) {
  if(nullable&&value===null)return null;
  if(!text(value,40) || !Number.isFinite(Date.parse(value))) fail('The report has an invalid timestamp.');return value;
}
function checkComputed(supplied,computed,label) {
  if(supplied===undefined)return;
  if(!supplied || typeof supplied!=='object' || Array.isArray(supplied))fail(`Invalid ${label}.`);
  for(const [key,value] of Object.entries(computed)){
    if(value && typeof value==='object'){checkComputed(supplied[key],value,label);continue;}
    if(supplied[key]!==value)fail(`The report's ${label} does not match its recorded answers.`);
  }
}
export function validateReport(value, records=null) {
  if(!value || typeof value!=='object' || value.schema!==REPORT_SCHEMA || typeof value.synthetic!=='boolean')fail('This is not a supported Evidence Audits report.');
  const suite=suiteById(value.suite?.id);
  if(!equal(value.suite,suite) || !/^[a-f0-9]{64}$/.test(value.dataset_sha256??''))fail('The report has an invalid suite or dataset identifier.');
  if(!RUN_STATUSES.includes(value.status) || !Array.isArray(value.rows) || value.rows.length!==suite.request_count)fail('The report has an invalid status or case roster.');
  if(!value.config || value.config.prompt_template_version!==PROMPT_TEMPLATE_VERSION || value.config.max_output_tokens!==MAX_OUTPUT_TOKENS)fail('The report uses an unsupported prompt template or token limit.');
  if(typeof value.config.additional_instruction!=='string' || value.config.additional_instruction.length>1000)fail('The report has an invalid additional instruction.');
  const expected=records?selectSuite(records,suite.id):null;
  let encounteredUnscored=false,terminalRows=0;
  const rows=value.rows.map((row,index)=>{
    const caseId=suite.case_ids[Math.floor(index/3)],audit=AUDITS[index%3],id=caseId+'_'+audit;
    if(!row || row.reference_id!==id || row.case_id!==caseId || row.audit_level!==audit || row.cohort!==suite.cohort || !ROW_STATUSES.includes(row.status))fail('The report has a duplicate, reordered, or invalid case row.');
    const item={reference_id:id,case_id:caseId,cohort:suite.cohort,audit_level:audit,input:cleanInput(row.input),reference:cleanReference(row.reference),status:row.status};
    if(expected && (!equal(item.input,expected[index].input)||!equal(item.reference,expected[index].reference)))fail('The report input or reference differs from the current dataset.');
    if(row.status==='success'){
      if(encounteredUnscored)fail('A stopped report cannot contain later successful requests.');
      item.answer=parseAnswer(JSON.stringify(row.answer));item.metrics=compareAnswer(item.answer,item.reference);checkComputed(row.metrics,item.metrics,'case metrics');
      if(!text(row.model,200)||!row.model.trim())fail('A successful row needs a model identifier.');item.model=row.model;item.usage=cleanUsage(row.usage);
    }else{
      if(row.status!=='skipped'){if(encounteredUnscored)fail('A report can contain only one failed or cancelled request.');terminalRows++;if(!text(row.error,500)||!row.error)fail('A failed request needs a bounded error explanation.');item.error=row.error;}
      encounteredUnscored=true;
    }
    return item;
  });
  const req=buildRequest({model:value.config.model,input:rows[0].input,additionalInstruction:value.config.additional_instruction});
  const report=refresh({schema:REPORT_SCHEMA,synthetic:value.synthetic,suite:clone(suite),dataset_sha256:value.dataset_sha256,
    config:{model:req.model,additional_instruction:value.config.additional_instruction.trim(),prompt_template_version:PROMPT_TEMPLATE_VERSION,max_output_tokens:MAX_OUTPUT_TOKENS},
    started_at:checkTimestamp(value.started_at),finished_at:checkTimestamp(value.finished_at,true),status:value.status,rows});
  if(report.status==='completed' && report.summary.valid!==report.summary.planned)fail('A completed report must contain every answer.');
  if(report.status==='stopped' && (report.summary.failed!==1||terminalRows!==1))fail('A stopped report needs its failed request.');
  if(report.status==='cancelled' && (report.summary.failed || report.summary.valid===report.summary.planned))fail('A cancelled report must be incomplete and cannot contain a failed request.');
  if(report.status==='running' && terminalRows)fail('A running report cannot contain a terminal request.');
  if((report.status==='running')!==(report.finished_at===null))fail('Report status and completion time disagree.');
  if(report.finished_at!==null && Date.parse(report.finished_at)<Date.parse(report.started_at))fail('Report completion precedes its start time.');
  checkComputed(value.summary,report.summary,'summary');
  return report;
}

export function compareReports(baselineValue,candidateValue) {
  const baseline=validateReport(baselineValue),candidate=validateReport(candidateValue);
  if(baseline.synthetic!==candidate.synthetic)fail('Illustrative sample reports cannot be compared with real model runs.');
  if(baseline.dataset_sha256!==candidate.dataset_sha256 || baseline.suite.id!==candidate.suite.id)fail('Choose reports from the same dataset and fixed suite.');
  if(baseline.config.prompt_template_version!==candidate.config.prompt_template_version || baseline.config.max_output_tokens!==candidate.config.max_output_tokens)fail('Choose reports with the same template and output-token limit.');
  const paired=[];let baselineInvalid=0,candidateInvalid=0;
  for(let i=0;i<baseline.rows.length;i++){
    const before=baseline.rows[i],after=candidate.rows[i];
    if(before.reference_id!==after.reference_id || !equal(before.input,after.input) || !equal(before.reference,after.reference))fail('The two reports contain different case inputs or reference answers.');
    if(before.status!=='success')baselineInvalid++;if(after.status!=='success')candidateInvalid++;
    if(before.status==='success'&&after.status==='success')paired.push({reference_id:before.reference_id,case_id:before.case_id,audit_level:before.audit_level,
      before:{endpoint_mae_pp:before.metrics.endpoint_mae_pp,regret:before.metrics.regret},after:{endpoint_mae_pp:after.metrics.endpoint_mae_pp,regret:after.metrics.regret},
      delta:{endpoint_mae_pp:after.metrics.endpoint_mae_pp-before.metrics.endpoint_mae_pp,regret:after.metrics.regret-before.metrics.regret}});
  }
  const stats=which=>({mean_endpoint_mae_pp:paired.length?paired.reduce((s,p)=>s+p[which].endpoint_mae_pp,0)/paired.length:null,
    mean_regret:paired.length?paired.reduce((s,p)=>s+p[which].regret,0)/paired.length:null,costly_decisions:paired.filter(p=>p[which].regret>0).length});
  const before=stats('before'),after=stats('after');
  return {synthetic:baseline.synthetic,paired_valid:paired.length,planned:baseline.rows.length,excluded:baseline.rows.length-paired.length,
    baseline_invalid:baselineInvalid,candidate_invalid:candidateInvalid,before,after,
    delta:{mean_endpoint_mae_pp:paired.length?after.mean_endpoint_mae_pp-before.mean_endpoint_mae_pp:null,mean_regret:paired.length?after.mean_regret-before.mean_regret:null,costly_decisions:after.costly_decisions-before.costly_decisions},
    rows:paired,interpretation:'Deltas are candidate minus baseline on paired valid answers only. Negative values mean lower error or loss. These are descriptive results from one completion per problem, not a significance test.'};
}

export function sampleReport(records,datasetSha256) {
  const now=()=>new Date('2026-12-04T00:00:00Z');
  const report=createReport({records,suiteId:'quick',model:'illustrative/simulated',datasetSha256,now});report.synthetic=true;
  report.rows.forEach((row,index)=>{
    const shift=index%4===0?0.06:0;
    const answer={lower:Math.min(1,row.reference.lower+shift),upper:Math.min(1,row.reference.upper+shift),
      action:index%5===0?(row.reference.prescribed_action==='true'?'false':'true'):row.reference.prescribed_action,
      explanation:'Synthetic illustration of the report format. This answer was constructed locally, not produced by a model.'};
    row.status='success';row.answer=answer;row.model='illustrative/simulated';row.usage={};row.metrics=compareAnswer(answer,row.reference);
  });report.status='completed';report.finished_at=dateString(now);refresh(report);return validateReport(report,records);
}
const pct=value=>(100*value).toFixed(2)+'%';
const display=value=>value===null?'—':Number(value).toFixed(3);
const rangeText=answer=>answer.lower===answer.upper?pct(answer.lower):pct(answer.lower)+'–'+pct(answer.upper);
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const md=value=>String(value).replace(/[\\`*_{}\[\]()#+.!|<>]/g,'\\$&').replace(/\r?\n/g,' ');
export function reportMarkdown(value) {
  const r=validateReport(value),s=r.summary;
  const lines=['# Evidence Audits evaluation report','',r.synthetic?'**ILLUSTRATIVE SAMPLE — locally constructed answers, not model measurements.**':'Exploratory model evaluation; separate from the frozen paper results.','',
    `Model: ${md(r.config.model)}`,`Suite: ${r.suite.label} (${r.suite.cohort})`,`Status: ${r.status}`,`Started: ${r.started_at}`,`Finished: ${r.finished_at??'in progress'}`,'',
    `Valid answers: ${s.valid}/${s.planned}; failed: ${s.failed}; cancelled: ${s.cancelled}; skipped: ${s.skipped}.`,
    `Mean probability-bound error on valid answers: ${display(s.mean_endpoint_mae_pp)} percentage points.`,
    `Mean extra worst-case loss on valid answers: ${display(s.mean_regret)}.`,
    `Costly decisions: ${s.valid?s.costly_decisions+'/'+s.valid:'not scored (no valid answers)'}.`,
    `Reported cost: ${s.reported_cost_usd===null?'unavailable':'$'+s.reported_cost_usd.toFixed(6)} (${s.cost_coverage}/${s.attempted} attempted requests have returned cost information).`,'',
    '## Case results','', '| Case | Source check | Status | Model range | Reference range | Bound error (pp) | Extra loss |','| --- | --- | --- | --- | --- | --- | --- |'];
  for(const row of r.rows) lines.push(`| ${row.case_id} | ${auditName(row.audit_level)} | ${row.status} | ${row.answer?rangeText(row.answer):'—'} | ${rangeText(row.reference)} | ${row.metrics?display(row.metrics.endpoint_mae_pp):'—'} | ${row.metrics?display(row.metrics.regret):'—'} |`);
  lines.push('','## Interpretation','', 'The source model assumes exact copying, accurate audits, common symmetric source reliability, and the supplied binary-event prior. Probability-bound error averages the absolute errors of the two endpoints. Extra loss compares the chosen action with the best action under the reference interval; an equally good action at a tie has zero extra loss.','',
    'All summary metrics use valid answers only. Missing, failed, cancelled, and skipped requests are not zero-error answers. Three source checks for the same case are related observations. One completion per problem does not establish overall model quality or statistical significance. Costs returned for successful responses may omit charges for failed or cancelled requests.','',
    '## Reproduction','',`Dataset SHA-256: ${r.dataset_sha256}`,`Prompt template: ${r.config.prompt_template_version}`,`Output-token limit: ${r.config.max_output_tokens}`,`Additional instruction: ${md(r.config.additional_instruction)||'(none)'}`,'',
    'Keep the JSON report for inputs, exact references, model answers, usage, and paired comparisons.');
  for(const row of r.rows.filter(row=>row.error||row.answer))lines.push('',`### ${row.reference_id}`,row.error?md(row.error):`${actionName(row.answer.action)}. ${md(row.answer.explanation)}`);
  return lines.join('\n')+'\n';
}
export function reportHtml(value) {
  const r=validateReport(value),s=r.summary,e=escapeHtml;
  const rows=r.rows.map(row=>`<tr><th scope="row">${e(row.case_id)}</th><td>${e(auditName(row.audit_level))}</td><td>${e(row.status)}</td><td>${row.answer?e(rangeText(row.answer)):'—'}</td><td>${e(rangeText(row.reference))}</td><td>${row.metrics?display(row.metrics.endpoint_mae_pp):'—'}</td><td>${row.metrics?display(row.metrics.regret):'—'}</td></tr>`).join('');
  const details=r.rows.filter(row=>row.error||row.answer).map(row=>`<details><summary>${e(row.reference_id)} · ${e(row.status)}</summary><p>${row.error?e(row.error):e(actionName(row.answer.action)+'. '+row.answer.explanation)}</p></details>`).join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>Evidence Audits evaluation report</title><style>body{max-width:1100px;margin:40px auto;padding:0 24px;font:17px/1.5 'Times New Roman',serif;color:#24332f}h1,h2{font-weight:normal}h1{font-size:36px}h2{margin-top:28px}.notice{padding:14px;background:#edf2ed;border-left:3px solid #285b48}.meta{color:#56635c;overflow-wrap:anywhere}.stats{display:flex;gap:30px;flex-wrap:wrap}.stats strong{font-size:25px;display:block}.table{overflow-x:auto}table{border-collapse:collapse;min-width:750px;width:100%;font-size:14px}th,td{text-align:left;padding:9px;border-bottom:1px solid #dce3de}details{padding:10px 0;border-bottom:1px solid #dce3de}summary{cursor:pointer}p,details{overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}@media print{body{margin:0;padding:0}.table{overflow:visible}table{min-width:0}details{break-inside:avoid}}</style><body><h1>Evidence Audits evaluation report</h1><p class="notice">${r.synthetic?'ILLUSTRATIVE SAMPLE — locally constructed answers, not model measurements.':'Exploratory model evaluation. These results are separate from the frozen paper results.'}</p><p class="meta">${e(r.config.model)} · ${e(r.suite.label)} · ${e(r.status)}<br>Started ${e(r.started_at)} · Finished ${e(r.finished_at??'in progress')}</p><div class="stats"><p><strong>${s.valid}/${s.planned}</strong>valid answers</p><p><strong>${display(s.mean_endpoint_mae_pp)} pp</strong>mean bound error</p><p><strong>${s.valid?s.costly_decisions+'/'+s.valid:'—'}</strong>costly decisions</p><p><strong>${display(s.mean_regret)}</strong>mean extra loss</p></div><p>${s.failed} failed · ${s.cancelled} cancelled · ${s.skipped} skipped. Metrics use valid answers only.</p><p>Reported cost: ${s.reported_cost_usd===null?'unavailable':'$'+s.reported_cost_usd.toFixed(6)}. Cost information returned for ${s.cost_coverage}/${s.attempted} attempted requests; failed or cancelled requests may still be billed.</p><h2>Case results</h2><div class="table"><table><thead><tr><th>Case</th><th>Source check</th><th>Status</th><th>Model range</th><th>Reference range</th><th>Bound error (pp)</th><th>Extra loss</th></tr></thead><tbody>${rows}</tbody></table></div><h2>What these numbers mean</h2><p>Bound error averages the two endpoint errors in percentage points. Extra loss measures the additional worst-case cost of the chosen decision; equally good decisions at a tie have zero extra loss. The model assumes exact copying, accurate audits, shared symmetric reliability, and the supplied event prior.</p><p>Failed, cancelled, and skipped requests are not zero-error answers. The three source checks for each case are related observations. This is one completion per problem and does not establish overall model quality or statistical significance.</p><h2>Answers and explanations</h2>${details}<h2>Reproduction</h2><p class="meta">Dataset SHA-256: ${e(r.dataset_sha256)}<br>Prompt template: ${e(r.config.prompt_template_version)}<br>Output-token limit: ${r.config.max_output_tokens}</p><p>Additional instruction: ${e(r.config.additional_instruction||'(none)')}</p><p>Keep the companion JSON report for the full inputs, exact references, answers, usage, and paired comparisons.</p></body></html>`;
}
