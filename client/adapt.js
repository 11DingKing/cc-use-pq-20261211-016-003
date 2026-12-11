import {query} from './api.js';
import {actions,button,el,grams,h,p,panel} from './ui.js';

const describe=row=>!row.each?'取消每人 '+grams(row.previous)
  :!row.previous?'新增每人 '+grams(row.each)
  :'每人 '+grams(row.previous)+' → '+grams(row.each);

export async function adaptWindow(host,id,events) {
  const estimate=await query('group/'+id+'/adapt?preview',{signal:events.signal});
  if (events.signal.aborted) return;
  const changed=estimate.rows.filter(row=>row.each!==row.previous);
  const outstanding=estimate.rows.filter(row=>row.grams>row.issued);
  const notice=p(estimate.ready?'库存充足，可以确认改配。':'库存不足，不能改配。',{
    class:estimate.ready?'note':'error','data-adapt-ready':String(estimate.ready)});
  const confirm=button('确认改配',()=>events.submit('switch',{variant:estimate.to,revision:estimate.revision}),{
    'data-adapt-confirm':estimate.to,disabled:!estimate.ready});
  host.setAttribute('data-adapt-window',estimate.to);
  host.replaceChildren(panel(h(3,'本土化适配预估'),
    p('当前方案 '+estimate.from+' · 改配为 '+estimate.to),
    el('ul',{class:'rows'},...changed.map(row=>el('li',{},h(3,row.name),
      p(describe(row)),p('本组 '+grams(row.grams)+' · 已发 '+grams(row.issued),{class:'note'})))),
    notice,
    outstanding.length?el('div',{},h(3,'确认改配后仍需补领'),...outstanding.map(row=>
      p(row.name+' '+grams(row.grams-row.issued)))):p('尚未发放任何批次。',{class:'note'}),
    actions(confirm,button('收起预估',()=>{host.removeAttribute('data-adapt-window');host.replaceChildren();},{class:'alt'}))));
}
