import { randomUUID } from "node:crypto";

import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate, withTransaction } from "@/lib/db/client";
import type { Profile, ProfileWithPassword, WalletLedgerItem } from "@/lib/db/types";

type ProfileRow = RowDataPacket & {
  id: string;
  email: string;
  password_hash: string;
  display_name: string | null;
  role: "user" | "admin";
  balance_cents: number;
  created_at: string | Date;
  updated_at: string | Date;
};

type LedgerRow = RowDataPacket & {
  id: string;
  user_id: string;
  amount_cents: number;
  balance_after_cents: number;
  reason: string;
  job_id: string | null;
  admin_id: string | null;
  created_at: string | Date;
  model_id?: string | null;
  model_name?: string | null;
};

type AdminUserRow = ProfileRow & {
  generation_count: number;
  total_spent_cents: number | null;
  last_generation_at: string | Date | null;
};

type CountRow = RowDataPacket & {
  total: number | string | null;
};

type LedgerSummaryRow = CountRow & {
  total_spent_cents: number | string | null;
};

export type AdminUserListItem = Profile & {
  generation_count: number;
  total_spent_cents: number;
  last_generation_at: string | null;
};

export type WalletLedgerListItem = WalletLedgerItem & {
  model_id: string | null;
  model_name: string | null;
};

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    role: row.role,
    balance_cents: row.balance_cents,
    created_at: normalizeMysqlDate(row.created_at),
    updated_at: normalizeMysqlDate(row.updated_at)
  };
}

function mapProfileWithPassword(row: ProfileRow): ProfileWithPassword {
  return {
    ...mapProfile(row),
    password_hash: row.password_hash
  };
}

function mapLedger(row: LedgerRow): WalletLedgerItem {
  return {
    id: row.id,
    user_id: row.user_id,
    amount_cents: row.amount_cents,
    balance_after_cents: row.balance_after_cents,
    reason: row.reason,
    job_id: row.job_id,
    admin_id: row.admin_id,
    created_at: normalizeMysqlDate(row.created_at)
  };
}

function mapLedgerListItem(row: LedgerRow): WalletLedgerListItem {
  return {
    ...mapLedger(row),
    model_id: row.model_id ?? null,
    model_name: row.model_name ?? null
  };
}

function mapAdminUser(row: AdminUserRow): AdminUserListItem {
  return {
    ...mapProfile(row),
    generation_count: Number(row.generation_count ?? 0),
    total_spent_cents: Number(row.total_spent_cents ?? 0),
    last_generation_at: row.last_generation_at ? normalizeMysqlDate(row.last_generation_at) : null
  };
}

export async function findProfileById(id: string, db: Pool | PoolConnection = getPool()): Promise<Profile | null> {
  const [rows] = await db.execute<ProfileRow[]>(
    "select id, email, password_hash, display_name, role, balance_cents, created_at, updated_at from profiles where id = ? limit 1",
    [id]
  );

  return rows[0] ? mapProfile(rows[0]) : null;
}

export async function findProfileByEmail(email: string, db: Pool | PoolConnection = getPool()): Promise<Profile | null> {
  const [rows] = await db.execute<ProfileRow[]>(
    "select id, email, password_hash, display_name, role, balance_cents, created_at, updated_at from profiles where email = ? limit 1",
    [email.toLowerCase()]
  );

  return rows[0] ? mapProfile(rows[0]) : null;
}

export async function findProfileByEmailWithPassword(email: string): Promise<ProfileWithPassword | null> {
  const [rows] = await getPool().execute<ProfileRow[]>(
    "select id, email, password_hash, display_name, role, balance_cents, created_at, updated_at from profiles where email = ? limit 1",
    [email.toLowerCase()]
  );

  return rows[0] ? mapProfileWithPassword(rows[0]) : null;
}

export async function createProfileWithInitialBalance(params: {
  email: string;
  passwordHash: string;
  displayName?: string | null;
  initialBalanceCents?: number;
}): Promise<Profile> {
  const id = randomUUID();
  const email = params.email.toLowerCase();
  const initialBalanceCents = params.initialBalanceCents ?? 0;

  return withTransaction(async (connection) => {
    await connection.execute(
      "insert into profiles (id, email, password_hash, display_name, balance_cents) values (?, ?, ?, ?, ?)",
      [id, email, params.passwordHash, params.displayName || null, initialBalanceCents]
    );

    if (initialBalanceCents > 0) {
      await connection.execute(
        "insert into wallet_ledger (id, user_id, amount_cents, balance_after_cents, reason) values (?, ?, ?, ?, ?)",
        [randomUUID(), id, initialBalanceCents, initialBalanceCents, "初始余额"]
      );
    }

    const profile = await findProfileById(id, connection);

    if (!profile) {
      throw new Error("PROFILE_NOT_FOUND");
    }

    return profile;
  });
}

