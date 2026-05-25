import { randomUUID } from "node:crypto";

import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate, toMysqlUtcDateTime, withTransaction } from "@/lib/db/client";
import type { RechargeOrder, RechargeOrderStatus } from "@/lib/db/types";

type RechargeOrderRow = RowDataPacket & {
  id: string;
  user_id: string;
  provider: string;
  provider_order_id: string;
  provider_trade_id: string | null;
  amount_cents: number;
  status: RechargeOrderStatus;
  paid_at: string | Date | null;
  metadata: string | Record<string, unknown>;
  created_at: string | Date;
  updated_at: string | Date;
  user_email?: string;
  user_display_name?: string | null;
};

type RechargeOrderStatsRow = RowDataPacket & {
  total: number | string | null;
  total_amount_cents: number | string | null;
  paid_count: number | string | null;
  paid_amount_cents: number | string | null;
  pending_count: number | string | null;
  pending_amount_cents: number | string | null;
  failed_count: number | string | null;
  cancelled_count: number | string | null;
  refunded_count: number | string | null;
};

export type RechargeOrderStats = {
  totalAmountCents: number;
  paidCount: number;
  paidAmountCents: number;
  pendingCount: number;
  pendingAmountCents: number;
  failedCount: number;
  cancelledCount: number;
  refundedCount: number;
};

function parseJson(value: string | Record<string, unknown>): Record<string, unknown> {
  if (typeof value !== "string") {
    return value;
  }

  return JSON.parse(value) as Record<string, unknown>;
}

function mapStats(row: RechargeOrderStatsRow | undefined): RechargeOrderStats {
  return {
    totalAmountCents: Number(row?.total_amount_cents ?? 0),
    paidCount: Number(row?.paid_count ?? 0),
    paidAmountCents: Number(row?.paid_amount_cents ?? 0),
    pendingCount: Number(row?.pending_count ?? 0),
    pendingAmountCents: Number(row?.pending_amount_cents ?? 0),
    failedCount: Number(row?.failed_count ?? 0),
    cancelledCount: Number(row?.cancelled_count ?? 0),
    refundedCount: Number(row?.refunded_count ?? 0)
  };
}

function mapOrder(row: RechargeOrderRow): RechargeOrder {
  return {
    id: row.id,
    user_id: row.user_id,
    provider: row.provider,
    provider_order_id: row.provider_order_id,
    provider_trade_id: row.provider_trade_id,
    amount_cents: row.amount_cents,
    status: row.status,
    paid_at: row.paid_at ? normalizeMysqlDate(row.paid_at) : null,
    metadata: parseJson(row.metadata),
    created_at: normalizeMysqlDate(row.created_at),
    updated_at: normalizeMysqlDate(row.updated_at),
    user_email: row.user_email,
    user_display_name: row.user_display_name
  };
}

async function getOrderByIdForUpdate(connection: PoolConnection, id: string): Promise<RechargeOrderRow | null> {
  const [rows] = await connection.execute<RechargeOrderRow[]>(
    "select id, user_id, provider, provider_order_id, provider_trade_id, amount_cents, status, paid_at, metadata, created_at, updated_at from recharge_orders where id = ? for update",
    [id]
  );

  return rows[0] ?? null;
}

