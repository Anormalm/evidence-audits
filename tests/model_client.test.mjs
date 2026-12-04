import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, buildRequest, parseAnswer, runCase, compareAnswer, ENDPOINT, MAX_OUTPUT_TOKENS } from '../huggingface/space/model-client.mjs';

const input = { readings: [1,1,1,1], prior: '1/2', reliability: '3/4', same_source: [], different_source: [] };
const answer = { lower: .75, upper: 81/82, action: 'abstain', explanation: 'The reports may repeat the same account.' };
const response = (content=JSON.stringify(answer), extra={}) => ({ ok:true, status:200, json:async()=>({model:'sample/model',choices:[{message:{content},finish_reason:'stop'}],...extra}) });
const args = { apiKey: 'dummy-test-credential', model: 'sample/model', input };

test('prompt whitelists case input, omits reference answers, and declares the model', () => {
  const prompt = buildPrompt({...input, reference:{lower_exact:'SECRET_REFERENCE'},latent_y:'SECRET_LATENT',source_partition:'SECRET_PARTITION'});
  assert(!prompt.includes('SECRET_'));
  for(const text of ['zero-based','symmetric accuracy','conditionally independent','independent of Y','no additional information','do not assume a uniform distribution','abstention costs 0.2']) assert(prompt.includes(text),text);
  assert(prompt.includes('"reliability": "3/4"'));
});

test('invalid case inputs fail locally', () => {
  for (const data of [null,{...input,readings:[true]},{...input,readings:Array(9).fill(1)},{...input,prior:false},{...input,prior:'1/0'},{...input,reliability:'1/2'},{...input,same_source:[[0,9]]}]) assert.throws(()=>buildPrompt(data));
});

test('request pins the token limit and carries no reference or response-format dependency', () => {
  const req=buildRequest({model:' sample/model ',input});
  assert.equal(req.model,'sample/model'); assert.equal(req.max_tokens,1024); assert.equal(req.max_tokens,MAX_OUTPUT_TOKENS); assert.equal(req.stream,false);
  assert.equal(req.messages.length,2); assert(!('response_format' in req));
  assert.throws(()=>buildRequest({model:'bad\nmodel',input}));
});

test('plain and fenced JSON yield only the supported answer fields', () => {
  assert.deepEqual(parseAnswer(JSON.stringify({...answer,ignored:'extra'})),answer);
  assert.deepEqual(parseAnswer('```json\n'+JSON.stringify(answer)+'\n```'),answer);
  assert.throws(()=>parseAnswer('Here is JSON: '+JSON.stringify(answer)));
});

test('invalid probabilities and decisions are rejected rather than scored', () => {
  for (const patch of [{lower:true},{upper:'0.9'},{lower:-.1},{upper:1.1},{lower:.9,upper:.8},{lower:null},{action:true},{action:'TRUE'},{explanation:''},{explanation:null}]) assert.throws(()=>parseAnswer(JSON.stringify({...answer,...patch})));
  assert.throws(()=>parseAnswer('{"lower":NaN,"upper":1,"action":"true","explanation":"x"}'));
  assert.throws(()=>compareAnswer({...answer,lower:NaN},{lower:0,upper:1}));
});

test('model explanation is inert text, with no HTML interpretation', () => {
  const explanation='<img src=x onerror="alert(1)">';
  assert.equal(parseAnswer(JSON.stringify({...answer,explanation})).explanation,explanation);
});

test('one explicit request uses the fixed endpoint and credential controls', async () => {
  let calls=0;
  const result=await runCase({...args,fetchImpl:async(url,options)=>{
    calls++; assert.equal(url,ENDPOINT);assert.equal(options.method,'POST');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');
    assert.equal(options.headers.Authorization,'Bearer dummy-test-credential');assert(!options.body.includes(args.apiKey));
    assert.equal(JSON.parse(options.body).max_tokens,1024);
    return response(undefined,{usage:{prompt_tokens:100,completion_tokens:60,total_tokens:160,cost:.001,private:'drop',details:{secret:'drop'}}});
  }});
  assert.equal(calls,1);assert.deepEqual(result.answer,answer);assert.equal(result.model,'sample/model');
  assert.deepEqual(result.usage,{prompt_tokens:100,completion_tokens:60,total_tokens:160,cost:.001});
});

