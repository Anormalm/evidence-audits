import {buildRequest} from './model-client.mjs';
import {selectSuite, runEvaluation, validateReport, compareReports, sampleReport, reportHtml, reportMarkdown} from './evaluation.mjs';

const $ = id => document.getElementById(id);
const auditNames = {none:'Origins unknown',partial:'Some origins checked',full:'All origins checked'};
const decisions = {true:'Treat the bridge as closed',false:'Treat the bridge as open',abstain:'Hold off on a decision'};
let records = [], datasetHash = '', currentReport = null, baselineReport = null, active = null;
const number = (value,digits=3) => typeof value==='number' && Number.isFinite(value)?(digits===0?value.toFixed(0):value.toFixed(digits).replace(/\.?0+$/,'')):'—';
const probability = value => `${(value*100).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1')}%`;
const range = value => value.lower===value.upper?probability(value.lower):`${probability(value.lower)}–${probability(value.upper)}`;
const setText = (id,value) => {$(id).textContent=value;};
function status(text,state=''){setText('run-status',text);$('run-status').dataset.state=state;}
function cell(row,text,header=false){const el=document.createElement(header?'th':'td');if(header)el.scope='row';el.textContent=String(text);row.append(el);}
function updateSetup(){
  const suiteId=$('suite').value, selected=selectSuite(records,suiteId),count=selected.length;
  setText('suite-description',suiteId==='quick'?'Four fixed sampled cases, each with three source checks. A small diagnostic starting point.':suiteId==='sampled'?'All 24 sampled four-website cases, each with three source checks.':'All 24 designed eight-website stress cases, each with three source checks.');
  setText('request-count',`${count} requests`);
  setText('cost-note',`This run makes up to ${count} requests, each capped at 1,024 output tokens (${(count*1024).toLocaleString()} output tokens in total, plus input tokens). OpenRouter bills your account at the selected model’s rate. The run stops at the first failed request; partial results remain downloadable.`);
  $('run').textContent=`Run ${count} requests`;
  try{setText('prompt-preview',JSON.stringify(buildRequest({model:$('model').value.trim()||'your-selected-model',input:selected[0].input,additionalInstruction:$('instruction').value}).messages,null,2));}
  catch{setText('prompt-preview','Enter a valid model ID and an instruction of at most 1,000 characters to preview the request.');}
}
function busy(value){
  for(const id of ['run','model','key','suite','instruction','show-sample','baseline-file']) $(id).disabled=value;
  $('stop').hidden=!value;
  if(value)$('run').textContent='Evaluation running…';else updateSetup();
}
function requestDetails(row){
  const details=document.createElement('details');details.className='case-row';
  const summary=document.createElement('summary'),title=document.createElement('span'),metric=document.createElement('span');
  title.textContent=`${row.case_id} · ${auditNames[row.audit_level]}`;
  metric.textContent=row.status==='success'?`Range error: ${number(row.metrics.endpoint_mae_pp)} pp`:row.status==='skipped'?'Not run':row.status==='cancelled'?'Cancelled':'Request failed';summary.append(title,metric);details.append(summary);
  const content=document.createElement('div');
  const add=(text,klass='')=>{const p=document.createElement('p');p.className=klass;p.textContent=text;content.append(p);};
  if(row.status==='success'){
    add(`Model: ${range(row.answer)}. Reference: ${range(row.reference)}.`);
    add(`${decisions[row.answer.action]}. `+(row.metrics.optimal_action?'This is an optimal choice under the stated costs.':`Extra worst-case loss: ${number(row.metrics.regret,4)}.`));
    add(row.answer.explanation,'quote');add(`Model returned by the provider: ${row.model}`,'small');
  }else{add(row.error||'This request was not sent.');}
  details.append(content);return details;
}
function renderComparison(){
  $('comparison').hidden=true;
  if(!baselineReport||!currentReport){setText('compare-status','');return;}
  try{
    const result=compareReports(baselineReport,currentReport);
    setText('compare-status',`Matched ${result.paired_valid} valid answer pairs.`);
    const delta=result.delta.mean_endpoint_mae_pp;
    setText('comparison-summary',result.paired_valid===0?'There are no paired valid answers to compare.':Math.abs(delta)<1e-9?'The average range error is unchanged on the paired valid answers.':`On paired valid answers, average range error ${delta<0?'decreased':'increased'} by ${number(Math.abs(delta))} percentage points.`);
    $('comparison-rows').replaceChildren();
    for(const [label,key,digits] of [['Range error (pp)','mean_endpoint_mae_pp',3],['Extra worst-case loss','mean_regret',4],['Costly choices','costly_decisions',0]]){
      const tr=document.createElement('tr');cell(tr,label,true);cell(tr,number(result.before[key],digits));cell(tr,number(result.after[key],digits));const change=result.delta[key];cell(tr,typeof change==='number'?`${change>0?'+':''}${number(change,digits)}`:'—');$('comparison-rows').append(tr);
    }
    const excluded=typeof result.excluded==='number'?result.excluded:currentReport.rows.length-result.paired_valid;
    setText('comparison-scope',`${excluded} planned answer pair${excluded===1?' was':'s were'} excluded because at least one run lacked a valid answer. Previous: ${baselineReport.config.model}. Current: ${currentReport.config.model}. ${baselineReport.config.additional_instruction===currentReport.config.additional_instruction?'The additional instruction is unchanged.':'The additional instruction differs.'} These are descriptive differences from one completion per problem, not a significance test.`);
    $('comparison').hidden=false;
  }catch(error){setText('compare-status',error.message);}
}
function renderReport(report){
  currentReport=report;$('report').hidden=false;
  const summary=report.summary;
  setText('report-status',report.synthetic?'Simulated example':({running:'In progress',completed:'Completed',stopped:'Stopped early',cancelled:'Cancelled'}[report.status]||report.status));
  $('report-status').classList.toggle('sample',report.synthetic);$('sample-notice').hidden=!report.synthetic;
  setText('report-meta',`${report.suite.label} · ${report.config.model} · Started ${report.started_at}`);
  setText('valid-count',`${summary.valid}/${summary.planned}`);setText('range-error',number(summary.mean_endpoint_mae_pp));setText('costly-count',`${summary.costly_decisions}/${summary.valid}`);
  setText('report-summary',`${summary.attempted} of ${summary.planned} requests attempted: ${summary.valid} valid answers, ${summary.failed} failed, ${summary.cancelled} cancelled, and ${summary.skipped} not run. Scores summarize valid answers only. Missing answers remain visible below.`);
  const cost=summary.reported_cost_usd;
  setText('cost-summary',report.synthetic?'This example used no API credits.':`Provider-reported cost captured in this report: ${typeof cost==='number'?'$'+cost.toFixed(6):'unavailable'}. A missing cost is not evidence that a request was free; check your OpenRouter activity for billing.`);
  $('audit-rows').replaceChildren();
  for(const audit of ['none','partial','full']){const row=summary.by_audit[audit],tr=document.createElement('tr');cell(tr,auditNames[audit],true);cell(tr,`${row.valid}/${row.planned}`);cell(tr,number(row.mean_endpoint_mae_pp));cell(tr,`${row.costly_decisions}/${row.valid}`);$('audit-rows').append(tr);}
  const valid=report.rows.filter(row=>row.status==='success').sort((a,b)=>b.metrics.endpoint_mae_pp-a.metrics.endpoint_mae_pp||b.metrics.regret-a.metrics.regret);
  $('priority-cases').replaceChildren(...valid.slice(0,5).map(requestDetails));$('no-valid').hidden=valid.length>0;
  $('all-cases').replaceChildren(...report.rows.map(requestDetails));setText('all-rows-label',`Inspect every request (${summary.planned})`);
  for(const id of ['download-html','download-json','download-md']) $(id).disabled=false;
  renderComparison();
}
function showSample(){
  if(active)return;
  const report=sampleReport(records,datasetHash);
  renderReport(report);status('Showing an invented example report. No model request was made.');
  $('report').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
}
function download(format){
  if(!currentReport)return;
  const report=validateReport(currentReport,records);
  const name=`evidence-audits-${report.synthetic?'sample-':''}${report.suite.id}-${report.started_at.replace(/[^0-9T]/g,'')}`;
  const text=format==='json'?JSON.stringify(report,null,2):format==='html'?reportHtml(report):reportMarkdown(report);
  const blob=new Blob([text],{type:format==='html'?'text/html;charset=utf-8':format==='json'?'application/json':'text/markdown;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${name}.${format==='markdown'?'md':format}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('suite').addEventListener('change',updateSetup);$('model').addEventListener('input',updateSetup);$('instruction').addEventListener('input',updateSetup);
$('show-sample').addEventListener('click',showSample);
$('run').addEventListener('click',async()=>{
  if(active||!records.length)return;
  if(!$('key').value.trim()){status('Enter your OpenRouter key to run an evaluation.','error');$('key').focus();return;}
  if(!$('model').value.trim()){status('Enter the OpenRouter model ID you want to evaluate.','error');$('model').focus();return;}
  try{buildRequest({model:$('model').value,input:selectSuite(records,$('suite').value)[0].input,additionalInstruction:$('instruction').value});}catch(error){status(error.message,'error');return;}
  const controller=new AbortController();active=controller;busy(true);$('progress').hidden=false;status('Starting the evaluation. Requests run one at a time.');
  try{
    const report=await runEvaluation({records,suiteId:$('suite').value,apiKey:$('key').value,model:$('model').value.trim(),additionalInstruction:$('instruction').value,datasetSha256:datasetHash,signal:controller.signal,onProgress:snapshot=>{
      renderReport(snapshot);$('progress').max=snapshot.summary.planned;$('progress').value=snapshot.summary.attempted;
      status(`Attempted ${snapshot.summary.attempted} of ${snapshot.summary.planned} requests. ${snapshot.summary.valid} valid answers so far.`);
    }});
    renderReport(report);
    status(report.status==='completed'?'Evaluation finished. Download the report or compare it with a previous run.':report.status==='cancelled'?'Evaluation cancelled. Partial results are available. OpenRouter may still charge for a request it already received.':'Evaluation stopped at a failed request. Inspect that request below; partial results are available.',report.status==='completed'?'success':'error');
  }catch{status('The evaluation could not finish. Any completed results shown below remain available.','error');}
  finally{active=null;busy(false);}
});
$('stop').addEventListener('click',()=>active?.abort());
$('clear-key').addEventListener('click',()=>{active?.abort();$('key').value='';if(!active)status('Key cleared from this page.');});
window.addEventListener('pagehide',()=>{active?.abort();$('key').value='';});
$('download-json').addEventListener('click',()=>download('json'));$('download-html').addEventListener('click',()=>download('html'));$('download-md').addEventListener('click',()=>download('markdown'));
$('baseline-file').addEventListener('change',async()=>{
  const file=$('baseline-file').files[0];baselineReport=null;$('comparison').hidden=true;if(!file)return;
  if(file.size>2_000_000){setText('compare-status','Choose a JSON report smaller than 2 MB.');return;}
  let parsed;try{parsed=JSON.parse(await file.text());}catch{setText('compare-status','This file is not a readable JSON report.');return;}
  try{baselineReport=validateReport(parsed,records);if(baselineReport.dataset_sha256!==datasetHash)throw new Error('This report uses a different dataset version.');renderComparison();}
  catch(error){baselineReport=null;setText('compare-status',error.message);}
});
fetch('./cases.json').then(async response=>{if(!response.ok)throw new Error();const text=await response.text();records=JSON.parse(text);if(records.length!==144)throw new Error();const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));datasetHash=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');updateSetup();$('configuration').hidden=false;$('load-status').hidden=true;$('show-sample').disabled=false;if(new URLSearchParams(location.search).get('sample')==='1')showSample();}).catch(()=>{setText('load-status','The test cases could not load. Refresh the page to try again.');});
