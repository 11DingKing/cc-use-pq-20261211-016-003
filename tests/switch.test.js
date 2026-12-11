import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,operator,reject,conservation} from './helpers.js';

function issuing(model,id='morning',lots=[]) {
  for (const lot of lots) {
    const revision=model.group(id).revision;
    model.submit(id,'issue','issue-'+id+'-'+lot+'-'+revision,{revision,lot});
  }
}

test('localised menus carry the replacement lines, added steps and bilingual lessons',t=>{
  const model=fixture(t);
  const op=operator(model);
  op.plan(4);
  const before=op.group().plan;
  assert.equal(before.variant,'traditional');
  reject('no_change',()=>op.action('switch',{variant:'traditional'}));
  const adapt=model.adapt('morning');
  assert.equal(adapt.allowed,true);
  assert.equal(adapt.target,'local');
  const estimate=model.adapt('morning',true);
  const tofu=estimate.rows.find(row=>row.food==='tofu');
  assert.deepEqual([tofu.previous,tofu.each,tofu.grams],[0,35,140]);
  const greens=estimate.rows.find(row=>row.food==='greens');
  assert.deepEqual([greens.previous,greens.each,greens.grams],[40,0,0]);
  const oil=estimate.rows.find(row=>row.food==='oil');
  assert.deepEqual([oil.previous,oil.each,oil.grams],[5,9,36]);
  op.action('switch',{variant:'local'});
  const local=op.group().plan;
  assert.equal(local.variant,'local');
  assert.deepEqual(local.steps.map(step=>step.id),['mix','drain','fold','tell']);
  const drain=local.steps.find(step=>step.id==='drain');
  assert.deepEqual([drain.minutes,drain.uses,drain.after],[3,['tofu'],['mix']]);
  assert.deepEqual(local.steps.find(step=>step.id==='fold').uses,['tofu','oil']);
  assert.deepEqual(local.steps.find(step=>step.id==='fold').after,['drain']);
  const lesson=model.explanation('morning','drain');
  assert.ok(lesson.explanation.length>0&&lesson.english.length>0);
  assert.ok(local.steps.every(step=>model.explanation('morning',step.id).english));
  reject('missing_step',()=>model.explanation('morning','temper'));
  conservation(model);
});

test('cold menu switches to the warm ginger oil dressing and back before any issue',t=>{
  const model=fixture(t);
  const op=operator(model,'market');
  op.plan(3,'cold');
  op.action('reserve');
  const estimate=model.adapt('market',true);
  assert.equal(estimate.to,'local');
  assert.deepEqual(estimate.rows.find(row=>row.food==='oil').each,10);
  assert.deepEqual(estimate.rows.find(row=>row.food==='ginger').each,8);
  assert.deepEqual(estimate.rows.find(row=>row.food==='vinegar').each,0);
  op.action('switch',{variant:'local'});
  const steps=op.group().plan.steps;
  assert.deepEqual(steps.map(step=>step.id),['identify','temper','balance','caption']);
  const temper=steps.find(step=>step.id==='temper');
  assert.deepEqual([temper.minutes,temper.uses,temper.after],[3,['oil','ginger'],['identify']]);
  assert.deepEqual(steps.find(step=>step.id==='balance').uses,['oil','ginger']);
  assert.equal(op.group().allocation.some(row=>row.food==='vinegar'),false);
  op.action('switch',{variant:'traditional'});
  assert.equal(op.group().plan.variant,'traditional');
  assert.deepEqual(op.group().plan.steps.map(step=>step.id),['identify','balance','caption']);
  assert.ok(op.group().allocation.some(row=>row.food==='vinegar'));
  conservation(model);
});

test('issued replaced food blocks the switch and keeps the traditional promise',t=>{
  const model=fixture(t);
  const op=operator(model);
  op.action('reserve');
  issuing(model,'morning',['G-A']);
  const before=op.group();
  const supply=model.supply();
  reject('not_switchable',()=>op.action('switch',{variant:'local'}));
  reject('not_switchable',()=>model.adapt('morning',true));
  assert.deepEqual(op.group(),before);
  assert.deepEqual(model.supply(),supply);
  assert.equal(model.adapt('morning').allowed,false);
  conservation(model);
});