export async function listWalletLedgerByUser(userId: string, limit: number): Promise<WalletLedgerItem[]> {
  const safeLimit = Math.max(0, Math.min(100, Math.floor(limit)));

  if (safeLimit === 0) {
    return [];
  }

  const [rows] = await getPool().execute<LedgerRow[]>(
    `select id, user_id, amount_cents, balance_after_cents, reason, job_id, admin_id, created_at
     from wallet_ledger
     where user_id = ?
     order by created_at desc
     limit ${safeLimit}`,
    [userId]
  );

  return rows.map(mapLedger);
}

export async function listWalletLedgerByUserPage(params: {
  userId: string;
  limit?: number;
  offset?: number;
  model?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{ items: WalletLedgerListItem[]; total: number; totalSpentCents: number }> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(params.limit ?? 20)));
  const safeOffset = Math.max(0, Math.floor(params.offset ?? 0));
  const where = ["l.user_id = ?"];
  const values: string[] = [params.userId];

  if (params.model) {
    where.push("g.model_id = ?");
    values.push(params.model);
  }

  if (params.startDate) {
    where.push("l.created_at >= ?");
    values.push(`${params.startDate} 00:00:00`);
  }

  if (params.endDate) {
    where.push("l.created_at < date_add(?, interval 1 day)");
    values.push(`${params.endDate} 00:00:00`);
  }

  const whereSql = `where ${where.join(" and ")}`;

  const [summaryRows] = await getPool().execute<LedgerSummaryRow[]>(
    `select count(*) as total,
            coalesce(sum(case when l.amount_cents < 0 then -l.amount_cents else 0 end), 0) as total_spent_cents
     from wallet_ledger l
     left join generation_jobs g on g.id = l.job_id and g.user_id = l.user_id
     ${whereSql}`,
    values
  );
  const [rows] = await getPool().execute<LedgerRow[]>(
    `select l.id, l.user_id, l.amount_cents, l.balance_after_cents, l.reason, l.job_id, l.admin_id, l.created_at,
            g.model_id, gm.display_name as model_name
     from wallet_ledger l
     left join generation_jobs g on g.id = l.job_id and g.user_id = l.user_id
     left join generation_models gm on gm.id = g.model_id
     ${whereSql}
     order by l.created_at desc
     limit ${safeLimit} offset ${safeOffset}`,
    values
  );

  return {
    items: rows.map(mapLedgerListItem),
    total: Number(summaryRows[0]?.total ?? 0),
    totalSpentCents: Number(summaryRows[0]?.total_spent_cents ?? 0)
  };
}

export async function listAdminUsers(params?: {
  query?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: AdminUserListItem[]; total: number }> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(params?.limit ?? 30)));
  const safeOffset = Math.max(0, Math.floor(params?.offset ?? 0));
  const query = params?.query?.trim();
  const where = query ? "where p.email like ? or p.display_name like ?" : "";
  const values = query ? [`%${query}%`, `%${query}%`] : [];

  const [countRows] = await getPool().execute<(RowDataPacket & { total: number })[]>(
    `select count(*) as total from profiles p ${where}`,
    values
  );
  const [rows] = await getPool().execute<AdminUserRow[]>(
    `select p.id, p.email, p.password_hash, p.display_name, p.role, p.balance_cents, p.created_at, p.updated_at,
            count(g.id) as generation_count,
            coalesce(sum(g.estimated_cost_cents), 0) as total_spent_cents,
            max(g.created_at) as last_generation_at
     from profiles p
     left join generation_jobs g on g.user_id = p.id
     ${where}
     group by p.id, p.email, p.password_hash, p.display_name, p.role, p.balance_cents, p.created_at, p.updated_at
     order by p.created_at desc
     limit ${safeLimit} offset ${safeOffset}`,
    values
  );

  return {
    items: rows.map(mapAdminUser),
    total: Number(countRows[0]?.total ?? 0)
  };
}
