import {demand, quantity, text} from './rules.js';
import {title} from '../ingredients/pantry.js';

const line = (food, each) => ({food, each});
const step = (id, title, minutes, uses, after, explanation, english) =>
  ({id,title,minutes,uses,after,explanation,english});
const recipeBook = (label, supplies, steps) => ({label,supplies,steps});

export const dishes = {
  folds: {
    id:'folds', title:'面团折叠示范', english:'Dough folding',
    replaced:{food:'greens', step:'fold', label:'青菜'},
    variants:{
      traditional: recipeBook('传统配方',
        [line('flour',80),line('water',45),line('greens',40),line('oil',5)],
        [
          step('mix','辨识面团',4,['flour','water'],[],'比较面粉和清水的称量标签，记录手感变化。','Compare the labelled quantities.'),
          step('fold','折叠观察',6,['greens','oil'],['mix'],'将示范材料分组摆放，观察折叠时的空间变化。','Observe how the fold changes its shape.'),
          step('tell','讲解呈现',3,[],['fold'],'用本组的用量和动作图解讲述一次示范。','Describe the demonstration.'),
        ]),
      local: recipeBook('豆香油润馅适配方案',
        [line('flour',80),line('water',45),line('tofu',35),line('oil',9)],
        [
          step('mix','辨识面团',4,['flour','water'],[],'比较面粉和清水的称量标签，记录手感变化。','Compare the labelled quantities.'),
          step('drain','控水准备',3,['tofu'],['mix'],'把豆腐按压沥去多余水分，观察质地变化，为豆香油润馅做准备。','Press the tofu to drain excess water and observe how its texture changes.'),
          step('fold','折叠观察',6,['tofu','oil'],['drain'],'用豆腐和植物油示范折叠，观察油脂让馅料更润泽的变化。','Fold the tofu with vegetable oil and watch how the oil makes the filling richer.'),
          step('tell','讲解呈现',3,[],['fold'],'用本组的用量和动作图解讲述一次示范。','Describe the demonstration.'),
        ]),
    },
  },
  cold: {
    id:'cold', title:'豆腐拌料示范', english:'Tofu seasoning',
    replaced:{food:'vinegar', step:'balance', label:'米醋'},
    variants:{
      traditional: recipeBook('传统配方',
        [line('tofu',70),line('greens',50),line('vinegar',12),line('ginger',5)],
        [
          step('identify','认识配料',3,['tofu','greens'],[],'比较两类食材的质地，核对领料签。','Identify the two ingredients.'),
          step('balance','调料辨识',5,['vinegar','ginger'],['identify'],'讨论示范配料的香气和来源。','Compare the seasonings.'),
          step('caption','记下风味',3,[],['balance'],'用容易理解的语言记录配料选择。','Describe the flavour choices.'),
        ]),
      local: recipeBook('温油姜香汁适配方案',
        [line('tofu',70),line('greens',50),line('oil',10),line('ginger',8)],
        [
          step('identify','认识配料',3,['tofu','greens'],[],'比较两类食材的质地，核对领料签。','Identify the two ingredients.'),
          step('temper','油香激味',3,['oil','ginger'],['identify'],'把植物油烧温后淋在姜末上，激发姜香，调成温油姜香汁。','Warm the vegetable oil and pour it over the minced ginger to release its aroma.'),
          step('balance','调料辨识',5,['oil','ginger'],['temper'],'比较温油姜香汁的香气和来源，讨论它贴近海外日常饮食的原因。','Compare the warm ginger-oil dressing with familiar overseas flavours.'),
          step('caption','记下风味',3,[],['balance'],'用容易理解的语言记录配料选择。','Describe the flavour choices.'),
        ]),
    },
  },
};

export const groups = [
  {id:'morning',title:'晨间体验组',menu:'folds',count:3},
  {id:'market',title:'市集体验组',menu:'cold',count:3},
  {id:'family',title:'周末同行组',menu:'folds',count:4},
];

export const variants = ['traditional','local'];

export function variantName(variant) {
  demand(variants.includes(variant),'missing_variant','没有这个适配方案',404);
  return variant;
}

export function recipe(id, variant = 'traditional') {
  const found = Object.hasOwn(dishes,id) && dishes[id];
  demand(found,'missing_menu','没有这个工坊示范',404);
  const selected = found.variants[variant];
  demand(selected,'missing_variant','没有这个适配方案',404);
  return {id:found.id,title:found.title,english:found.english,variant,
    label:selected.label,supplies:selected.supplies,steps:selected.steps,
    replaced:found.replaced};
}

export function menuList() {
  return Object.values(dishes).map(dish =>
    ({id:dish.id,title:dish.title,english:dish.english,steps:dish.variants.traditional.steps.length,
      variants:variants.map(variant => ({id:variant,label:dish.variants[variant].label}))}));
}

export function groupPlan(input) {
  const variant = input.variant == null ? 'traditional' : variantName(input.variant);
  const selected = recipe(input.menu,variant);
  const count = quantity(input.count,1,10,'学员人数');
  const label = text(input.label,'小组名称',42);
  return {
    label,menu:selected.id,variant,count,
    rows:selected.supplies.map(item => ({
      food:item.food,name:title(item.food),each:item.each,grams:item.each*count,
    })),
    steps:selected.steps.map(({id,title,minutes,uses,after}) =>
      ({id,title,minutes,uses,after})),
  };
}

export function lesson(menu,id,variant='traditional') {
  const found = recipe(menu,variant).steps.find(step => step.id === id);
  demand(found,'missing_step','没有这个示范环节',404);
  return found;
}
