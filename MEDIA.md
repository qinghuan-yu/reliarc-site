# reliarc-site · 现用素材与来源

## 展厅与丝线

- V4 单锁分镜、V5 梯田概念图和点选预览提供了丝山、单锁与选榫的构想。室内空间的参考来自[《明日方舟》SideStory「怀黍离」活动宣传PV](https://www.bilibili.com/video/BV1TK411h7ET/)中仰看天井和俯瞰铜筹的画面。美术调研还参考了[黍](https://prts.wiki/w/黍)的资料。网页不载入原画、视频或定帧底片。
- 本地《怀黍离》复刻工程的 B04b 天井使用固定机位投影。为支持环绕和俯视，本站独立构建[八面回廊与木架](site/architecture.js)、[悬索与转轴](site/rig.js)、[孔明锁](site/joinery.js)、[丝山](site/weave.js)和[丝束](site/filaments.js)。
- [铜筹承台](site/pedestal.js) 的 275 个实体来自该工程 B05 的 `work/library/sanctum.blend`。用 [Blender 脚本](tools/pedestal.py) 提取长方体的中心、尺寸与材质分类，再在厅内调整高度和位置。保留几何数据即可重新计算光照，无需原工程。原模型、镜头、字幕和底片文件均未打包进站点。
- [光照图](site/art/bounce.webp) 由 Blender Cycles 为本站展厅烘焙，制作方法见 [MOTION.md](MOTION.md)。[表面着色](site/metal.js) 沿用的 [墨铜](site/art/bronze.webp) 与 [青玉](site/art/jade.webp) 纹理由 AI 辅助生成。胡桃木的年轮、枝节、导管和端面由程序计算。回廊环境反射和地面倒影从本站模型实时生成。
- [场景预览与静态图](site/views/) 由[导出工具](tests/thumbnails.mjs) 在固定时刻渲染。21 个项目榫位各有主线和全景点选两种构图，共用开篇、刻字、悬锁、全景、署名五张图。47 个机位各有横屏 2240 × 932、竖屏 864 × 1860 和方屏 1160 × 1320 三种 WebP，包含取景框外的建筑。640 × 360 的缩略图用于核对构图，正常浏览时不下载。静态浏览按屏幕比例与当前章节读取对应图片和选榫坐标。
- 三维渲染使用本地 [Three.js r180](https://github.com/mrdoob/three.js/tree/r180) 模块，保留 [MIT 许可](site/lib/three-license.txt)。

## 界面与字体

页眉标识与 [q.svg](site/q.svg) 均用榫口和方钉的几何轮廓绘制。[favicon.ico](site/favicon.ico) 包含由同一标识栅格化得到的 16、32、48 和 64 像素图标。

网站用到的三款字体遵循 SIL 开放字体许可 1.1。请随文件保留许可。

| 字体 | 来源及处理 | 本地文件 |
| --- | --- | --- |
| Noto Serif SC | Windows 本机字体 NotoSerifSC-VF.ttf，© 2017–2023 Adobe。用 fontTools 实例化常规字重并按页面文字取子集 | [正文](site/fonts/song.woff2) · [许可](site/fonts/noto-license.txt) |
| Cormorant Garamond | [The Cormorant Project Authors](https://github.com/CatharsisFonts/Cormorant)，400 和 700 字重的拉丁字形 | [常规](site/fonts/garamond.woff2) · [粗体](site/fonts/garamond-bold.woff2) · [许可](site/fonts/garamond-license.txt) |
| IBM Plex Mono | [@fontsource/ibm-plex-mono 5.3.2](https://www.npmjs.com/package/@fontsource/ibm-plex-mono/v/5.3.2)，© 2017 IBM Corp. | [数字](site/fonts/plex.woff2) · [许可](site/fonts/plex-license.txt) |

[网页署名](site/credits.html) 暂用占位文案，许可链接保留。
