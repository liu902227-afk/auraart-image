# 用户端 / 管理端服务拆分

本项目用同一套代码启动两个独立服务，并继续共用同一套 MySQL 数据库。不要在公网运行合并服务；未显式配置 `AURAART_SERVICE` 时会按用户端服务处理。

## 服务边界

用户端服务 `AURAART_SERVICE=user`：

- 页面：`/`、`/login`、`/register`、`/generate`、`/edit`、`/apps`、`/templates`、`/library`、`/wallet`、`/credits`
- API：`/api/auth/*`、`/api/generations/*`、`/api/wallet/*`、`/api/payments/*`、`/api/assets/*`、`/api/prompt-templates/*`
- `/create` 仅作为旧链接兼容跳转到 `/generate` 或 `/edit`
- 管理页面和 `/api/admin/*` 返回 404

管理端服务 `AURAART_SERVICE=admin`：

- 页面：`/login`、`/admin/*`
- API：`/api/auth/sign-in`、`/api/auth/sign-out`、`/api/admin/*`、`/api/assets/*`、`/api/prompt-templates/*`
- `/` 会跳转到 `/admin/users`
- 用户端创作、作品、钱包和支付 API 会被隔离

## 本地启动

```bash
npm run dev:user
npm run dev:admin
```

`npm run dev` 等同于 `npm run dev:user`。

默认端口：

- 用户端：`http://localhost:3000`
- 管理端：`http://localhost:3001`

两个 dev 服务使用不同的 Next 输出目录：

- 用户端：`.next-user`
- 管理端：`.next-admin`

这避免同时启动两个 Next dev 进程时争用同一个 `.next` 目录。

## 构建和启动

```bash
npm run build

# 或单独构建
npm run build:user
npm run build:admin

npm run start:user
npm run start:admin

# npm run start 默认只启动用户端
npm run start
```

生产环境可以部署为两个进程或两个容器：

```env
# user service
AURAART_SERVICE=user
DATABASE_URL=mysql://user:password@mysql:3306/auraart
NEXT_PUBLIC_SITE_URL=https://app.example.com

# admin service
AURAART_SERVICE=admin
DATABASE_URL=mysql://user:password@mysql:3306/auraart
NEXT_PUBLIC_SITE_URL=https://app.example.com
ADMIN_EMAILS=admin@example.com
```

`DATABASE_URL` 指向同一套数据库即可。余额、订单、使用日志、模板、模型、渠道等数据仍由现有 `lib/db/*` 共享访问。

## 反向代理建议

建议用户端和管理端使用不同域名或子域名：

- `app.example.com` -> 用户端服务
- `admin.example.com` -> 管理端服务

支付回调和支付完成返回地址应继续指向用户端服务：

```env
ALIPAY_NOTIFY_URL=https://app.example.com/api/payments/alipay/notify
ALIPAY_RETURN_URL=https://app.example.com/wallet?payment=alipay_return
```

管理员登录仍使用现有账号体系。管理员身份由 `profiles.role = 'admin'` 或 `ADMIN_EMAILS` 白名单判定。
