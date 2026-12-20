import {contacts} from './copy.js';

// Add one row here. A free slot is assigned automatically when omitted.
// Explicit addresses keep the same piece across insertions and reorders.
export const projects = defineProjects([
  {
    name:'Pianalysis', slug:'pianalysis', repo:'Pianalysis', slot:'y12', noteSlug:'piano-room',
    kicker:'钢琴编曲', type:'ReaLchords + GPT-2',
    copy:'为单声部旋律配和声，再生成钢琴伴奏。',
    intro:'ReaLchords 预测和弦与切换时机，GPT-2 再根据和弦与原旋律生成伴奏。和弦可以单独试听和修改，便于分辨问题出在和声还是伴奏织体。'
  },
  {
    name:'MCMer', slug:'mcmer', repo:'MCMer', slot:'y21', noteSlug:'models',
    kicker:'数学建模', type:'Vue + FastAPI',
    copy:'在本机求解整数规划和一元回归，结果可复算。',
    intro:'前端将原题与模型逐条对照。确认后，后端在本地求解，再按原始系数枚举整数解，或从原表复算回归系数。报告只列出通过复核的数值。'
  },
  {
    name:'Dialograph', slug:'dialograph', repo:'Dialograph', slot:'x12', noteSlug:'notes',
    kicker:'对话分析', type:'Python + SQLite',
    copy:'从长对话中梳理互动模式，保留判断的出处。',
    intro:'模型分段提取支持或反驳判断的原话。本地程序逐字核对引文，排除出处不明的片段，再用全文索引找回上下文。'
  },
  {
    name:'Decision Arena', slug:'decision-arena', repo:'deconstruct', slot:'z10',
    kicker:'决策分析', type:'FastAPI + SQLite',
    copy:'找出一份方案隐含的前提和执行风险。',
    intro:'多个智能体分工审查方案。分析员拆解目标与约束，质询员和执行评估员并行检查假设与可行性。审计员再核对数字，把分歧及其影响留在决策书里。'
  },
  {
    name:'Melody Annotator', slug:'melody-annotator', repo:'vue-piano', slot:'x02',
    kicker:'旋律标注', type:'Vue + FastAPI',
    copy:'从多声部钢琴 MIDI 中分离主旋律和伴奏。',
    intro:'后端用 Skyline 算法选出每 50 毫秒内的最高音。旋律落到内声部时，可在钢琴卷帘上单独试听、框选纠正，再将旋律和伴奏分轨导出。'
  },
  {
    name:'reliarc-site', slug:'reliarc-site', repo:'reliarc-site', slot:'z22',
    kicker:'个人主页', type:'Three.js + WebGL 2',
    copy:'用一把孔明锁串起所有作品的镜头。',
    intro:'展厅的 21 个可用榫位各有机位和运动轨迹。切换项目时，镜头直接转向目标，只收回原榫、抽出新榫。新增作品只需分配空榫位，沿用已有动画。'
  }
]);

export function defineProjects(rows){
  const paths=new Set(['opening','veins','lock','atrium','signature','release','contact','terraces',...contacts.map(c=>c.slug)]);
  if(!rows.length)throw Error('At least one project is required');
  return rows.map((p,i)=>{
    const noteSlug=p.noteSlug||p.slug+'-note';
    for(const slug of [p.slug,noteSlug]){
      if(!slug||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||paths.has(slug))
        throw Error('Invalid, duplicate or reserved scene slug: '+slug);
      paths.add(slug);
    }
    if(!p.name?.trim()||!p.repo?.trim())throw Error('Missing project name or repo: '+p.slug);
    return {kicker:'作品',type:'GitHub',copy:'',intro:p.copy||'',...p,noteSlug,number:String(i+1).padStart(2,'0'),
      path:'/work/'+p.slug,source:'https://github.com/qinghuan-yu/'+encodeURIComponent(p.repo)};
  });
}