export async function createRechargeOrder(params: {
  userId: string;
  provider: string;
  providerOrderId: string;
  amountCents: number;
  metadata?: Record<string, unknown>;
}): Promise<RechargeOrder> {
  if (!Number.isInteger(params.amountCents) || params.amountCents <= 0) {
    throw new Error("INVALID_MONEY_AMOUNT");
  }

  const id = randomUUID();
  const now = toMysqlUtcDateTime(new Date());
  await getPool().execute(
    `insert into recharge_orders (id, user_id, provider, provider_order_id, amount_cents, status, metadata, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.userId,
      params.provider,
      params.providerOrderId,
      params.amountCents,
      "pending",
      JSON.stringify(params.metadata ?? {}),
      now,
      now
    ]
  );

  const order = await getRechargeOrderById(id);

  if (!order) {
    throw new Error("RECHARGE_ORDER_NOT_FOUND");
  }

  return order;
}

export async function getRechargeOrderById(id: string): Promise<RechargeOrder | null> {
  const [rows] = await getPool().execute<RechargeOrderRow[]>(
    `select ro.id, ro.user_id, ro.provider, ro.provider_order_id, ro.provider_trade_id, ro.amount_cents,
            ro.status, ro.paid_at, ro.metadata, ro.created_at, ro.updated_at,
            p.email as user_email, p.display_name as user_display_name
     from recharge_orders ro
     inner join profiles p on p.id = ro.user_id
     where ro.id = ?
     limit 1`,
    [id]
  );

  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function findRechargeOrderByProviderOrderId(params: {
  provider: string;
  providerOrderId: string;
}): Promise<RechargeOrder | null> {
  const [rows] = await getPool().execute<RechargeOrderRow[]>(
    `select ro.id, ro.user_id, ro.provider, ro.provider_order_id, ro.provider_trade_id, ro.amount_cents,
            ro.status, ro.paid_at, ro.metadata, ro.created_at, ro.updated_at,
            p.email as user_email, p.display_name as user_display_name
     from recharge_orders ro
     inner join profiles p on p.id = ro.user_id
     where ro.provider = ? and ro.provider_order_id = ?
     limit 1`,
    [params.provider, params.providerOrderId]
  );

  return rows[0] ? mapOrder(rows[0]) : null;
}

export async function listRechargeOrders(params?: {
  query?: string;
  status?: RechargeOrderStatus | "";
  limit?: number;
  offset?: number;
}): Promise<{ items: RechargeOrder[]; total: number; stats: RechargeOrderStats }> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(params?.limit ?? 30)));
  const safeOffset = Math.max(0, Math.floor(params?.offset ?? 0));
  const where: string[] = [];
  const values: Array<string> = [];
  const query = params?.query?.trim();

  if (query) {
    where.push("(p.email like ? or p.display_name like ? or ro.provider_order_id like ? or ro.provider_trade_id like ?)");
    values.push(`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`);
  }

  if (params?.status) {
    where.push("ro.status = ?");
    values.push(params.status);
  }

  const whereSql = where.length > 0 ? `where ${where.join(" and ")}` : "";
  const [statsRows] = await getPool().execute<RechargeOrderStatsRow[]>(
    `select
       count(*) as total,
       coalesce(sum(ro.amount_cents), 0) as total_amount_cents,
       coalesce(sum(case when ro.status = 'paid' then 1 else 0 end), 0) as paid_count,
       coalesce(sum(case when ro.status = 'paid' then ro.amount_cents else 0 end), 0) as paid_amount_cents,
       coalesce(sum(case when ro.status = 'pending' then 1 else 0 end), 0) as pending_count,
       coalesce(sum(case when ro.status = 'pending' then ro.amount_cents else 0 end), 0) as pending_amount_cents,
       coalesce(sum(case when ro.status = 'failed' then 1 else 0 end), 0) as failed_count,
       coalesce(sum(case when ro.status = 'cancelled' then 1 else 0 end), 0) as cancelled_count,
       coalesce(sum(case when ro.status = 'refunded' then 1 else 0 end), 0) as refunded_count
     from recharge_orders ro
     inner join profiles p on p.id = ro.user_id
     ${whereSql}`,
    values
  );
  const [rows] = await getPool().execute<RechargeOrderRow[]>(
    `select ro.id, ro.user_id, ro.provider, ro.provider_order_id, ro.provider_trade_id, ro.amount_cents,
            ro.status, ro.paid_at, ro.metadata, ro.created_at, ro.updated_at,
            p.email as user_email, p.display_name as user_display_name
     from recharge_orders ro
     inner join profiles p on p.id = ro.user_id
     ${whereSql}
     order by ro.created_at desc
     limit ${safeLimit} offset ${safeOffset}`,
    values
  );

  return {
    items: rows.map(mapOrder),
    total: Number(statsRows[0]?.total ?? 0),
    stats: mapStats(statsRows[0])
  };
}

export async function markRechargeOrderPaid(params: {
  orderId: string;
  providerTradeId?: string | null;
  metadata?: Record<string, unknown>;
  adminId?: string;
  reason?: string;
}): Promise<{ order: RechargeOrder; balanceCents: number }> {
  return withTransaction(async (connection) => {
    const row = await getOrderByIdForUpdate(connection, params.orderId);

    if (!row) {
      throw new Error("RECHARGE_ORDER_NOT_FOUND");
    }

    if (row.status === "paid") {
      const [profileRows] = await connection.execute<(RowDataPacket & { balance_cents: number })[]>(
        "select balance_cents from profiles where id = ?",
        [row.user_id]
      );

      return { order: mapOrder(row), balanceCents: Number(profileRows[0]?.balance_cents ?? 0) };
    }

    if (!["pending", "failed"].includes(row.status)) {
      throw new Error("RECHARGE_ORDER_NOT_RECONCILABLE");
    }

    const [profileRows] = await connection.execute<(RowDataPacket & { balance_cents: number })[]>(
      "select balance_cents from profiles where id = ? for update",
      [row.user_id]
    );
    const currentBalance = profileRows[0]?.balance_cents;

    if (currentBalance === undefined) {
      throw new Error("PROFILE_NOT_FOUND");
    }

    const newBalance = Number(currentBalance) + row.amount_cents;
    const metadata = {
      ...parseJson(row.metadata),
      ...(params.metadata ?? {})
    };
    const now = toMysqlUtcDateTime(new Date());

    await connection.execute(
      "update recharge_orders set status = 'paid', provider_trade_id = coalesce(?, provider_trade_id), paid_at = coalesce(paid_at, ?), metadata = ?, updated_at = ? where id = ?",
      [params.providerTradeId ?? null, now, JSON.stringify(metadata), now, row.id]
    );
    await connection.execute("update profiles set balance_cents = ? where id = ?", [newBalance, row.user_id]);
    await connection.execute(
      "insert into wallet_ledger (id, user_id, amount_cents, balance_after_cents, reason, admin_id, created_at) values (?, ?, ?, ?, ?, ?, ?)",
      [
        randomUUID(),
        row.user_id,
        row.amount_cents,
        newBalance,
        params.reason ?? `充值订单入账：${row.provider_order_id}`,
        params.adminId ?? null,
        now
      ]
    );

    if (params.adminId) {
      await connection.execute(
        "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata, created_at) values (?, ?, ?, ?, ?, ?)",
        [
          randomUUID(),
          params.adminId,
          "reconcile_recharge_order",
          row.user_id,
          JSON.stringify({ order_id: row.id, status: "paid", reason: params.reason ?? "" }),
          now
        ]
      );
    }

    const updated = await getOrderByIdForUpdate(connection, row.id);

    if (!updated) {
      throw new Error("RECHARGE_ORDER_NOT_FOUND");
    }

    return { order: mapOrder(updated), balanceCents: newBalance };
  });
}

export async function cancelRechargeOrder(params: {
  orderId: string;
  adminId: string;
  reason: string;
}): Promise<RechargeOrder> {
  return withTransaction(async (connection) => {
    const row = await getOrderByIdForUpdate(connection, params.orderId);

    if (!row) {
      throw new Error("RECHARGE_ORDER_NOT_FOUND");
    }

    if (!["pending", "failed"].includes(row.status)) {
      throw new Error("RECHARGE_ORDER_NOT_RECONCILABLE");
    }

    const metadata = {
      ...parseJson(row.metadata),
      reconcile_reason: params.reason
    };
    const now = toMysqlUtcDateTime(new Date());

    await connection.execute("update recharge_orders set status = 'cancelled', metadata = ?, updated_at = ? where id = ?", [
      JSON.stringify(metadata),
      now,
      row.id
    ]);
    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata, created_at) values (?, ?, ?, ?, ?, ?)",
      [
        randomUUID(),
        params.adminId,
        "reconcile_recharge_order",
        row.user_id,
        JSON.stringify({ order_id: row.id, status: "cancelled", reason: params.reason }),
        now
      ]
    );

    const updated = await getOrderByIdForUpdate(connection, row.id);

    if (!updated) {
      throw new Error("RECHARGE_ORDER_NOT_FOUND");
    }

    return mapOrder(updated);
  });
}
