import {retune, materialStatus} from '../ingredients/allocation.js';
import {demand} from './rules.js';
import {groupPlan, recipe, variants} from './menu.js';
import {title} from '../ingredients/pantry.js';

export function switchState(work) {
  if (work.state === 'finished') return {allowed:false, reason:'已结课的小组不能改配', target:null};
  const dish = recipe(work.plan.menu, work.plan.variant);
  const replaced = dish.replaced;
  const target = work.plan.variant === 'traditional' ? 'local' : 'traditional';
  if (work.allocation.some(item => item.food === replaced.food && item.issued > 0)) {
    return {allowed:false, target, reason:replaced.label + ' 已经发放，原配方承诺已履行'};
  }
  if (work.done[replaced.step]) {
    const title = dish.steps.find(step => step.id === replaced.step)?.title ?? replaced.step;
    return {allowed:false, target, reason:'受影响的「' + title + '」已经完成'};
  }
  const other = groupPlan({menu:work.plan.menu,count:work.plan.count,label:work.plan.label,variant:target});
  const kept = new Set(other.steps.map(step => step.id));
  const orphan = dish.steps.find(step => work.done[step.id] && !kept.has(step.id));
  if (orphan) return {allowed:false, target, reason:'本组已经完成「' + orphan.title + '」，不能切换方案'};
  for (const item of work.allocation) {
    if (!item.issued) continue;
    const row = other.rows.find(entry => entry.food === item.food);
    const name = title(item.food);
    if (!row) return {allowed:false, target, reason:name + ' 已经发放，不能切回该方案'};
    if (item.issued > row.grams) {
      return {allowed:false, target, reason:name + ' 已发份量超过该方案用量，不能切回'};
    }
  }
  return {allowed:true, target, reason:null};
}

function received(work, food) {
  return work.allocation.filter(item => item.food === food)
    .reduce((sum,item) => sum + item.issued, 0);
}

function switchPlan(work, target) {
  return groupPlan({menu:work.plan.menu,count:work.plan.count,label:work.plan.label,variant:target});
}

export function switchPreview(work, context) {
  const state = switchState(work);
  demand(state.allowed,'not_switchable',state.reason ?? '当前状态不能改配',409,{reason:state.reason});
  const plan = switchPlan(work,state.target);
  const previous = new Map(work.plan.rows.map(row => [row.food,row]));
  const rows = plan.rows.map(row => {
    const before = previous.get(row.food);
    previous.delete(row.food);
    return {food:row.food,name:row.name,each:row.each,grams:row.grams,
      previous:before?.each ?? 0,previousGrams:before?.grams ?? 0,issued:received(work,row.food)};
  });
  for (const [food,row] of previous) rows.push({
    food,name:row.name,each:0,grams:0,previous:row.each,previousGrams:row.grams,issued:received(work,food),
  });
  const staged = retune(plan,work,context);
  return {
    id:work.id,state:work.state,revision:work.revision,
    from:work.plan.variant,to:state.target,
    replaces:recipe(work.plan.menu,work.plan.variant).replaced, rows,
    ready:staged.ready, shortages:staged.shortages, allocation:staged.allocation,
  };
}

export function switchTo(work,target,at,context) {
  demand(variants.includes(target),'missing_variant','没有这个适配方案',404);
  const state = switchState(work);
  demand(state.allowed,'not_switchable',state.reason ?? '当前状态不能改配',409,{reason:state.reason});
  demand(target === state.target,'no_change','小组已经是这个适配方案',409);
  const plan = switchPlan(work,target);
  let allocation = work.allocation;
  if (work.state !== 'draft') {
    const result = retune(plan,work,context);
    demand(result.ready,'shortage','替代食材库存不足，原传统承诺保持有效',409,{shortages:result.shortages});
    allocation = result.allocation;
  }
  const outstanding = materialStatus({...work,plan,allocation})
    .filter(row => row.issued < row.grams)
    .map(row => ({food:row.food,name:row.name,outstanding:row.grams - row.issued}));
  return {...work,plan,allocation,revision:work.revision+1,
    history:[...work.history,{kind:'switch',variant:target,at}],
    switch:{variant:target,outstanding,at}};
}
