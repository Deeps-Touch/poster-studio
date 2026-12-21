# Poster Studio · 丰川祥子专题（原片 → 分层海报）

> 一套本地海报工作台：**导入任意人物原片 → 本地抠图（不重绘人物）→ 自动套版 / 多套主题 → 逐层编辑、局部改色 → 导出 PNG + 真·分层 PSD**。

**在线图集（GitHub Pages）**：https://deeps-touch.github.io/poster-studio/
**在线静态工作台**：https://deeps-touch.github.io/poster-studio/studio/index.html （可切方案 / 改字 / 改色 / 移动图层 / 导出 PNG；抠图与 PSD 导出需要本机运行服务）

本仓库用三张 **丰川祥子 kigurumi 原片**跑出了 **10 套方案**（全部人物只做抠图或整幅原片使用，**没有任何一次对人物二次生图**）：

| 分组 | 方案 | 工程文件 | 尺寸 | 说明 |
|---|---|---|---|---|
| 丰川祥子 · 主题海报 | 假面歌剧 · Oblivionis | `sakiko_01_opera` | 1080×1620 | 午夜深蓝 × 鎏金衬线；月轮、能量光带、琴键、朱印、竖排「丰川祥子」 |
| 丰川祥子 · 主题海报 | 蓝调杂志 · COVER STORY | `sakiko_02_editorial` | 1080×1350 | 冷灰纸感 × 钴蓝；巨型刊名 SAKIKO、期号蓝章、封面栏、条码定价 |
| 丰川祥子 · 主题海报 | 夜之舞台 · SPOTLIGHT | `sakiko_03_spotlight` | 1080×1620 | 双束追光 × 冰蓝夜台；演出票根、人物强冷蓝改色（高对比舞台感） |
| 丰川祥子 · 主题海报 | 黑胶蓝调 · BLUE HOUR | `sakiko_04_vinyl` | 1080×1350 | 米白纸 × 钴蓝唱片；大唱片纹路、A 面曲目表、红贴纸、唱片编号 |
| 丰川祥子 · 主题海报 | 双色孔版 · RISOGRAPH | `sakiko_05_riso` | 1080×1440 | 钴蓝 × 珊瑚红双色孔版；标题错版重影、整版网点、套准十字、朱环印 |
| 丰川祥子 · 主题海报 | 红与黑 · NOIR | `sakiko_06_noir` | 1080×1620 | 猩红电影海报；双人抠图横幅、血月外环、暗红立柱、演职员表、红印 |
| 丰川祥子 · 主题海报 | 白昼 · 向阳处 | `sakiko_07_daylight` | 1080×1620 | 暖纸 × 鼠尾草绿；长椅原片做成贴胶带相片卡（不抠图），配手章与衬线标题 |
| 管理员 · 原版式试做 | 管理员 · 蓝裙立绘 | `admin_01_solo` | 1080×1620 | 图 2 的终末地「干员档案」版式 + 蓝裙立绘抠图，文字仍是「管理员」 |
| 管理员 · 原版式试做 | 管理员 · 红黑双人 | `admin_02_ave` | 1080×1620 | 同一版式适配横幅双人抠图（自动上移留出标题区） |
| 管理员 · 原版式试做 | 管理员 · 长椅原片全幅 | `admin_03_bench` | 1080×1620 | 长椅实景整幅压暗做底（不抠图、不重绘），叠上干员档案标题与光带 |

每套方案都保存了**可再编辑的工程 JSON**（`projects/`，静态工作台用 `docs/studio/projects/`，资源已转 webp）；在本地完整版中还导出了 **PNG + 分层 PSD**（PSD 为逐层像素层、中文层名，合成结果与 PNG 像素级一致，如管理员版 28 层）。

## 在线静态版能做什么 / 不能做什么

