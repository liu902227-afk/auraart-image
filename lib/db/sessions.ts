import { randomUUID } from "node:crypto";

import type { RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate } from "@/lib/db/client";
import type { Profile } from "@/lib/db/types";
import { hashSessionToken, toMysqlDateTime } from "@/lib/auth/session";

type SessionProfileRow = RowDataPacket & {
  id: string;
  email: string;
  display_name: string | null;
  role: "user" | "admin";
  balance_cents: number;
  created_at: string | Date;
  updated_at: string | Date;
};

function mapProfile(row: SessionProfileRow): Profile {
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

export async function createSessionRecord(params: {
  userId: string;
  token: string;
  expiresAt: Date;
}): Promise<void> {
  await getPool().execute(
    "insert into sessions (id, user_id, token_hash, expires_at) values (?, ?, ?, ?)",
    [randomUUID(), params.userId, hashSessionToken(params.token), toMysqlDateTime(params.expiresAt)]
  );
}

export async function deleteSessionByToken(token: string): Promise<void> {
  await getPool().execute("delete from sessions where token_hash = ?", [hashSessionToken(token)]);
}

export async function findProfileBySessionToken(token: string): Promise<Profile | null> {
  const [rows] = await getPool().execute<SessionProfileRow[]>(
    `select p.id, p.email, p.display_name, p.role, p.balance_cents, p.created_at, p.updated_at
     from sessions s
     inner join profiles p on p.id = s.user_id
     where s.token_hash = ? and s.expires_at > utc_timestamp()
     limit 1`,
    [hashSessionToken(token)]
  );

  return rows[0] ? mapProfile(rows[0]) : null;
}
