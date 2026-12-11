import {stock, title} from './pantry.js';
import {demand} from '../workshop/rules.js';

function committed(work) {
  return ['reserved','teaching','finished'].includes(work.state);
}

export function inventory(works, excluded = null) {
  const totals = new Map(stock.map(batch => [batch.id,{...batch,held:0,issued:0}]));
  for (const work of works) {
    if (!committed(work)) continue;
    for (const entry of work.allocation) {
      const lot = totals.get(entry.lot);
      demand(lot?.food === entry.food,'invalid_stock','库存批次不一致',500);
      if (work.id !== excluded) lot.held += entry.grams - entry.issued;
      lot.issued += entry.issued;
    }
  }
  return [...totals.values()].map(batch => {
    const free = batch.grams - batch.held - batch.issued;
    demand(free >= 0,'invalid_stock','库存承诺超出原批次',500);
    return {...batch,name:title(batch.food),free};
  });
}

function oldestFirst(a,b) {
  return a.received - b.received || a.id.localeCompare(b.id);
}

export function allocate(plan, available) {
  const allocation = [];
  const shortages = [];
  for (const row of plan.rows) {
    let remaining = row.grams;
    const batches = available.filter(item => item.food === row.food && item.free > 0).sort(oldestFirst);
    for (const batch of batches) {
      const grams = Math.min(remaining,batch.free);
      if (grams > 0) allocation.push({food:row.food,lot:batch.id,grams,issued:0});
      remaining -= grams;
      if (!remaining) break;
    }
    if (remaining) shortages.push({food:row.food,name:row.name,missing:remaining});
  }
  return {allocation,shortages,ready:shortages.length === 0};
}

export function reserve(plan, works, id, retuning = null) {
  const result = retuning && retuning.allocation.length
    ? retune(plan, retuning, works)
    : allocate(plan, inventory(works, id));
  demand(result.ready,'shortage','库存不足，原工作版保持有效',409,{shortages:result.shortages});
  return result.allocation;
}

// Retune keeps every delivered gram and its batch; only unissued commitments move.
export function retune(plan, work, works) {
  const available = inventory(works, work.id);
  const allocation = [];
  const shortages = [];
  for (const item of work.allocation) {
    if (item.issued > 0 && !plan.rows.some(row => row.food === item.food)) {
      demand(false,'issued_replaced','已经发放的食材不能从适配方案中移除',409,
        {food:item.food,lot:item.lot,issued:item.issued});
    }
  }
  for (const row of plan.rows) {
    const owned = work.allocation.filter(item => item.food === row.food);
    const issuedTotal = owned.reduce((sum,item) => sum + item.issued,0);
    demand(issuedTotal <= row.grams,'issued_over','已发食材份量超过新方案用量',409,
      {food:row.food,issued:issuedTotal,needed:row.grams});
    let remaining = row.grams - issuedTotal;
    const extras = new Map();
    const batches = available.filter(item => item.food === row.food).sort(oldestFirst);
    for (const batch of batches) {
      if (remaining <= 0) break;
      const extra = Math.min(remaining,batch.free);
      if (extra > 0) extras.set(batch.id,extra);
      remaining -= extra;
    }
    for (const batch of batches) {
      const base = owned.filter(item => item.lot === batch.id).reduce((sum,item) => sum + item.issued,0);
      const extra = extras.get(batch.id) ?? 0;
      if (base + extra > 0) allocation.push({food:row.food,lot:batch.id,grams:base + extra,issued:base});
    }
    if (remaining > 0) shortages.push({food:row.food,name:row.name,missing:remaining});
  }
  return {allocation,shortages,ready:shortages.length === 0};
}

export function issue(work, lot) {
  const row = work.allocation.find(item => item.lot === lot);
  demand(row,'missing_lot','当前小组没有这份备料',404);
  const grams = row.grams - row.issued;
  demand(grams > 0,'issued','该批次本组已经领取');
  const allocation = work.allocation.map(item => item.lot === lot ? {...item,issued:item.grams} : item);
  return {allocation,grams};
}

export function materialStatus(work) {
  return work.plan.rows.map(row => {
    const selected = work.allocation.filter(item => item.food === row.food);
    const held = selected.reduce((sum,item) => sum+item.grams,0);
    const issued = selected.reduce((sum,item) => sum+item.issued,0);
    return {...row,held,issued,ready:issued === row.grams,lots:selected};
  });
}
