# reliarc-site · 现用素材与来源

## 展厅与丝线

- V4 单锁分镜、V5 梯田概念图和点选预览提供了丝山、单锁与选榫的构想。室内空间的参考来自[《明日方舟》SideStory「怀黍离」活动宣传PV](https://www.bilibili.com/video/BV1TK411h7ET/)中仰看天井和俯瞰铜筹的画面。美术调研还参考了[黍](https://prts.wiki/w/黍)的资料。网页不载入原画、视频或定帧底片。
- 本地《怀黍离》复刻工程的 B04b 天井使用固定机位投影。为支持环绕和俯视，本站独立构建[八面回廊与木架](site/architecture.js)、[悬索与转轴](site/rig.js)、[孔明锁](site/joinery.js)、[丝山](site/weave.js)和[丝束](site/filaments.js)。
- [铜筹承台](site/pedestal.js) 的 275 个实体来自该工程 B05 的 `work/library/sanctum.blend`。用 [Blender 脚本](tools/pedestal.py) 提取长方体的中心、尺寸与材质分类，再在厅内调整高度和位置。保留几何数据即可重新计算光照，无需原工程。原模型、镜头、字幕和底片文件均未打包进站点。
- [光照图](site/art/bounce.webp) 由 Blender Cycles 为本站展厅烘焙，制作方法见 [MOTION.md](MOTION.md)。[表面着色](site/metal.js) 沿用的 [墨铜](site/art/bronze.webp) 与 [青玉](site/art/jade.webp) 纹理由 AI 辅助生成。胡桃木的年轮、枝节、导管和端面由程序计算。回廊环境反射和地面倒影从本站模型实时生成。
- [场景预览与静态图](site/views/) 由[导出工具](tests/thumbnails.mjs) 在固定时刻渲染。21 个项目榫位各有主线和近景两种构图，另有开篇、个人简介、悬锁、展厅全景和署名五个机位。六个个人入口按榫位复用近景图，文案独立排版。每个机位导出横屏 2240 × 932、竖屏 864 × 1860 和方屏 1160 × 1320 三种 WebP，包含取景框外的建筑。640 × 360 的缩略图供核对构图。三维浏览时不下载这些图。静态浏览只读取匹配当前画幅和章节的图片，标签位置跟随投影坐标。
- 三维渲染使用本地 [Three.js r180](https://github.com/mrdoob/three.js/tree/r180) 模块，保留 [MIT 许可](site/lib/three-license.txt)。

## 界面与字体

页眉标识与 [q.svg](site/q.svg) 均用榫口和方钉的几何轮廓绘制。[favicon.ico](site/favicon.ico) 包含由同一标识栅格化得到的 16、32、48 和 64 像素图标。

站点本地提供四款字体。FandolSong Bold 使用 GPL 3.0 及字体例外，其他三款使用 SIL 开放字体许可 1.1。分发时请随文件保留相应许可和[网页署名](site/credits.html)。

| 字体 | 来源及处理 | 本地文件 |
| --- | --- | --- |
| FandolSong Bold | [Fandol 1.300](https://ctan.org/pkg/fandol)，Clerk Ma 和 Jie Su。取原版粗体字形，将子集的字重标记校正为 700 | [中文正文](site/fonts/song.woff2) · [许可](site/fonts/fandol-license.txt) |
| Noto Serif SC | Windows 本机字体 NotoSerifSC-VF.ttf，© 2017–2023 Adobe。按 700 字重补充 FandolSong 缺少的「棫」字 | [补字](site/fonts/song-extra.woff2) · [许可](site/fonts/noto-license.txt) |
| Cormorant Garamond | [The Cormorant Project Authors](https://github.com/CatharsisFonts/Cormorant)，600 和 700 字重的拉丁字形 | [半粗体](site/fonts/garamond.woff2) · [粗体](site/fonts/garamond-bold.woff2) · [许可](site/fonts/garamond-license.txt) |
| IBM Plex Mono | [@fontsource/ibm-plex-mono 5.3.2](https://www.npmjs.com/package/@fontsource/ibm-plex-mono/v/5.3.2)，© 2017 IBM Corp. | [数字](site/fonts/plex.woff2) · [许可](site/fonts/plex-license.txt) |

修改中文内容后，用安装了 `fonttools[woff]` 的 Python 运行[字体脚本](tools/fonts.py)。把下面两个文件名换成原始字体的实际路径。脚本会读取站点的 HTML 和 JavaScript，按用字生成 WOFF2。若修改了铜梁上的英文简介，还需运行 `npm run views -- --opening` 更新带有投影字样的静态图。

```powershell
python -X utf8 tools/fonts.py FandolSong-Bold.otf NotoSerifSC-VF.ttf
```
