import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SUITES,selectSuite,runEvaluation,validateReport,compareReports,sampleReport,reportHtml,reportMarkdown,REPORT_SCHEMA} from '../huggingface/space/evaluation.mjs';

const records=readFileSync(new URL('../data/dependence/references.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
const hash='a'.repeat(64), key='dummy-evaluation-credential';
const fixedNow=()=>new Date('2026-12-04T10:00:00Z');
const args={records,suiteId:'quick',apiKey:key,model:'test/model',datasetSha256:hash,now:fixedNow};
const source=selectSuite(records,'quick');
const good=row=>({lower:row.reference.lower,upper:row.reference.upper,action:row.reference.prescribed_action,explanation:'Uses the stated source relationships.'});
const result=(row,patch={})=>({answer:{...good(row),...patch},model:'test/effective',usage:{prompt_tokens:100,completion_tokens:50,total_tokens:150,cost:0.001}});
function correctRunner(){let i=0;return async()=>result(source[i++]);}
const copy=value=>JSON.parse(JSON.stringify(value));
function recompute(value){const c=copy(value);delete c.summary;for(const row of c.rows)delete row.metrics;return validateReport(c,records);}

test('fixed suites include all three audit levels in a stable cohort-specific order',()=>{
 assert.deepEqual(SUITES.map(s=>s.request_count),[12,72,72]);
 assert.deepEqual(source.map(r=>r.reference_id).slice(0,4),['R001_none','R001_partial','R001_full','R002_none']);
 assert.deepEqual([...new Set(source.map(r=>r.case_id))],['R001','R002','R013','R024']);
 assert(selectSuite(records,'sampled').every(r=>r.cohort==='fresh4'));
 assert(selectSuite(records,'stress').every(r=>r.cohort==='stress8'));
 assert.throws(()=>selectSuite([...records,records[0]],'quick'),/duplicate/);
 assert.throws(()=>selectSuite(records.slice(1),'quick'),/incomplete/);
});

test('evaluation sends sequential input-only requests and retains no key or unapproved response fields',async()=>{
 let i=0,active=0,maxActive=0;const snapshots=[];
 const report=await runEvaluation({...args,additionalInstruction:'Check source groups before answering.',onProgress:r=>snapshots.push(r),runCaseFn:async request=>{
  const row=source[i++];active++;maxActive=Math.max(maxActive,active);
  assert.equal(request.apiKey,key);assert.deepEqual(request.input,row.input);assert(!('reference' in request));
  assert.equal(request.additionalInstruction,'Check source groups before answering.');
  await Promise.resolve();active--;
  return {...result(row),private:key,usage:{cost:.001,private:key}};
 }});
 assert.equal(i,12);assert.equal(maxActive,1);assert.equal(report.status,'completed');assert.equal(report.summary.valid,12);
 assert.equal(report.summary.mean_endpoint_mae_pp,0);assert.equal(report.summary.costly_decisions,0);assert.equal(report.config.max_output_tokens,1024);
 assert.equal(report.summary.by_audit.partial.valid,4);assert.equal(report.summary.cost_coverage,12);
 assert(!JSON.stringify(report).includes(key));assert(!JSON.stringify(snapshots).includes(key));
 snapshots[0].rows[0].input.readings[0]=999;assert.equal(report.rows[0].input.readings[0],-1);
});

test('first failed request stops the run and missing answers never dilute the valid-answer mean',async()=>{
 let i=0;
 const report=await runEvaluation({...args,runCaseFn:async()=>{const row=source[i++];if(i===3)throw new Error(key);return result(row,i===1?{lower:row.reference.lower+.02,upper:row.reference.upper+.02}:{});}});
 assert.equal(i,3);assert.equal(report.status,'stopped');assert.equal(report.summary.planned,12);assert.equal(report.summary.attempted,3);assert.equal(report.summary.valid,2);assert.equal(report.summary.failed,1);assert.equal(report.summary.skipped,9);
 assert(Math.abs(report.summary.mean_endpoint_mae_pp-1)<1e-10);assert.equal(report.summary.by_audit.full.mean_endpoint_mae_pp,null);
 assert(!JSON.stringify(report).includes(key));assert.match(report.rows[2].error,/run stopped/);
});

test('cancellation between requests preserves successes and starts no next request',async()=>{
 const controller=new AbortController();let calls=0;
 const report=await runEvaluation({...args,signal:controller.signal,onProgress:r=>{if(r.summary.valid===3)controller.abort();},runCaseFn:async()=>result(source[calls++])});
 assert.equal(calls,3);assert.equal(report.status,'cancelled');assert.equal(report.summary.valid,3);assert.equal(report.summary.attempted,3);assert.equal(report.summary.skipped,9);assert.equal(report.summary.cancelled,0);
});

test('cancellation during a request and a local deadline retain an unscored attempted row',async()=>{
 const controller=new AbortController();
 const report=await runEvaluation({...args,signal:controller.signal,runCaseFn:async()=>{controller.abort();return new Promise(()=>{});}});
 assert.equal(report.status,'cancelled');assert.equal(report.summary.cancelled,1);assert.equal(report.summary.skipped,11);
 const timeout=await runEvaluation({...args,timeoutMs:2,runCaseFn:async()=>new Promise(()=>{})});
 assert.equal(timeout.status,'stopped');assert.equal(timeout.summary.failed,1);assert.match(timeout.rows[0].error,/timed out/);
});

test('an already cancelled evaluation sends nothing and reports all rows as skipped',async()=>{
 const controller=new AbortController();controller.abort();let calls=0;
 const report=await runEvaluation({...args,signal:controller.signal,runCaseFn:async()=>{calls++;}});
 assert.equal(calls,0);assert.equal(report.status,'cancelled');assert.equal(report.summary.valid,0);assert.equal(report.summary.attempted,0);assert.equal(report.summary.mean_regret,null);assert.equal(report.summary.skipped,12);
});

test('invalid provider answers stop before another request and are never assigned a numerical score',async()=>{
 let calls=0;const report=await runEvaluation({...args,runCaseFn:async()=>{calls++;return result(source[0],{lower:NaN});}});
 assert.equal(calls,1);assert.equal(report.summary.valid,0);assert.equal(report.summary.mean_endpoint_mae_pp,null);assert.equal(report.rows[0].status,'failed');assert(!('metrics' in report.rows[0]));
});

test('report import recomputes metrics and rejects tampered summaries, duplicates, and changed references',()=>{
 const sample=sampleReport(records,hash);assert.equal(validateReport(sample,records).schema,REPORT_SCHEMA);
 const sum=copy(sample);sum.summary.mean_regret=-1;assert.throws(()=>validateReport(sum),/summary/);
 const metrics=copy(sample);metrics.rows[0].metrics.regret=0;assert.throws(()=>validateReport(metrics),/metrics/);
 const duplicate=copy(sample);duplicate.rows[1]=copy(duplicate.rows[0]);assert.throws(()=>validateReport(duplicate),/case row/);
 const reference=copy(sample);reference.rows[0].reference.lower=.5;assert.throws(()=>validateReport(reference,records),/reference/);
 const input=copy(sample);input.rows[0].input.prior='1/3';assert.throws(()=>validateReport(input,records),/dataset/);
 const missing=copy(sample);missing.rows.pop();assert.throws(()=>validateReport(missing),/roster/);
 const backwards=copy(sample);backwards.rows[0].answer.lower=.9;backwards.rows[0].answer.upper=.2;assert.throws(()=>validateReport(backwards),/probability bounds/);
});

test('unknown object fields are excluded from validated exports',()=>{
 const source=sampleReport(records,hash);source.apiKey=key;source.config.headers={Authorization:key};source.rows[0].request={apiKey:key};source.rows[0].answer.apiKey=key;
 const safe=validateReport(source);assert(!JSON.stringify(safe).includes(key));assert(!reportHtml(source).includes(key));assert(!reportMarkdown(source).includes(key));
});

test('report downloads escape adversarial model and prompt text and label synthetic answers',()=>{
 const source=sampleReport(records,hash);source.rows[0].answer.explanation='<script>alert("x")</script><img src=x onerror=alert(1)>';source.config.additional_instruction='</p><script>alert("config")</script>';
 const html=reportHtml(source),md=reportMarkdown(source);
 assert(html.includes('ILLUSTRATIVE SAMPLE'));assert(html.includes('&lt;script&gt;'));assert(!html.includes('<script>'));assert(!html.includes('<img src=x'));assert(md.includes('ILLUSTRATIVE SAMPLE'));assert(!md.includes('<script>'));
 assert(html.includes('default-src &#39;none&#39;')||html.includes("default-src 'none'"));
});

test('comparison requires matching dataset, suite, references, and sample/live status',async()=>{
 const a=sampleReport(records,hash),b=sampleReport(records,hash);
 const different=copy(b);different.dataset_sha256='b'.repeat(64);assert.throws(()=>compareReports(a,different),/same dataset/);
 const live=await runEvaluation({...args,runCaseFn:correctRunner()});assert.throws(()=>compareReports(a,live),/Illustrative/);
 const changed=copy(b);changed.rows[0].input.prior='1/3';assert.throws(()=>compareReports(a,changed),/different case inputs/);
 const unsupported=copy(b);unsupported.config.max_output_tokens=2048;assert.throws(()=>compareReports(a,unsupported),/unsupported/);
});

test('paired comparison uses only shared valid answers and exposes missing counts and per-row changes',async()=>{
 let i=0;const before=await runEvaluation({...args,runCaseFn:async()=>{const row=source[i++];if(i===3)throw Error('fail');return result(row);}});
 i=0;const after=await runEvaluation({...args,additionalInstruction:'A changed instruction.',runCaseFn:async()=>{const row=source[i++];if(i===4)throw Error('fail');return result(row,{lower:row.reference.lower+.01,upper:row.reference.upper+.01});}});
 const comparison=compareReports(before,after);
 assert.equal(comparison.paired_valid,2);assert.equal(comparison.excluded,10);assert.equal(comparison.baseline_invalid,10);assert.equal(comparison.candidate_invalid,9);
 assert.equal(comparison.before.mean_endpoint_mae_pp,0);assert(Math.abs(comparison.after.mean_endpoint_mae_pp-1)<1e-10);assert(Math.abs(comparison.delta.mean_endpoint_mae_pp-1)<1e-10);
 assert.equal(comparison.rows.length,2);assert(comparison.rows.every(row=>row.delta.endpoint_mae_pp>0));
});

test('sample has useful constructed errors, no reported API cost, and a clear illustrative identity',()=>{
 const report=sampleReport(records,hash);assert.equal(report.synthetic,true);assert.equal(report.config.model,'illustrative/simulated');assert.equal(report.summary.valid,12);assert(report.summary.costly_decisions>0);assert(report.summary.mean_endpoint_mae_pp>0);assert.equal(report.summary.reported_cost_usd,null);
 assert(report.rows.every(row=>row.answer.explanation.includes('Synthetic illustration')));
});

test('literal credentials echoed by a provider are redacted from report strings',async()=>{
 let i=0;const report=await runEvaluation({...args,runCaseFn:async()=>({...result(source[i++],{explanation:'Unexpected echo '+key}),model:key})});
 assert(!JSON.stringify(report).includes(key));assert(report.rows[0].answer.explanation.includes('[redacted]'));
 await assert.rejects(runEvaluation({...args,additionalInstruction:'Use '+key,runCaseFn:correctRunner()}),/Keep the key/);
});


test('cancellation queued during preparation is handled before the model runner starts',async()=>{
 const controller=new AbortController();let calls=0;
 const report=await runEvaluation({...args,signal:controller.signal,onProgress:r=>{if(r.summary.attempted===0)queueMicrotask(()=>controller.abort());},runCaseFn:async()=>{calls++;return result(source[0]);}});
 assert.equal(calls,0);assert.equal(report.status,'cancelled');assert.equal(report.summary.valid,0);
});
