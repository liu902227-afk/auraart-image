# Nginx 部署说明（AuraArt）

本目录存放 AuraArt 的 Nginx 反向代理配置。公网部署应使用两个独立 Next.js 服务：用户端和管理端。

## 文件

- `auraart-split.conf`：推荐配置，用户端和管理端分别反代到两个服务。
- `auraart.conf`：旧单服务反代示例，仅保留用于参考，不建议用于公网拆分部署。

## 前置条件

1. 用户端服务已启动，例如 `AURAART_SERVICE=user` 监听 `127.0.0.1:3000`。
2. 管理端服务已启动，例如 `AURAART_SERVICE=admin` 监听 `127.0.0.1:3001`。
3. 服务器已安装 Nginx，并放行 80/443。

本地命令示例：

```bash
npm run build
npm run start:user
npm run start:admin
```

## 部署

Debian / Ubuntu:

```bash
sudo cp nginx/auraart-split.conf /etc/nginx/sites-available/auraart-split.conf
sudo ln -s /etc/nginx/sites-available/auraart-split.conf /etc/nginx/sites-enabled/auraart-split.conf
sudo nginx -t
sudo systemctl reload nginx
```

CentOS / RHEL / Alibaba Linux:

```bash
sudo cp nginx/auraart-split.conf /etc/nginx/conf.d/auraart-split.conf
sudo nginx -t
sudo systemctl reload nginx
```

## 关键说明

- 用户端和管理端建议使用不同域名或子域名，例如 `app.example.com` 和 `admin.example.com`。
- 如端口不同，修改 `auraart-split.conf` 里的 `auraart_user_upstream` 和 `auraart_admin_upstream`。
- 支付宝回调和支付完成返回地址必须指向用户端域名。

```env
NEXT_PUBLIC_SITE_URL=https://app.example.com
ALIPAY_NOTIFY_URL=https://app.example.com/api/payments/alipay/notify
ALIPAY_RETURN_URL=https://app.example.com/wallet?payment=alipay_return
AURAART_SESSION_COOKIE_SECURE=1
```

## 排错

- 用户端能访问 `/admin`：检查用户端进程是否以 `AURAART_SERVICE=user` 启动，且 Nginx 用户域名是否反代到用户端端口。
- 管理端能访问 `/generate`：检查管理端进程是否以 `AURAART_SERVICE=admin` 启动，且 Nginx 管理域名是否反代到管理端端口。
- 502 Bad Gateway：检查对应端口的 Node 进程是否运行。
- 图片下载报 403：确认浏览器请求带登录 Cookie，且 Nginx 未缓存 `/api/assets/`。
