# 郑券作品集 — 设计 + AI 应用

郑券 · 湖南工业大学视觉传达设计（国）2203，2026 届。
目标：国内 AI 应用公司「设计 + AI」应用（AI 内容工程 / Creative Tech），意向一线城市。

在线作品集：https://shimuhefeng.github.io/portfolio/（GitHub Pages，从 main 分支发布）

## 内容

- **CASE 01 · 阳意生态农业品牌全案**：VI、包装、IP（阳小露 × 蜂小意）、9 张海报、移动端 UI、展板与布展、品牌动效《一滴蜜里的太阳》15 秒（`assets/video/honey-sun-web.mp4`，封面 `assets/img/honey-sun-poster.png`，61MB 原片见案例页内 Google 云盘链接）。主产品阳意百花蜜 500g，产地湖南桑植县，品牌方桑植县阳意生态农业发展有限公司。
- **CASE 02 · 产品 UI 案例：阳意微信小程序**：10 屏可交互优化原型（`ui/prototype.html`，也可从作品集内 `#/case/ui/proto` 进入），Figma 原文件 `ui/yangyi-mobile-ui.fig`（阳意蜂蜜手机UI设计.fig，19MB，10 屏原稿）。价格口径：玻璃瓶单价 ¥69，购物车 ¥266 − ¥12 = ¥254，确认订单 ¥69 + ¥6 − ¥10 = ¥65。
- **CASE 03 · AI 视频 / Vibe Motion**：渡轮蓝调 12.5 秒 · 16:9 · Flow Veo 3.1-Lite；《EMERGE · 涌现》18 秒无缝循环 Remotion 短片；STAGE-01 浏览器 DMX 舞台光影实验室（4 幕真实资产 CUE、推子实时控光、CUE 切换黑场呼吸、手机端可用）。
- **经历**：舞台技术工程师，广州华创力升，2024.06–2025.08。

## 风格

新粗野主义：粗黑边框、硬阴影、大色块、白底黑字、点阵背景；STAGE-01 控台区域严格锁定黑 / 白 / 蜂蜜金三色。
品牌标准色：蜂蜜金 / 暖橙 / 奶白 / 森林绿 / 浅棕。

## 结构

- `index.html`：作品集单页（含 CASE 01/02/03、STAGE-01 控台、UI 原型路由）；图片引用 `assets/img/`（20 张去重真图 WebP），渡轮视频内联于页面，关键帧为新版 12.5 秒版。
- `assets/img/`：20 张作品真图（WebP）。
- `assets/video/ferry-blue-hour.mp4`：渡轮视频旧版（10 秒），仅作归档；页面内嵌为新版 12.5 秒。
- `assets/video/honey-sun-web.mp4` / `assets/img/honey-sun-poster.png`：品牌动效《一滴蜜里的太阳》网页版 15 秒（2.1MB）与定格封面。
- `assets/stage-lab.css` / `assets/stage-lab.js`：STAGE-01 控台旧拆包文件，仅作归档；当前页面内联控台代码。
- `ui/prototype.html`：阳意小程序优化原型独立页（10 屏可点）。
- `ui/yangyi-mobile-ui.fig`：Figma 原文件。

## 本地运行

起任意静态服务（如 `python -m http.server`）后访问 `index.html`。

## 同步方式

- 电脑：GitHub Desktop clone 本仓库，在 Antigravity 里打开文件夹
- Muse：通过 GitHub 连接器读写本仓库
- 流程：改前 Pull，改完 Commit + Push，互相说一声再拉
