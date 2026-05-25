import { randomUUID } from "node:crypto";

import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import { withTransaction } from "@/lib/db/client";

type BalanceRow = RowDataPacket & {
  balance_cents: number;
};

async function getLockedBalanceCents(connection: PoolConnection, userId: string) {
  const [rows] = await connection.execute<BalanceRow[]>(
    "select balance_cents from profiles where id = ? for update",
    [userId]
  );

  return rows[0]?.balance_cents ?? null;
}

function assertPositiveAmount(amountCents: number) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("INVALID_MONEY_AMOUNT");
  }
}

export async function spendBalance(params: {
  userId: string;
  amountCents: number;
  reason: string;
  jobId?: string | null;
}): Promise<number> {
  assertPositiveAmount(params.amountCents);

  return withTransaction(async (connection) => {
    const currentBalance = await getLockedBalanceCents(connection, params.userId);

    if (currentBalance === null) {
      throw new Error("PROFILE_NOT_FOUND");
    }

    if (currentBalance < params.amountCents) {
      throw new Error("INSUFFICIENT_BALANCE");
    }

    const newBalance = currentBalance - params.amountCents;
    await connection.execute("update profiles set balance_cents = ? where id = ?", [newBalance, params.userId]);
    await connection.execute(
      "insert into wallet_ledger (id, user_id, amount_cents, balance_after_cents, reason, job_id) values (?, ?, ?, ?, ?, ?)",
      [randomUUID(), params.userId, -params.amountCents, newBalance, params.reason, params.jobId ?? null]
    );

    return newBalance;
  });
}

export async function refundBalance(params: {
  userId: string;
  amountCents: number;
  reason: string;
  jobId?: string | null;
}): Promise<number> {
  assertPositiveAmount(params.amountCents);

  return withTransaction(async (connection) => {
    const currentBalance = await getLockedBalanceCents(connection, params.userId);

    if (currentBalance === null) {
      throw new Error("PROFILE_NOT_FOUND");
    }

    const newBalance = currentBalance + params.amountCents;
    await connection.execute("update profiles set balance_cents = ? where id = ?", [newBalance, params.userId]);
    await connection.execute(
      "insert into wallet_ledger (id, user_id, amount_cents, balance_after_cents, reason, job_id) values (?, ?, ?, ?, ?, ?)",
      [randomUUID(), params.userId, params.amountCents, newBalance, params.reason, params.jobId ?? null]
    );

    return newBalance;
  });
}

export async function adminAdjustBalance(params: {
  userId: string;
  deltaCents: number;
  reason: string;
  adminId: string;
}): Promise<number> {
  if (!Number.isInteger(params.deltaCents) || params.deltaCents === 0) {
    throw new Error("INVALID_MONEY_AMOUNT");
  }

  return withTransaction(async (connection) => {
    const currentBalance = await getLockedBalanceCents(connection, params.userId);

    if (currentBalance === null || currentBalance + params.deltaCents < 0) {
      throw new Error("PROFILE_NOT_FOUND_OR_NEGATIVE_BALANCE");
    }

    const newBalance = currentBalance + params.deltaCents;
    await connection.execute("update profiles set balance_cents = ? where id = ?", [newBalance, params.userId]);
    await connection.execute(
      "insert into wallet_ledger (id, user_id, amount_cents, balance_after_cents, reason, admin_id) values (?, ?, ?, ?, ?, ?)",
      [randomUUID(), params.userId, params.deltaCents, newBalance, params.reason, params.adminId]
    );
    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (?, ?, ?, ?, ?)",
      [
        randomUUID(),
        params.adminId,
        "adjust_balance",
        params.userId,
        JSON.stringify({ delta_cents: params.deltaCents, reason: params.reason, balance_after_cents: newBalance })
      ]
    );

    return newBalance;
  });
}
