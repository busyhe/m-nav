# M-Nav: 基于 Notion 的导航网站

[English](./README.md) | 简体中文

一个从 Notion 数据库获取内容并展示的导航网站，基于 Next.js 15 构建。

![M-Nav 示例](https://github.com/busyhe/m-nav/blob/main/%20example.png)

## 特性

- 从 Notion 页面及其数据库获取数据
- 按类型/分类展示导航项目
- 使用 Tailwind CSS 实现响应式设计
- 支持深色模式
- 按标题、描述、分类或域名搜索，按 Esc 或点击清空即可恢复全部结果
- 点击卡片或用键盘聚焦后按回车即可打开网站，地址无效的卡片保留内容并提示链接不可用

## 安装

需要 Node.js 22.18 或更高版本（Notion 8 的间接依赖要求 Node.js 22）。Docker 镜像已使用 Node.js 22。

1. 克隆仓库：

```bash
git clone https://github.com/busyhe/m-nav.git
cd m-nav
```

2. 安装依赖：

```bash
pnpm install
```

3. 在 `apps/web` 目录下创建 `.env.local` 文件：

```bash
NOTION_PAGE_ID=your_notion_page_id
NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX
```

将 `your_notion_page_id` 替换为你的 Notion 页面 ID（URL 中 `notion.so/` 后面、`?` 前面的部分）。

将 `G-XXXXXXXXXX` 替换为你的 Google Analytics 跟踪 ID，或者留空/删除以禁用 Google Analytics。

## 页面缓存和图标

每个服务实例按页面 ID 缓存公开页面，默认保留 60 秒。编辑或撤下的内容可能需要等待这段时间才会更新。运行时设置 `NOTION_CACHE_TTL_SECONDS=0` 可关闭跨请求缓存，也可以设置其他正整数秒数。配置了 `NOTION_TOKEN` 的页面跳过共享缓存。读取失败后，下次请求会重新尝试。

服务端只请求公网域名的 `https://<域名>/favicon.ico`，不转发访客请求头，不跟随跳转。图标缺失、格式不符、超过 128 KiB 或耗时超过 3 秒时，改用本地生成的首字母图标。仅提供自定义图标路径的网站也会显示首字母。正常图标缓存一天，首字母图标缓存一分钟。

## Google Analytics 配置

Google Analytics 根据 `NEXT_PUBLIC_GA_ID` 环境变量有条件地启用：

- **启用**：将 `NEXT_PUBLIC_GA_ID` 设置为你的 Google Analytics 跟踪 ID（例如 `G-XXXXXXXXXX`）
- **禁用**：删除该变量或留空

只有当环境变量存在且不为空时，Google Analytics 才会加载，确保在开发环境或不需要分析时不会进行跟踪。

## Notion 数据库结构

你的 Notion 页面应包含一个或多个数据库，具有以下属性：

- **Title/Name**：导航项目的名称
- **Type/Category**：用于分组导航项目
- **Description/Desc**：项目的简短描述（可选）
- **Link/URL**：点击项目时跳转的链接

## 在 Vercel 上部署

部署 Next.js 应用最简单的方式是使用 [Vercel 平台](https://vercel.com/new)。

1. 复制这个 Notion 模板

   [Notion 导航演示页面](https://busyhe.notion.site/192bba2b2ae7806bb290c70c06dc0447?v=192bba2b2ae780c499e4000c52e7df77)

2. 点击下方按钮部署：

   [![使用 Vercel 部署](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fbusyhe%2Fm-nav)

3. 配置环境变量：
   - 将 `NOTION_PAGE_ID` 设置为你的 Notion 页面 ID
   - 将 `NEXT_PUBLIC_GA_ID` 设置为你的 Google Analytics ID（可选）

4. 部署并享受你的导航网站！

你也可以通过推送到连接 Vercel 的 GitHub 仓库来手动部署。

## 使用 Docker 部署

你也可以使用 Docker 进行部署：

### 使用 Docker Compose（推荐）

```bash
# 复制环境变量文件并配置
cp .env.example .env
# 编辑 .env 填入你的配置

# 构建并运行
docker compose up -d
```

### 使用 Docker 命令行

```bash
# 构建镜像
docker build \
  --build-arg NEXT_PUBLIC_GA_ID=your_ga_id \
  -t m-nav .

# 运行容器
docker run -d -p 3000:3000 \
  -e NOTION_PAGE_ID=your_notion_page_id \
  -e NEXT_PUBLIC_GA_ID=your_ga_id \
  m-nav
```

应用将在 `http://localhost:3000` 可用。

`NOTION_PAGE_ID` 在服务启动时读取，无需在构建镜像时提供。升级现有部署时，请重新构建并重启服务：`docker compose up -d --build`。Vercel 部署请将 Node.js 版本设置为 22.x 或更高，然后重新部署。

## 本地检查

测试使用模拟数据，测试和构建均无需 Notion 凭据。

```bash
pnpm --filter @m-nav/web test
pnpm --filter @m-nav/web typecheck
pnpm lint
pnpm --filter @m-nav/web build
```