test('HTTP errors never echo provider messages or retry', async () => {
  for(const status of [400,401,402,403,404,429,451,500]) {
    let calls=0;
    await assert.rejects(runCase({...args,fetchImpl:async()=>{calls++;return {ok:false,status,json:async()=>({error:{message:args.apiKey}})};}}),error=>!error.message.includes(args.apiKey));
    assert.equal(calls,1);
  }
});

test('network errors are sanitized and never retried', async () => {
  let calls=0;await assert.rejects(runCase({...args,fetchImpl:async()=>{calls++;throw new Error(args.apiKey);}}),error=>error.message.includes('No automatic retry')&&!error.message.includes(args.apiKey));assert.equal(calls,1);
});

test('abort before sending prevents a request; abort while pending remains explicit', async () => {
  const controller=new AbortController();controller.abort();let calls=0;
  await assert.rejects(runCase({...args,signal:controller.signal,fetchImpl:async()=>{calls++;return response();}}),/cancelled/);assert.equal(calls,0);
  const active=new AbortController();
  await assert.rejects(runCase({...args,signal:active.signal,fetchImpl:async()=>{active.abort();throw new Error('abort');}}),/may still finish and charge/);
});

test('refusal, truncation, empty content and unreadable responses are unscored', async () => {
  for(const choice of [{message:{refusal:'No'},finish_reason:'stop'},{message:{content:JSON.stringify(answer)},finish_reason:'length'},{message:{content:null},finish_reason:'stop'},{message:{content:''},finish_reason:'content_filter'}]) {
    await assert.rejects(runCase({...args,fetchImpl:async()=>response(undefined,{choices:[choice]})}));
  }
  await assert.rejects(runCase({...args,fetchImpl:async()=>({ok:true,json:async()=>{throw Error(args.apiKey);}})}),error=>!error.message.includes(args.apiKey));
  await assert.rejects(runCase({...args,fetchImpl:async()=>response(undefined,{error:{code:402,message:args.apiKey}})}),/insufficient credit/);
});

test('cancellation while a response is being read does not return a stale result', async () => {
  const controller=new AbortController();
  await assert.rejects(runCase({...args,signal:controller.signal,fetchImpl:async()=>({ok:true,json:async()=>{
    controller.abort();return {choices:[{message:{content:JSON.stringify(answer)},finish_reason:'stop'}]};
  }})}),/cancelled locally/);
});

test('equal-loss action mismatch has zero regret at either decision boundary', () => {
  const low=compareAnswer({...answer,lower:.2,upper:.2,action:'abstain'},{lower:.2,upper:.2,prescribed_action:'false'});
  assert.equal(low.regret,0);assert.equal(low.endpoint_mae_pp,0);assert.equal(low.rule_mismatch,true);assert.equal(low.optimal_action,true);
  const high=compareAnswer({...answer,lower:.8,upper:.8,action:'abstain'},{lower:.8,upper:.8,prescribed_action:'true'});
  assert.equal(high.regret,0);assert.equal(high.optimal_action,true);
});

test('bound error and decision regret measure different quantities', () => {
  const result=compareAnswer({...answer,lower:.4,upper:.6,action:'true'},{lower:.25,upper:.75,prescribed_action:'abstain'});
  assert(Math.abs(result.endpoint_mae_pp-15)<1e-10);assert.equal(result.regret,.55);assert.equal(result.chosen_worst_case_loss,.75);assert.equal(result.optimal_action,false);
});

test('additional instructions are explicit, bounded, and passed without changing the default prompt', async () => {
  const base=buildRequest({model:args.model,input});
  assert.deepEqual(buildRequest({model:args.model,input,additionalInstruction:''}),base);
  const custom=buildRequest({model:args.model,input,additionalInstruction:'Check source dependence.'});
  assert(custom.messages[0].content.endsWith('Check source dependence.'));assert.equal(custom.messages[1].content,base.messages[1].content);
  assert.throws(()=>buildRequest({model:args.model,input,additionalInstruction:'x'.repeat(1001)}));
  assert.throws(()=>buildRequest({model:args.model,input,additionalInstruction:null}));
  let calls=0;await assert.rejects(runCase({...args,additionalInstruction:'Use '+args.apiKey,fetchImpl:async()=>{calls++;return response();}}),/Keep the API key/);assert.equal(calls,0);
  await runCase({...args,additionalInstruction:'Check source dependence.',fetchImpl:async(url,options)=>{assert(JSON.parse(options.body).messages[0].content.includes('Check source dependence.'));return response();}});
});
