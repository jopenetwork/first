# OpenAI API Key 自助校验（前端）

一个最小可用的前端应用，支持用户本地输入 OpenAI API Key 并即时校验，不上传或持久化密钥（除非用户主动勾选）。

- 技术栈：Vite + React + TypeScript（纯前端静态站点）
- 校验方式：使用用户提供的 API Key 调用 `GET /v1/models`（不产生计费）

## 快速开始

1. 安装依赖

```bash
npm install
```

2. 本地开发

```bash
npm run dev
```

3. 构建生产包

```bash
npm run build
```

4. 预览构建产物

```bash
npm run preview
```

构建后可将 `dist/` 目录部署到任意静态托管平台。

## 功能说明

- 表单输入
  - API Key（必填）
  - 组织 ID（可选）
  - Base URL（可选，默认 `https://api.openai.com`）
- 校验逻辑
  - `GET {baseUrl}/v1/models`，携带 `Authorization: Bearer <apiKey>` 与可选 `OpenAI-Organization` 头
  - 状态码映射：
    - `200`：有效，展示可访问模型列表
    - `401`：无效或已吊销
    - `403`：权限不足或组织不匹配
    - `429`：限流提示稍后重试
    - 其他：展示错误信息与 request id（若有）
  - 10s 超时与取消（AbortController）
- UI/UX
  - 简洁单页：输入区、校验按钮、结果区（绿色/红色状态）
  - 结果支持复制模型 ID 列表
  - 明确的隐私提示：密钥仅用于本地校验，不会上传到任何服务器
  - 可选“在本设备记住密钥”复选框（默认关闭），启用后使用 `localStorage`；支持一键清除
- 安全
  - 不引入任何后端；仅对 Base URL 发起跨域请求
  - `index.html` 添加了简易 CSP 与 Referrer Policy
  - 严禁在代码库中硬编码任何密钥
- 错误处理
  - 网络错误、超时、状态码解释（401/403/429/5xx）
  - 友好提示与重试
- 测试
  - 使用 Vitest，为错误映射与校验函数提供轻量单元测试（`tests/openaiValidate.test.ts`）

## 目录结构

- `index.html`
- `src/main.tsx`
- `src/App.tsx`
- `src/components/KeyValidator.tsx`
- `src/lib/openaiValidate.ts`
- `src/styles.css`
- `vite.config.ts`, `tsconfig.json`
- `tests/openaiValidate.test.ts`

## 注意事项

- 默认不会持久化密钥。仅当用户勾选“在本设备记住密钥”时，才使用 `localStorage` 保存（可随时清除）。
- 仅对 Base URL 发起请求，不会有其他外部网络请求。
- 某些托管环境或自定义 Base URL 可能需要确保目标域名允许跨域（CORS）。