test('a completed affected step blocks the switch even when the replaced food is untouched',t=>{
  const model=fixture(t);
  const op=operator(model);
  op.action('reserve');
  op.issueAll();
  op.action('step',{step:'mix'});
  op.action('step',{step:'fold'});
  const before=op.group();
  reject('not_switchable',()=>op.action('switch',{variant:'local'}));
  assert.deepEqual(op.group(),before);
  conservation(model);
});

test('switching mid-demonstration keeps first-step time, releases replaced food and tops up oil only',t=>{
  const model=fixture(t);
  const op=operator(model);
  op.plan(4);
  op.action('reserve');
  issuing(model,'morning',['F-A','F-B','W-A','O-A']);
  op.action('step',{step:'mix'});
  const mix=op.group().done.mix;
  const oilBefore=op.group().allocation.filter(row=>row.food==='oil');
  assert.deepEqual(oilBefore,[{food:'oil',lot:'O-A',grams:20,issued:20}]);
  const historyBefore=op.group().history.length;
  op.action('switch',{variant:'local'});
  const work=op.group();
  assert.equal(work.done.mix,mix);
  assert.equal(work.state,'teaching');
  assert.equal(work.allocation.some(row=>row.food==='greens'),false);
  assert.deepEqual(work.allocation.filter(row=>row.food==='oil'),
    [{food:'oil',lot:'O-A',grams:36,issued:20}]);
  assert.deepEqual(work.allocation.filter(row=>row.food==='tofu'),
    [{food:'tofu',lot:'T-A',grams:140,issued:0}]);
  const events=work.history.slice(historyBefore);
  assert.deepEqual(events.map(event=>event.kind),['switch']);
  assert.equal(work.history.filter(event=>event.kind==='issue'&&event.lot==='O-A').length,1);
  const stages=model.stages('morning');
  assert.deepEqual(stages.summary.available,[]);
  assert.deepEqual(stages.steps.find(step=>step.id==='drain').missing,['tofu']);
  reject('not_ready',()=>op.action('step',{step:'drain'}));
  reject('steps_incomplete',()=>op.action('finish'));
  conservation(model);
});

test('top-up of a shared ingredient is a separate confirmed issue of the outstanding grams',t=>{
  const model=fixture(t);
  const op=operator(model);
  op.plan(4);
  op.action('reserve');
  issuing(model,'morning',['O-A','F-A','F-B','W-A']);
  op.action('step',{step:'mix'});
  op.action('switch',{variant:'local'});
  issuing(model,'morning',['T-A']);
  const stages=model.stages('morning');
  assert.deepEqual(stages.summary.available,['drain']);
  assert.deepEqual(stages.steps.find(step=>step.id==='fold').missing,['oil']);
  assert.equal(model.materials('morning').rows.find(row=>row.food==='oil').issued,20);
  reject('not_ready',()=>op.action('step',{step:'fold'}));
  issuing(model,'morning',['O-A']);
  const oil=model.materials('morning').rows.find(row=>row.food==='oil');
  assert.deepEqual([oil.grams,oil.issued,oil.ready],[36,36,true]);
  assert.equal(model.supply().find(row=>row.id==='oil').issued,36);
  assert.equal(op.group().history.filter(event=>event.kind==='issue'&&event.lot==='O-A')
    .map(event=>event.grams).reduce((sum,grams)=>sum+grams,0),36);
  op.action('step',{step:'drain'});
  op.action('step',{step:'fold'});
  op.action('step',{step:'tell'});
  const ending=op.action('finish');
  assert.equal(ending.state,'finished');
  const record=model.record('morning');
  assert.equal(record.variant,'local');
  assert.equal(record.variantLabel,'豆香油润馅适配方案');
  assert.deepEqual(record.materials.find(row=>row.food==='oil').lots,[{lot:'O-A',issued:36}]);
  assert.deepEqual(record.completed.map(step=>step.id),['mix','drain','fold','tell']);
  assert.ok(record.completed.every(step=>step.explanation&&step.english));
  const slip=model.printable('morning');
  assert.ok(slip.includes('豆香油润馅适配方案'));
  assert.ok(slip.includes('O-A · 36 g'));
  assert.ok(slip.includes('Press the tofu to drain excess water'));
  assert.equal(model.explanation('morning','drain').title,'控水准备');
  conservation(model);
});

