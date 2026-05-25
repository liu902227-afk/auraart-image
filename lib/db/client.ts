import mysql, { type Pool, type PoolConnection } from "mysql2/promise";

import { getRequiredEnv } from "@/lib/env";

let pool: Pool | null = null;

function parseDatabaseUrl() {
  const url = new URL(getRequiredEnv("DATABASE_URL"));

  if (url.protocol !== "mysql:" && url.protocol !== "mysql2:") {
    throw new Error("DATABASE_URL must use the mysql:// protocol.");
  }

  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    ssl: url.searchParams.get("ssl") === "true" ? {} : undefined
  };
}

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      ...parseDatabaseUrl(),
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true
    });
    pool.on("connection", (connection) => {
      const rawConnection = connection as unknown as {
        query(sql: string, callback: (error: unknown) => void): void;
      };

      rawConnection.query("set time_zone = '+00:00'", (error) => {
        if (error) {
          console.error("Failed to set MySQL session timezone", error);
        }
      });
    });
  }

  return pool;
}

export async function withTransaction<T>(callback: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export function normalizeMysqlDate(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    return value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  }

  return new Date().toISOString();
}

export function toMysqlUtcDateTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}
