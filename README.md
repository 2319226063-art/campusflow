# 青稿 CampusFlow

## 公网部署（Vercel Hobby）

1. 使用 GitHub 登录 Vercel，导入 `2319226063-art/campusflow`。
2. Framework Preset 选择 `Other`，Root Directory 保持仓库根目录，不填写 Build Command。
3. 在 Project Settings → Environment Variables 添加以下变量，不要把真实值写入仓库：

   ```dotenv
   OPENAI_API_KEY=你的_OpenAI_API_Key
   ACCESS_CODE=你提供给体验者的访问码
   OPENAI_MODEL=gpt-5.4-mini
   RATE_LIMIT_MAX=5
   RATE_LIMIT_WINDOW_MS=3600000
   ```

4. 点击 Deploy。不要把真实值写入仓库、截图或聊天。

Vercel Hobby 仅用于本项目的个人、非商业求职展示。云函数可能有多个实例，因此内存限流只能降低误用风险，不能保证跨实例精确计数。公开网站的 AI 调用费用仍由 OpenAI API Key 所属账户承担；请在 OpenAI 账户中设置用量预算和告警，不要公开 `.env`、API Key 或 Vercel 环境变量截图。

## 项目简介

青稿 CampusFlow 是一个面向校园活动材料场景的个人实践项目。用户只填写一次活动事实，系统生成策划案、活动通知和新闻稿，再通过第二次模型调用检查三份材料中的事实冲突、遗漏、无依据内容、语气、长度与时态，并返回完整修正版。

本项目用于学习和作品集展示，不是公司项目或正式工作经历。生成结果必须经过人工确认后才能发布。

## 功能

- 用一张活动事实卡维护主办方、对象、时间、地点等可信信息。
- 一次生成策划案、活动通知和新闻稿。
- 使用“单 Agent＋审核回路”执行第二轮一致性审核。
- 将缺失信息明确列为“待确认”，不把它写成既定事实。
- 展示审核评分、问题明细和完整修正版。
- 复制当前材料，或导出包含三份材料与审核摘要的 Word 文档。
- 使用 20 组固定案例评测共享事实的一致性。

## 运行环境

- Windows、macOS 或 Linux。
- Node.js 20 或更高版本，推荐当前 LTS 版本。
- 可使用 OpenAI Responses API 的 API Key。
- Microsoft Word 或其他可打开 Word 兼容 `.doc` 文件的软件。

项目仅使用 Node.js 内置模块，不需要安装第三方依赖。

## API Key 安全设置

1. 在项目目录复制配置示例：

   ```powershell
   Copy-Item .env.example .env
   ```

2. 打开 `.env`，只在等号后填写自己的 Key：

   ```dotenv
   OPENAI_API_KEY=你的_API_Key
   ACCESS_CODE=你自己设置的访问码
   OPENAI_MODEL=gpt-5.4-mini
   PORT=3000
   RATE_LIMIT_MAX=5
   RATE_LIMIT_WINDOW_MS=3600000
   ```

`.env` 已被 Git 忽略，不应截图、提交或发送给他人。API Key 只由本地 Node.js 服务读取，浏览器页面不会收到 Key。活动事实和生成请求会通过本地服务发送到 OpenAI API 处理，因此不要输入不应交给外部模型处理的敏感信息。

## 启动步骤

在本目录运行：

```powershell
npm start
```

看到启动提示后，在浏览器打开：

```text
http://127.0.0.1:3000/
```

使用流程：

1. 填写带星号的活动事实。
2. 选择活动状态、文稿语气和目标字数。
3. 点击“生成三份材料并审核”。
4. 查看待确认信息、审核评分和三份修正版。
5. 人工确认事实后复制内容或导出 Word。

## 测试

自动化测试不会发起真实 OpenAI 请求，也不会产生 API 费用：

```powershell
npm test
```

测试覆盖输入校验、两次模型调用、重试边界、安全错误响应、网页交互逻辑、Word 导出和一致性指标。

## 20 组评测

先使用真实 API Key 启动服务，再打开另一个终端运行：

```powershell
npm run evaluate
```

如服务不在默认地址，可先设置：

```powershell
$env:CAMPUSFLOW_BASE_URL="http://127.0.0.1:3000"
npm run evaluate
```

评测包含筹备中/已举办、缺少选填信息、多组织方、多地点、线上活动、跨日活动、不同语气和字数等 20 个固定案例。真实结果写入 `evaluation/results/`；该目录被 Git 忽略。评测会调用真实模型并产生相应 API 用量。

不要只引用自动分数。写入作品集前，还应人工检查无依据事实、时态和失败案例。

## Word 导出

生成和审核完成后，点击“导出 Word”。下载文件包含：

- 活动基础事实；
- 待确认事项；
- 策划案、活动通知和校园新闻稿；
- 审核状态、评分与问题摘要。

导出采用 UTF-8 Word 兼容 HTML，并以 `.doc` 文件下载，不是 OOXML `.docx`。Microsoft Word 可以打开该文件；部分版本可能显示格式兼容提示。正式使用前请再次核对内容并另存为需要的格式。

## 隐私说明

- 本地服务不建立数据库，也不主动持久化表单输入或生成内容。
- 浏览器不会接收或显示 API Key。
- 活动事实和材料会发送至配置的 OpenAI API 进行生成与审核。
- 访谈表只使用 `P01`—`P05` 等匿名编号，不记录姓名、手机号或邮箱。
- 关闭页面后，未另行保存或导出的内容不会由本项目保留。

## 作品集证据

- 访谈提纲：`research/interview-guide.md`
- 访谈空白记录表：`research/interview-record.csv`
- 可用性测试空白记录表：`research/usability-record.csv`
- 六页案例骨架：`portfolio/case-study.md`
- 证据清单：`portfolio/evidence-checklist.md`
- 评测案例与指标：`evaluation/`

只有在五条真实访谈、一次真实 20 组评测、一个修改前后失败案例、五条真实可用性记录和两轮可追溯修改全部存在后，才可以把对应数字写入简历。简历中应标注“个人实践项目”。

## 已知限制

- 模型输出可能出错，审核回路不能替代人工事实确认。
- 当前没有账号、多人协作、历史版本或云端存储。
- 单次请求正文限制为 64 KiB。
- 自动一致性指标只检查组织方、日期、时间和地点在三份材料中的出现情况，不能判断全部语义质量。
- 20 组评测会产生真实 API 用量，结果也可能随模型版本变化。
- Word 导出是兼容 `.doc`，不是原生 `.docx`。
