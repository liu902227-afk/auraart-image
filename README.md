# AuraArt

AuraArt 是一个面向中文创作者的文生图 MVP。它使用 Next.js 全栈、MySQL 8+、本地私有文件存储、OpenAI `gpt-image-2` provider，以及一个自定义 Banana Pro REST 网关 provider。

## 本地启动

1. 安装依赖：

```bash
npm install
```

2. 创建 MySQL 数据库并初始化 schema：

```bash
mysql -u root -p -e "create database auraart character set utf8mb4 collate utf8mb4_unicode_ci;"
mysql -u root -p auraart < db/schema.sql
```

3. 复制环境变量并填写 MySQL 连接：

```bash
copy .env.example .env.local
```

核心变量：

```env
DATABASE_URL=mysql://auraart:password@localhost:3306/auraart
LOCAL_STORAGE_DIR=./storage/generation-assets
ADMIN_EMAILS=admin@example.com
AURAA_PROVIDER_MODE=mock
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

4. 启动用户端和管理端：

```bash
npm run dev:user
npm run dev:admin
```

`npm run dev` 默认只启动用户端。管理端必须单独用 `npm run dev:admin` 启动，生产环境也应分别运行两个服务。

默认可以设置 `AURAA_PROVIDER_MODE=mock` 做端到端 smoke test，不会调用真实上游。接真实模型时移除或修改该变量，并在渠道管理中配置文生图接口地址、图片编辑接口地址和 APIKey。

## 主要页面

- `/`：品牌入口和登录。
- `/generate`：图片生成。
- `/edit`：图片编辑。
- `/apps`：应用入口。
- `/templates`：应用案例。
- `/create`：旧链接兼容跳转页。
- `/library`：当前用户私有作品库。
- `/wallet`：真实余额、前端充值和余额流水。
- `/admin/users`：用户搜索、角色维护和后台调账。
- `/admin/recharge-orders`：第三方充值订单查询和人工对账。
- `/admin/usage-logs`：生成任务使用日志。
- `/admin/models`：用户展示模型名称、可编辑的上游接口模型名称、9 档价格矩阵和对应渠道管理，单个模型可绑定多个渠道。
- `/admin/channels`：文生图接口地址、图片编辑接口地址、APIKey 和渠道启停管理。

## 本地认证与存储

- 用户、会话、钱包余额、充值订单、生成任务和资产元数据都保存在 MySQL。
- 管理员权限优先读取 `profiles.role = 'admin'`，`ADMIN_EMAILS` 作为启动管理员兜底。
- 前端充值会先创建 `recharge_orders` 订单，并跳转支付宝收银台；只有支付宝异步通知确认后，订单才会变为 `paid` 并写入余额和流水。
- 密码使用 Node `crypto.scrypt` 加盐哈希。
- 浏览器只保存 HttpOnly 会话 Cookie，服务端在 `sessions` 表中校验 token hash。
- 生成图片保存在 `LOCAL_STORAGE_DIR` 指向的私有目录，不放入 `public/`。
- 前端图片 URL 走 `/api/assets/[id]`，该路由会校验当前登录用户是否拥有对应资产。
- 邮件密码重置暂未接入，后续可增加 SMTP 和 reset token 表。

## OpenAI 兼容图片渠道契约

AuraArt 会调用：

```http
POST {渠道文生图接口地址}
Authorization: Bearer {渠道 APIKey}
Content-Type: application/json
```

请求体使用 OpenAI 兼容字段：`model`、`prompt`、`n`、`size`、`quality`、`background`、`output_format`。页面中的 `1K/2K/4K` 会在调用渠道前转换为固定像素尺寸。

响应格式：

```json
{
  "created": 1779091200,
  "data": [
    {
      "url": "https://example.com/generated.png"
    }
  ]
}
```

`data[].url` 和兼容的 `images[].url` / `images[].b64_json` 均可。AuraArt 会把返回图保存到本地私有存储，并在 MySQL 中记录资产元数据。

## 验证

```bash
npm run lint
npm run test
npm run build
```
