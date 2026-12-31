# 访客登记系统 - 访客登记与数据收集工具

基于 Next.js 的在线访客登记系统，支持登记表创建、二维码分享、数据收集与导出。

## 功能特性

- **登记表管理** — 创建、编辑、删除登记表
- **多种题型** — 支持文本、单选、多选等题型
- **二维码分享** — 自动生成登记表二维码，方便移动端访问
- **数据导出** — 支持导出答卷数据为 Excel 格式
- **管理后台** — 登录认证后的登记表管理和数据查看界面
- **响应式设计** — 适配桌面端和移动端

## 技术栈

- **前端**: Next.js 15 + React 19 + Tailwind CSS
- **数据库**: SQLite (better-sqlite3)
- **图标**: Lucide React
- **导出**: ExcelJS
- **二维码**: qrcode

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 或使用启动脚本
bash start.sh
```

访问 [http://localhost:3000](http://localhost:3000) 查看应用。

## 项目结构

```
src/
├── app/
│   ├── admin/          # 管理后台页面
│   │   ├── login/      # 登录页
│   │   └── surveys/    # 登记表管理
│   ├── api/            # API 路由
│   │   ├── admin/      # 管理接口
│   │   └── s/          # 登记表答题接口
│   └── s/[surveyId]/   # 登记表填写页
├── components/         # 公共组件
└── lib/                # 工具函数和数据库
```

## 构建部署

```bash
npm run build
npm start
```
