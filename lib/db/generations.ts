import { createHash, randomUUID } from "node:crypto";

import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate, toMysqlUtcDateTime } from "@/lib/db/client";
import type { GenerationAsset, GenerationJob } from "@/lib/db/types";
import { MAX_SAVED_WORKS } from "@/lib/generation-limits";
import type { CreateGenerationInput, GenerationStatus, MediaType } from "@/lib/schema";

type JobRow = RowDataPacket & {
  id: string;
  user_id: string;
  model_id: string;
  media_type: MediaType;
  prompt: string;
  params: string | Record<string, unknown>;
  status: GenerationStatus;
  estimated_cost_cents: number;
  provider_job_id: string | null;
  error_message: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  completed_at: string | Date | null;
};

type AssetRow = RowDataPacket & {
  id: string;
  job_id: string;
  user_id: string;
  storage_path: string;
  mime_type: string;
  media_type: MediaType;
  width: number | null;
  height: number | null;
  prompt: string;
  created_at: string | Date;
};

type UsageLogRow = JobRow & {
  user_email: string;
  user_display_name: string | null;
  model_name: string | null;
  asset_count: number;
  is_edit: number | string | null;
};

type CountRow = RowDataPacket & {
  total: number | string | null;
};

type UsageSummaryRow = CountRow & {
  total_cost_cents: number | string | null;
};

type LockRow = RowDataPacket & {
  acquired: number | string | null;
};

export type UsageLogItem = GenerationJob & {
  user_email: string;
  user_display_name: string | null;
  model_name: string | null;
  asset_count: number;
  operation_type: "generate" | "edit";
};

export type GenerationOperation = "generate" | "edit";

function parseJson(value: string | Record<string, unknown>): Record<string, unknown> {
  if (typeof value !== "string") {
    return value;
  }

  return JSON.parse(value) as Record<string, unknown>;
}

function mapJob(row: JobRow): GenerationJob {
  return {
    id: row.id,
    user_id: row.user_id,
    model_id: row.model_id,
    media_type: row.media_type ?? "image",
    prompt: row.prompt,
    params: parseJson(row.params),
    status: row.status,
    estimated_cost_cents: row.estimated_cost_cents,
    provider_job_id: row.provider_job_id,
    error_message: row.error_message,
    created_at: normalizeMysqlDate(row.created_at),
    updated_at: normalizeMysqlDate(row.updated_at),
    completed_at: row.completed_at ? normalizeMysqlDate(row.completed_at) : null,
    generation_assets: []
  };
}

function mapUsageLog(row: UsageLogRow): UsageLogItem {
  const job = mapJob(row);

  return {
    ...job,
    user_email: row.user_email,
    user_display_name: row.user_display_name,
    model_name: row.model_name,
    asset_count: Number(row.asset_count ?? 0),
    operation_type: getUsageOperationType(job.params, row.is_edit)
  };
}

function getUsageOperationType(params: Record<string, unknown>, isEdit: number | string | null): UsageLogItem["operation_type"] {
  const operation = params.operation ?? params.mode ?? params.type;

  if (operation === "edit" || operation === "image_edit") {
    return "edit";
  }

  return Number(isEdit ?? 0) > 0 ? "edit" : "generate";
}

function mapAsset(row: AssetRow): GenerationAsset {
  return {
    id: row.id,
    job_id: row.job_id,
    user_id: row.user_id,
    storage_path: row.storage_path,
    mime_type: row.mime_type,
    media_type: row.media_type ?? "image",
    width: row.width,
    height: row.height,
    prompt: row.prompt,
    created_at: normalizeMysqlDate(row.created_at)
  };
}

function assetLockName(params: { jobId: string; storagePath: string }): string {
  const digest = createHash("sha256").update(`${params.jobId}:${params.storagePath}`).digest("hex").slice(0, 32);
  return `generation_asset:${digest}`;
}