test('a fully issued shared ingredient blocks switching back past the smaller plan',t=>{
  const model=fixture(t);
  const op=operator(model);
  op.plan(4);
  op.action('reserve');
  issuing(model,'morning',['O-A','F-A','F-B','W-A']);
  op.action('step',{step:'mix'});
  op.action('switch',{variant:'local'});
  issuing(model,'morning',['T-A']);
  issuing(model,'morning',['O-A']);
  assert.equal(op.group().allocation.find(row=>row.food==='oil').issued,36);
  const before=op.group();
  reject('not_switchable',()=>op.action('switch',{variant:'traditional'}));
  assert.deepEqual(op.group(),before);
  assert.equal(model.adapt('morning').allowed,false);
  conservation(model);
});

test('insufficient replacement stock refuses the switch and leaves the exact promise',t=>{
  const model=fixture(t);
  const morning=operator(model);
  morning.plan(4);
  morning.action('reserve');
  const market=operator(model,'market');
  market.plan(10,'cold');
  market.action('reserve');
  const family=operator(model,'family');
  family.plan(1,'cold');
  family.action('reserve');
  const before=morning.group();
  const supply=model.supply();
  const estimate=model.adapt('morning',true);
  assert.equal(estimate.ready,false);
  assert.deepEqual(estimate.shortages,[{food:'tofu',name:'豆腐',missing:70}]);
  reject('shortage',()=>morning.action('switch',{variant:'local'}));
  assert.deepEqual(morning.group(),before);
  assert.deepEqual(model.supply(),supply);
  assert.equal(morning.group().plan.variant,'traditional');
  conservation(model);
});

test('drafts may switch without touching stock and reserved edits keep their own commitment',t=>{
  const model=fixture(t);
  const op=operator(model);
  const estimate=model.adapt('morning',true);
  assert.equal(estimate.ready,true);
  assert.ok(estimate.allocation.every(row=>row.issued===0));
  assert.deepEqual(model.supply().find(row=>row.id==='oil').held,0);
  op.action('switch',{variant:'local'});
  assert.equal(op.group().state,'draft');
  assert.deepEqual(op.group().allocation,[]);
  op.action('reserve');
  const oil=model.supply().find(row=>row.id==='oil');
  assert.equal(oil.held,27);
  op.plan(2);
  assert.equal(op.group().allocation.find(row=>row.food==='oil').grams,18);
  assert.equal(model.supply().find(row=>row.id==='oil').held,18);
  conservation(model);
});

test('other groups on the same menu keep their traditional steps and record',t=>{
  const model=fixture(t);
  const family=operator(model,'family');
  family.plan(2);
  family.action('reserve');
  const morning=operator(model);
  morning.plan(4);
  morning.action('reserve');
  morning.action('switch',{variant:'local'});
  assert.deepEqual(family.group().plan.steps.map(step=>step.id),['mix','fold','tell']);
  assert.equal(family.group().plan.variant,'traditional');
  assert.deepEqual(model.stages('family').steps.map(step=>step.id),['mix','fold','tell']);
  assert.equal(model.stages('family').adapt.allowed,true);
  assert.equal(model.stages('morning').steps.length,4);
  family.finish();
  assert.deepEqual(model.record('family').completed.map(step=>step.id),['mix','fold','tell']);
  assert.equal(model.record('family').variant,'traditional');
  conservation(model);
});
