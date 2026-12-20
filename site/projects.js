// Add one row here. A free slot is assigned automatically when omitted.
// Explicit addresses keep the same piece across insertions and reorders.
export const projects = defineProjects([
  {
    name:'Pianalysis', slug:'pianalysis', repo:'Pianalysis', slot:'y12', noteSlug:'piano-room',
    kicker:'钢琴编曲', type:'MIDI + Harmony',
    copy:'给一段旋律配上钢琴伴奏。',
    intro:'先听旋律配上柱式和弦，再用同一组和弦生成几版伴奏，比较左手的节奏和走向。'
  },
  {
    name:'MCMer', slug:'mcmer', repo:'MCMer', slot:'y21', noteSlug:'models',
    kicker:'数学建模', type:'Vue + FastAPI',
    copy:'改一条约束，看看最优解怎么变。',
    intro:'在整数规划示例中，把第二条约束改为 x ≤ 2。重新求解，对照两版结果，看看最优值为何从 23 降到 22。'
  },
  {
    name:'Dialograph', slug:'dialograph', repo:'Dialograph', slot:'x12', noteSlug:'notes',
    kicker:'对话分析', type:'Python + SQLite',
    copy:'从报告里的一句结论，回到聊天原文。',
    intro:'沿着引文回看前后的消息。哪些原话支持这条判断？有没有被忽略的反例？'
  },
  {
    name:'Decision Arena', slug:'decision-arena', repo:'deconstruct', slot:'z10',
    kicker:'决策工具', type:'FastAPI + SQLite',
    copy:'让不同角色的智能体审视同一份方案。',
    intro:'先列出方案成立的前提，再分别质疑假设、评估执行难度。遇到分歧，可以逐条核对依据。'
  },
  {
    name:'Melody Annotator', slug:'melody-annotator', repo:'vue-piano', slot:'x02',
    kicker:'旋律标注', type:'Vue + Web Audio',
    copy:'在钢琴卷帘上标出 MIDI 主旋律。',
    intro:'按音高或音轨初选旋律，边听边校正。导出时，旋律和伴奏各占一条 MIDI 音轨。'
  },
  {
    name:'reliarc-site', slug:'reliarc-site', repo:'reliarc-site', slot:'z22',
    kicker:'个人主页', type:'Three.js + WebGL',
    copy:'把我的作品收进一把孔明锁。',
    intro:'丝线汇成铜梁上的金纹。镜头拉远，露出整把锁。点选刻度，就能抽出对应的木榫或玉榫。'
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
