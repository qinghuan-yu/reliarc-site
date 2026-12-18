// The order here is also the order in which the six keys slide out.
export const projects = [
  {
    name:'Pianalysis', slug:'pianalysis', repo:'Pianalysis', type:'MIDI + Harmony',
    label:'仰视', kicker:'钢琴编曲', copy:'从一条旋律开始，写成双手的钢琴谱。',
    intro:'给一条旋律配上和弦。试听、调整左手声部，再把双手的钢琴谱和 MIDI 一起带走。'
  },
  {
    name:'MCMer', slug:'mcmer', repo:'MCMer', type:'Vue + FastAPI',
    label:'俯视', kicker:'数学建模', copy:'从题目里找出约束，建模，再检验结果。',
    intro:'把模型放回原题里检验。补上一条遗漏的约束，看看最优得分为什么从 23 变成了 22。'
  },
  {
    name:'Dialograph', slug:'dialograph', repo:'Dialograph', type:'Python + SQLite',
    label:'侧视', kicker:'对话工具', copy:'沿着对话的分支，回到思路分岔的地方。',
    intro:'在本地搜索聊天记录，沿着分支回看一份 AI 报告里的每个判断，找到支持或质疑它的原话。'
  },
  {
    name:'Decision Arena', slug:'decision-arena', repo:'deconstruct', type:'FastAPI + SSE',
    label:'回望', kicker:'决策工具', copy:'让多个智能体围绕同一个决定相互提问、评估方案。',
    intro:'让多个智能体围绕同一个决定相互提问、评估方案。对照最后的分数，回看它们在哪些地方意见不同。'
  },
  {
    name:'Melody Annotator', slug:'melody-annotator', repo:'vue-piano', type:'Vue + Tone.js',
    label:'横移', kicker:'旋律标注', copy:'在钢琴卷帘上修正音符、回放，再分轨导出。',
    intro:'用 Skyline 算法从钢琴 MIDI 里找出主旋律。在钢琴卷帘上修正音符、回放，再分轨导出。'
  },
  {
    name:'ESP32 GIF Player', slug:'esp32-gif-player', repo:'gif-player', type:'ESP32 + C++',
    label:'远眺', kicker:'嵌入式', copy:'一块能循环播放动图的口袋屏。',
    intro:'一块能循环播放动图的口袋屏。ESP32 从 TF 卡读取 GIF，在 ST7789 屏幕上逐帧显示。'
  }
].map((p,i) => ({
  ...p, number:String(i+1).padStart(2,'0'), path:'/work/'+p.slug,
  source:'https://github.com/qinghuan-yu/'+p.repo
}));
