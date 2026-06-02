# 支付宝 H5 手机网站支付接入

AuraArt 的钱包充值固定使用支付宝开放平台支付。手机端使用 `alipay.trade.wap.pay` 和 `QUICK_WAP_WAY`，桌面端继续使用 `alipay.trade.page.pay`。

## 必填配置

生产环境不要把真实密钥写入仓库，只配置到服务器环境变量或密钥管理系统。

```env
ALIPAY_APP_ID=your-alipay-app-id
ALIPAY_PRIVATE_KEY=your-application-private-key
ALIPAY_PUBLIC_KEY=your-alipay-public-key
NEXT_PUBLIC_SITE_URL=https://app.example.com
```

可选配置：

```env
ALIPAY_GATEWAY_URL=https://openapi.alipay.com/gateway.do
ALIPAY_NOTIFY_URL=https://app.example.com/api/payments/alipay/notify
ALIPAY_RETURN_URL=https://app.example.com/wallet?payment=alipay_return
ALIPAY_SELLER_ID=
AURAART_SESSION_COOKIE_SECURE=1
```

`ALIPAY_NOTIFY_URL` 和 `ALIPAY_RETURN_URL` 留空时，会基于 `NEXT_PUBLIC_SITE_URL` 自动拼接默认路径。

## 支付流程

1. 用户在 `/wallet` 发起充值，前端按设备场景提交 `paymentScene`：手机为 `h5`，桌面为 `pc`。
2. `POST /api/wallet/recharge` 创建本地 `recharge_orders` 订单，并生成支付宝收银台跳转地址。
3. 支付宝支付完成后，浏览器回到 `/wallet?payment=alipay_return`，页面只提示处理中并刷新余额。
4. 支付宝通过 `POST /api/payments/alipay/notify` 发送异步通知；服务端验签并校验 `app_id`、`seller_id`、订单号和金额。
5. 只有异步通知校验通过且交易状态成功时，订单才会变为 `paid`，并写入用户余额和 `wallet_ledger`。

## 上线检查

- 支付宝开放平台应用已开通并上线“手机网站支付”。
- 线上地址使用 HTTPS 域名，支付宝通知地址能从公网访问。
- 已暴露在仓库或聊天记录里的应用私钥必须在支付宝开放平台轮换。
- 用手机浏览器发起一笔小额 H5 支付，确认能打开支付宝 App 或 H5 收银台。
- 支付成功后确认后台 `/admin/recharge-orders` 订单为 `paid`，余额和流水只增加一次。
