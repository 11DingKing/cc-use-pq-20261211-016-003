import {query} from './api.js';
import {actions,button,el,grams,h,p,panel,states} from './ui.js';

function batch(row,part,settings) {
  const caption=part.issued===part.grams?'已发料':part.issued>0?'待补领':'待领取';
  return el('li',{},p(part.lot+' · '+grams(part.grams)+' · '+caption),
    actions(button(part.issued===part.grams?'已发料':'确认发料',
      ()=>settings.submit('issue',{lot:part.lot,revision:settings.revision}),
      {'data-issue':part.lot,disabled:!settings.active||part.issued===part.grams})));
}

function totals(row) {
  const filled=el('progress',{class:'progress',max:row.grams,value:row.issued,'aria-label':row.name+'领取进度'});
  return [h(3,row.name),p('已领 '+grams(row.issued)+' / 需 '+grams(row.grams)),filled];
}

export async function handout(host,id,events) {
  const work=await query('group/'+id+'/materials',{signal:events.signal});
  if (events.signal.aborted) return;
  const settings={revision:work.revision,submit:events.submit,active:['reserved','teaching'].includes(work.state)};
  const adapt=el('div',{'aria-live':'polite'});
  const rows=work.rows.map(row=>panel(...totals(row),
    row.lots.length?el('ol',{class:'rows'},...row.lots.map(part=>batch(row,part,settings)))
      :p('尚未分配批次。',{class:'note'})));
  async function previewSwitch() {
    adapt.textContent='正在预估改配…';
    try {
      const {adaptWindow}=await import('./adapt.js');
      if(!events.signal.aborted) await adaptWindow(adapt,id,{signal:events.signal,submit:events.submit});
    } catch(error) {
      if(!events.signal.aborted) adapt.textContent=error.message;
    }
  }
  const switchRow=work.adapt?.target?actions(button(
    work.adapt.target==='local'?'本土化适配预估':'切回传统方案预估',previewSwitch,
    {'data-adapt':work.adapt.allowed?work.adapt.target:'',class:'alt',disabled:!work.adapt.allowed}),
    p(work.adapt.reason??'当前方案 '+work.variant,{class:'note'})):'';
  host.replaceChildren(h(2,'分组领料',{'data-materials':id}),p(states[work.state]),switchRow,...rows,adapt);
}