- ✅ 切换 10 套方案；改文字（字体 / 字号 / 字重 / 字距 / 行距 / 渐变 / 描边 / 投影 / 发光）、移动图层、缩放人物、改色板、人物层局部改色（色相 / 饱和 / 亮度 / 对比 / 叠加色调 / 辉光 / 渐隐）、智能排版（管理员版式）、导出 PNG、下载工程 JSON。
- ❌ 导入新原片并抠图、上传素材、导出分层 PSD —— 这些依赖本地 Python 服务（ONNX 抠图与 Node 写 PSD），静态站点做不到联动，已自动禁用并给出提示。

## 本地完整版

```bash
# 依赖：Python 3.13（pillow numpy onnxruntime）、Node 22（ag-psd pngjs，仅 PSD 导出用）
cd poster_studio
python tools/fetch_model.py https://hf-mirror.com/briaai/RMBG-1.4/resolve/main/onnx/model.onnx .models/models/bria-rmbg/model.onnx 12
python server.py            # → http://127.0.0.1:8787   （Windows 可双击 start.bat）
```

- 抠图模型：`briaai/RMBG-1.4` ONNX（本地 CPU 推理，约 1.3 s/张）。
- 字体：本地版把思源黑体 VF（OFL）、Bahnschrift、Arial Black、方正雅宋 / 砚宋 / 楷体等放在 `assets/fonts/` 仅供本机渲染；**仓库与静态站点不包含这些有版权字体文件**，静态工作台回退到系统字体。
- 原片与抠图素材（`assets/`）、模型（`.models/`）、PSD/PNG 大文件（`out/`）不入库，仓库只保留源码、工程 JSON、静态站点与预览图。

## 目录

```
poster-studio/
├─ docs/                     GitHub Pages 站点（图集 + 静态版工作台 + 预览图 + 工程 JSON）
│  ├─ index.html             图集页
│  ├─ previews/*.jpg|*_thumb.jpg
│  └─ studio/                静态版工作台（无后端，可改字/改色/导出 PNG）
├─ src/                      本地完整版工作台源码
│  ├─ renderer.js            分层 Canvas 渲染器（背景/文字/图片滤镜/装饰/质感）
│  ├─ templates.js           「干员档案」模板 + 布局适配（竖图 / 横幅双人 / 全幅照片）
│  ├─ themes.js              丰川祥子 7 套主题 + 管理员 3 套的构建器与方案注册表
│  └─ app.js                 编辑器（图层、属性、局部改色、历史、导出）
├─ tools/
│  ├─ cutout.py / fetch_model.py     本地抠图与模型下载
│  ├─ psd_writer.mjs / psd_verify.mjs 分层 PSD 生成与校验
│  ├─ render_schemes.py / make_all.py / build_docs.py  批量渲染、产出、建站脚本
├─ projects/                 10 套方案工程 JSON + manifest.json
├─ server.py / start.bat     本地服务
└─ LICENSE                   MIT
```

## 设计说明

- **不二次生图**：人物层要么是原片抠图（RMBG-1.4，像素保持原样），要么是原片整幅（长椅/全幅管理员版）；「改色」只在该层上做色相 / 饱和 / 亮度 / 对比 / 叠加色调与辉光，不触碰人物结构。
- 局部改色示例：`spotlight` 把蓝裙立绘压成冰蓝高对比舞台光；`noir` 给红黑双人叠猩红与暗角；`riso` 用高对比 + 钴蓝网点罩层模拟孔版印刷。
- 所有背景、光带、碎片、唱片、键盘、网点、暗角均为 Canvas 程序化绘制，可随工程 JSON 复现。
- 设计参考了图 2 的「CODEX × MCP · 从一张原片到分层海报」宣传能力（AI 排版 / 局部改色 / 逐层编辑）；原版 Poster Studio 没有找到可直接安装的公开仓库，故本地重做了等价工作台。

## 声明

- 原片为使用者提供的 kigurumi 照片，仅用于本项目的海报展示；如涉及肖像/版权请自行确认使用范围。
- 代码 MIT；仓库不包含任何商业字体文件。

## License

MIT © 2026 Deeps-Touch
