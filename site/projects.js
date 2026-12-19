// Add one row here. A free slot is assigned automatically when omitted.
// Explicit addresses keep the same piece across insertions and reorders.
export const projects = defineProjects([
  {
    name:'Pianalysis', slug:'pianalysis', repo:'Pianalysis', slot:'y12', noteSlug:'piano-room',
    kicker:'钢琴编曲', type:'MIDI + Harmony',
    copy:'给一段旋律配上钢琴伴奏。',
    intro:'导入旋律，试听并调整和弦。再用同一组和弦生成不同的伴奏，听听左手的变化。'
  },
  {
    name:'MCMer', slug:'mcmer', repo:'MCMer', slot:'y21', noteSlug:'models',
    kicker:'数学建模', type:'Vue + FastAPI',
    copy:'改一条约束，看看最优解怎么变。',
    intro:'对照原题修改约束，重新求解。比较两次结果，看最优值为何从 23 降到 22。'
  },
  {
    name:'Dialograph', slug:'dialograph', repo:'Dialograph', slot:'x12', noteSlug:'notes',
    kicker:'对话分析', type:'Python + SQLite',
    copy:'从报告里的一句结论，回到聊天原文。',
    intro:'在本地检索聊天记录。沿着报告里的引文回到对话现场，读一读支持或质疑这条结论的原话。'
  },
  {
    name:'Decision Arena', slug:'decision-arena', repo:'deconstruct', slot:'z10',
    kicker:'决策工具', type:'FastAPI + SSE',
    copy:'把同一个选择交给不同的智能体讨论。',
    intro:'给出备选方案，让智能体相互提问、评估。回看讨论记录，找出它们在哪些条件上有分歧。'
  },
  {
    name:'Melody Annotator', slug:'melody-annotator', repo:'vue-piano', slot:'x02',
    kicker:'旋律标注', type:'Vue + Tone.js',
    copy:'在钢琴卷帘上校对 MIDI 主旋律。',
    intro:'用 Skyline 算法提取旋律。边听边修正选中的音符，再把旋律和伴奏分别导出为 MIDI。'
  },
  {
    name:'reliarc-site', slug:'reliarc-site', repo:'reliarc-site', slot:'z22',
    kicker:'个人主页', type:'Three.js + WebGL',
    copy:'把我的作品收进一把孔明锁。',
    intro:'丝缕在铜梁上汇成山脊。沿着金纹拉远镜头，每抽出一根榫，就能看见一件作品。'
  }
]);

export function defineProjects(rows){
  const paths=new Set(['opening','veins','lock','atrium','signature','release','contact','terraces']);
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