function dedupeAssets(assets: GenerationAsset[]): GenerationAsset[] {
  const seen = new Set<string>();

  return assets.filter((asset) => {
    const key = `${asset.job_id}:${asset.storage_path}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

async function getAssetByIdWithConnection(connection: PoolConnection, id: string): Promise<GenerationAsset | null> {
  const [rows] = await connection.execute<AssetRow[]>(
    "select id, job_id, user_id, storage_path, mime_type, media_type, width, height, prompt, created_at from generation_assets where id = ? limit 1",
    [id]
  );

  return rows[0] ? mapAsset(rows[0]) : null;
}

async function getAssetByStoragePathWithConnection(
  connection: PoolConnection,
  params: { jobId: string; userId: string; storagePath: string }
): Promise<GenerationAsset | null> {
  const [rows] = await connection.execute<AssetRow[]>(
    `select id, job_id, user_id, storage_path, mime_type, media_type, width, height, prompt, created_at
     from generation_assets
     where job_id = ? and user_id = ? and storage_path = ?
     order by created_at asc
     limit 1`,
    [params.jobId, params.userId, params.storagePath]
  );

  return rows[0] ? mapAsset(rows[0]) : null;
}

async function attachAssets(jobs: GenerationJob[]): Promise<GenerationJob[]> {
  if (jobs.length === 0) {
    return jobs;
  }

  const placeholders = jobs.map(() => "?").join(",");
  const [assetRows] = await getPool().execute<AssetRow[]>(
    `select id, job_id, user_id, storage_path, mime_type, media_type, width, height, prompt, created_at
     from generation_assets
     where job_id in (${placeholders})
     order by created_at asc`,
    jobs.map((job) => job.id)
  );
  const assetsByJob = new Map<string, GenerationAsset[]>();

  for (const row of assetRows) {
    const asset = mapAsset(row);
    assetsByJob.set(asset.job_id, [...(assetsByJob.get(asset.job_id) ?? []), asset]);
  }

  return jobs.map((job) => ({
    ...job,
    generation_assets: dedupeAssets(assetsByJob.get(job.id) ?? [])
  }));
}

export async function listGenerationJobsByUser(userId: string, limit: number, options?: { excludeFailed?: boolean; mediaType?: MediaType | "all" }): Promise<GenerationJob[]> {
  const safeLimit = Math.max(0, Math.min(MAX_SAVED_WORKS, Math.floor(limit)));

  if (safeLimit === 0) {
    return [];
  }

  const filters = ["user_id = ?"];
  const values: string[] = [userId];

  if (options?.excludeFailed) {
    filters.push("status <> 'failed'");
  }

  if (options?.mediaType && options.mediaType !== "all") {
    filters.push("media_type = ?");
    values.push(options.mediaType);
  }

  const [rows] = await getPool().execute<JobRow[]>(
    `select id, user_id, model_id, media_type, prompt, params, status, estimated_cost_cents, provider_job_id,
            error_message, created_at, updated_at, completed_at
     from generation_jobs
     where ${filters.join(" and ")}
     order by created_at desc
     limit ${safeLimit}`,
    values
  );

  return attachAssets(rows.map(mapJob));
}

export async function countSavedWorksByUser(userId: string): Promise<number> {
  const [rows] = await getPool().execute<CountRow[]>(
    "select count(distinct job_id, storage_path) as total from generation_assets where user_id = ? and media_type = 'image'",
    [userId]
  );

  return Number(rows[0]?.total ?? 0);
}

export async function countReservedWorkSlotsByUser(userId: string): Promise<number> {
  const [rows] = await getPool().execute<CountRow[]>(
    `select
       (select count(distinct job_id, storage_path) from generation_assets where user_id = ? and media_type = 'image') +
       (select coalesce(sum(coalesce(cast(json_unquote(json_extract(params, '$.n')) as unsigned), 1)), 0)
        from generation_jobs
        where user_id = ? and media_type = 'image' and status in ('queued', 'running')) as total`,
    [userId, userId]
  );

  return Number(rows[0]?.total ?? 0);
}

export async function getGenerationJobByIdForUser(id: string, userId: string): Promise<GenerationJob | null> {
  const [rows] = await getPool().execute<JobRow[]>(
    `select id, user_id, model_id, media_type, prompt, params, status, estimated_cost_cents, provider_job_id,
            error_message, created_at, updated_at, completed_at
     from generation_jobs
     where id = ? and user_id = ?
     limit 1`,
    [id, userId]
  );

  const [job] = await attachAssets(rows.map(mapJob));
  return job ?? null;
}

export async function getLatestSuccessfulGenerationJobWithAssetByUser(userId: string, operation?: GenerationOperation): Promise<GenerationJob | null> {
  const filters = [
    "g.user_id = ?",
    "g.media_type = 'image'",
    "g.status = 'succeeded'",
    `exists (
      select 1
      from generation_assets a
      where a.job_id = g.id and a.media_type = 'image'
    )`
  ];
  const values = [userId];

  if (operation === "edit") {
    filters.push(`(
      json_unquote(json_extract(g.params, '$.operation')) in ('edit', 'image_edit')
      or json_unquote(json_extract(g.params, '$.mode')) in ('edit', 'image_edit')
      or json_unquote(json_extract(g.params, '$.type')) in ('edit', 'image_edit')
      or exists (
        select 1
        from wallet_ledger wl
        where wl.job_id = g.id and wl.reason like '图片编辑扣费%'
      )
    )`);
  }

  if (operation === "generate") {
    filters.push(`(
      json_unquote(json_extract(g.params, '$.operation')) = 'generate'
      or json_unquote(json_extract(g.params, '$.mode')) = 'generate'
      or json_unquote(json_extract(g.params, '$.type')) = 'generate'
      or exists (
        select 1
        from wallet_ledger wl
        where wl.job_id = g.id and wl.reason like '生成图片扣费%'
      )
    )`);
  }

  const [rows] = await getPool().execute<JobRow[]>(
    `select g.id, g.user_id, g.model_id, g.media_type, g.prompt, g.params, g.status, g.estimated_cost_cents, g.provider_job_id,
            g.error_message, g.created_at, g.updated_at, g.completed_at
     from generation_jobs g
     where ${filters.join(" and ")}
     order by g.created_at desc
     limit 1`,
    values
  );

  const [job] = await attachAssets(rows.map(mapJob));
  return job ?? null;
}

export async function deleteGenerationJobForUser(id: string, userId: string): Promise<GenerationJob | null> {
  const job = await getGenerationJobByIdForUser(id, userId);

  if (!job) {
    return null;
  }

  if (job.status === "queued" || job.status === "running") {
    throw new Error("GENERATION_IN_PROGRESS");
  }

  const [result] = await getPool().execute<ResultSetHeader>(
    "delete from generation_jobs where id = ? and user_id = ?",
    [id, userId]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  return job;
}

export async function createGenerationJob(params: {
  userId: string;
  input: CreateGenerationInput & { operation?: "generate" | "edit"; n?: number; outputFormat?: string };
  mediaType?: MediaType;
  estimatedCostCents: number;
}): Promise<GenerationJob> {
  const id = randomUUID();
  const now = toMysqlUtcDateTime(new Date());

  await getPool().execute(
    `insert into generation_jobs (id, user_id, model_id, media_type, prompt, params, status, estimated_cost_cents, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      params.userId,
      params.input.model,
      params.mediaType ?? "image",
      params.input.prompt,
      JSON.stringify(params.input),
      "queued",
      params.estimatedCostCents,
      now,
      now
    ]
  );

  const job = await getGenerationJobByIdForUser(id, params.userId);

  if (!job) {
    throw new Error("JOB_NOT_FOUND");
  }

  return job;
}

export async function updateGenerationJob(params: {
  id: string;
  userId: string;
  status?: GenerationStatus;
  providerJobId?: string | null;
  errorMessage?: string | null;
  completedAt?: Date | null;
}): Promise<GenerationJob> {
  const updates: string[] = [];
  const values: Array<string | null> = [];

  if (params.status) {
    updates.push("status = ?");
    values.push(params.status);
  }

  if (params.providerJobId !== undefined) {
    updates.push("provider_job_id = ?");
    values.push(params.providerJobId);
  }

  if (params.errorMessage !== undefined) {
    updates.push("error_message = ?");
    values.push(params.errorMessage);
  }

  if (params.completedAt !== undefined) {
    updates.push("completed_at = ?");
    values.push(params.completedAt ? toMysqlUtcDateTime(params.completedAt) : null);
  }

  if (updates.length > 0) {
    updates.push("updated_at = ?");
    values.push(toMysqlUtcDateTime(new Date()));
    await getPool().execute(
      `update generation_jobs set ${updates.join(", ")} where id = ? and user_id = ?`,
      [...values, params.id, params.userId]
    );
  }

  const job = await getGenerationJobByIdForUser(params.id, params.userId);

  if (!job) {
    throw new Error("JOB_NOT_FOUND");
  }

  return job;
}

export async function createGenerationAsset(params: {
  jobId: string;
  userId: string;
  storagePath: string;
  mimeType: string;
  mediaType?: MediaType;
  width?: number | null;
  height?: number | null;
  prompt: string;
}): Promise<GenerationAsset> {
  const id = randomUUID();
  const lockName = assetLockName({ jobId: params.jobId, storagePath: params.storagePath });
  const connection = await getPool().getConnection();
  let lockAcquired = false;

  try {
    const [lockRows] = await connection.execute<LockRow[]>("select get_lock(?, 10) as acquired", [lockName]);
    lockAcquired = Number(lockRows[0]?.acquired ?? 0) === 1;

    if (!lockAcquired) {
      throw new Error("GENERATION_ASSET_LOCK_TIMEOUT");
    }

    const existingAsset = await getAssetByStoragePathWithConnection(connection, {
      jobId: params.jobId,
      userId: params.userId,
      storagePath: params.storagePath
    });

    if (existingAsset) {
      return existingAsset;
    }

    await connection.execute(
      `insert into generation_assets (id, job_id, user_id, storage_path, mime_type, media_type, width, height, prompt)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        params.jobId,
        params.userId,
        params.storagePath,
        params.mimeType,
        params.mediaType ?? "image",
        params.width ?? null,
        params.height ?? null,
        params.prompt
      ]
    );

    const asset = await getAssetByIdWithConnection(connection, id);

    if (!asset) {
      throw new Error("ASSET_NOT_FOUND");
    }

    return asset;
  } finally {
    if (lockAcquired) {
      await connection.execute("select release_lock(?)", [lockName]).catch(() => null);
    }

    connection.release();
  }
}

export async function getAssetById(id: string): Promise<GenerationAsset | null> {
  const [rows] = await getPool().execute<AssetRow[]>(
    "select id, job_id, user_id, storage_path, mime_type, media_type, width, height, prompt, created_at from generation_assets where id = ? limit 1",
    [id]
  );

  return rows[0] ? mapAsset(rows[0]) : null;
}

export async function listUsageLogs(params?: {
  query?: string;
  model?: string;
  status?: GenerationStatus | "";
  limit?: number;
  offset?: number;
}): Promise<{ items: UsageLogItem[]; total: number; totalCostCents: number }> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(params?.limit ?? 30)));
  const safeOffset = Math.max(0, Math.floor(params?.offset ?? 0));
  const where: string[] = [];
  const values: string[] = [];
  const query = params?.query?.trim();

  if (query) {
    where.push("(p.email like ? or p.display_name like ? or g.prompt like ? or g.provider_job_id like ?)");
    values.push(`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`);
  }

  if (params?.model) {
    where.push("g.model_id = ?");
    values.push(params.model);
  }

  if (params?.status) {
    where.push("g.status = ?");
    values.push(params.status);
  }

  const whereSql = where.length > 0 ? `where ${where.join(" and ")}` : "";
  const [countRows] = await getPool().execute<UsageSummaryRow[]>(
    `select count(*) as total, coalesce(sum(g.estimated_cost_cents), 0) as total_cost_cents
     from generation_jobs g
     inner join profiles p on p.id = g.user_id
     ${whereSql}`,
    values
  );
  const [rows] = await getPool().execute<UsageLogRow[]>(
    `select g.id, g.user_id, g.model_id, g.media_type, g.prompt, g.params, g.status, g.estimated_cost_cents,
            g.provider_job_id, g.error_message, g.created_at, g.updated_at, g.completed_at,
            p.email as user_email, p.display_name as user_display_name,
            gm.display_name as model_name, count(distinct a.storage_path) as asset_count,
            coalesce(wl.is_edit, 0) as is_edit
     from generation_jobs g
     inner join profiles p on p.id = g.user_id
     left join generation_models gm on gm.id = g.model_id
     left join generation_assets a on a.job_id = g.id
     left join (
       select job_id, max(case when reason like '图片编辑扣费%' then 1 else 0 end) as is_edit
       from wallet_ledger
       where job_id is not null
       group by job_id
     ) wl on wl.job_id = g.id
     ${whereSql}
     group by g.id, g.user_id, g.model_id, g.media_type, g.prompt, g.params, g.status, g.estimated_cost_cents,
              g.provider_job_id, g.error_message, g.created_at, g.updated_at, g.completed_at,
              p.email, p.display_name, gm.display_name, wl.is_edit
     order by g.created_at desc, g.id desc
     limit ${safeLimit} offset ${safeOffset}`,
    values
  );

  return {
    items: rows.map(mapUsageLog),
    total: Number(countRows[0]?.total ?? 0),
    totalCostCents: Number(countRows[0]?.total_cost_cents ?? 0)
  };
}
