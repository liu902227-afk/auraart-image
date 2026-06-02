import { randomUUID } from "node:crypto";

import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate, toMysqlUtcDateTime, withTransaction } from "@/lib/db/client";
import type { ApplicationMode, ApplicationPromptExample } from "@/lib/db/types";

type ApplicationPromptExampleRow = RowDataPacket & {
  id: string;
  application_id: string;
  title: string;
  category: string;
  style_label: string;
  tags: string | string[];
  prompt: string;
  cover_storage_path: string;
  cover_mime_type: string;
  sort_order: number;
  is_published: 0 | 1 | boolean;
  created_by_admin_id: string | null;
  updated_by_admin_id: string | null;
  created_at: string | Date;
  updated_at: string | Date;
  application_slug: string | null;
  application_name: string | null;
  application_mode: ApplicationMode | null;
};

export type ApplicationPromptExampleInput = {
  applicationId: string;
  title: string;
  category: string;
  styleLabel: string;
  tags: string[];
  prompt: string;
  sortOrder: number;
  isPublished: boolean;
};

function parseTags(value: string | string[]): string[] {
  if (Array.isArray(value)) {
    return value;
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function mapApplicationPromptExample(row: ApplicationPromptExampleRow): ApplicationPromptExample {
  return {
    id: row.id,
    application_id: row.application_id,
    application: row.application_slug && row.application_name && row.application_mode
      ? {
          id: row.application_id,
          slug: row.application_slug,
          name: row.application_name,
          mode: row.application_mode
        }
      : null,
    title: row.title,
    category: row.category,
    style_label: row.style_label,
    tags: parseTags(row.tags),
    prompt: row.prompt,
    cover_storage_path: row.cover_storage_path,
    cover_mime_type: row.cover_mime_type,
    sort_order: Number(row.sort_order),
    is_published: Boolean(row.is_published),
    created_by_admin_id: row.created_by_admin_id,
    updated_by_admin_id: row.updated_by_admin_id,
    created_at: normalizeMysqlDate(row.created_at),
    updated_at: normalizeMysqlDate(row.updated_at),
    cover_url: `/api/application-examples/${row.id}/cover`,
    cover_thumbnail_url: `/api/application-examples/${row.id}/cover?variant=thumbnail`
  };
}

const applicationPromptExampleSelect = `
  select ape.id, ape.application_id, ape.title, ape.category, ape.style_label, ape.tags, ape.prompt,
         ape.cover_storage_path, ape.cover_mime_type, ape.sort_order, ape.is_published,
         ape.created_by_admin_id, ape.updated_by_admin_id, ape.created_at, ape.updated_at,
         a.slug as application_slug, a.name as application_name, a.mode as application_mode
  from application_prompt_examples ape
  left join applications a on a.id = ape.application_id
`;

export async function listApplicationPromptExamples(options?: {
  publishedOnly?: boolean;
  applicationId?: string;
  applicationIds?: string[];
}): Promise<ApplicationPromptExample[]> {
  const filters: string[] = [];
  const values: string[] = [];

  if (options?.publishedOnly) {
    filters.push("ape.is_published = true");
  }

  if (options?.applicationId) {
    filters.push("ape.application_id = ?");
    values.push(options.applicationId);
  }

  if (options?.applicationIds) {
    if (options.applicationIds.length === 0) {
      return [];
    }

    filters.push(`ape.application_id in (${options.applicationIds.map(() => "?").join(",")})`);
    values.push(...options.applicationIds);
  }

  const where = filters.length > 0 ? `where ${filters.join(" and ")}` : "";
  const [rows] = await getPool().execute<ApplicationPromptExampleRow[]>(
    `${applicationPromptExampleSelect}
     ${where}
     order by ape.sort_order asc, ape.created_at desc`,
    values
  );

  return rows.map(mapApplicationPromptExample);
}

export async function findApplicationPromptExampleById(id: string): Promise<ApplicationPromptExample | null> {
  const [rows] = await getPool().execute<ApplicationPromptExampleRow[]>(
    `${applicationPromptExampleSelect}
     where ape.id = ?
     limit 1`,
    [id]
  );

  return rows[0] ? mapApplicationPromptExample(rows[0]) : null;
}

export async function findPublishedApplicationPromptExampleById(id: string): Promise<ApplicationPromptExample | null> {
  const [rows] = await getPool().execute<ApplicationPromptExampleRow[]>(
    `${applicationPromptExampleSelect}
     where ape.id = ? and ape.is_published = true and a.is_published = true
     limit 1`,
    [id]
  );

  return rows[0] ? mapApplicationPromptExample(rows[0]) : null;
}

export async function createApplicationPromptExample(params: ApplicationPromptExampleInput & {
  id?: string;
  coverStoragePath: string;
  coverMimeType: string;
  adminId: string;
}): Promise<ApplicationPromptExample> {
  const id = params.id ?? randomUUID();
  const now = toMysqlUtcDateTime(new Date());

  await withTransaction(async (connection) => {
    await connection.execute(
      `insert into application_prompt_examples
         (id, application_id, title, category, style_label, tags, prompt, cover_storage_path, cover_mime_type,
          sort_order, is_published, created_by_admin_id, updated_by_admin_id, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        params.applicationId,
        params.title,
        params.category,
        params.styleLabel,
        JSON.stringify(params.tags),
        params.prompt,
        params.coverStoragePath,
        params.coverMimeType,
        params.sortOrder,
        params.isPublished,
        params.adminId,
        params.adminId,
        now,
        now
      ]
    );

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "create_application_prompt_example",
        JSON.stringify({
          application_prompt_example_id: id,
          application_id: params.applicationId,
          title: params.title,
          category: params.category,
          is_published: params.isPublished
        })
      ]
    );
  });

  const example = await findApplicationPromptExampleById(id);

  if (!example) {
    throw new Error("APPLICATION_PROMPT_EXAMPLE_NOT_FOUND");
  }

  return example;
}

export async function updateApplicationPromptExample(params: ApplicationPromptExampleInput & {
  id: string;
  coverStoragePath?: string;
  coverMimeType?: string;
  adminId: string;
}): Promise<ApplicationPromptExample> {
  const updates = [
    "application_id = ?",
    "title = ?",
    "category = ?",
    "style_label = ?",
    "tags = ?",
    "prompt = ?",
    "sort_order = ?",
    "is_published = ?",
    "updated_by_admin_id = ?",
    "updated_at = ?"
  ];
  const values: Array<string | number | boolean> = [
    params.applicationId,
    params.title,
    params.category,
    params.styleLabel,
    JSON.stringify(params.tags),
    params.prompt,
    params.sortOrder,
    params.isPublished,
    params.adminId,
    toMysqlUtcDateTime(new Date())
  ];

  if (params.coverStoragePath && params.coverMimeType) {
    updates.push("cover_storage_path = ?", "cover_mime_type = ?");
    values.push(params.coverStoragePath, params.coverMimeType);
  }

  await withTransaction(async (connection) => {
    const [result] = await connection.execute<ResultSetHeader>(
      `update application_prompt_examples
       set ${updates.join(", ")}
       where id = ?`,
      [...values, params.id]
    );

    if (result.affectedRows === 0) {
      throw new Error("APPLICATION_PROMPT_EXAMPLE_NOT_FOUND");
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "update_application_prompt_example",
        JSON.stringify({
          application_prompt_example_id: params.id,
          application_id: params.applicationId,
          title: params.title,
          category: params.category,
          is_published: params.isPublished,
          cover_replaced: Boolean(params.coverStoragePath)
        })
      ]
    );
  });

  const example = await findApplicationPromptExampleById(params.id);

  if (!example) {
    throw new Error("APPLICATION_PROMPT_EXAMPLE_NOT_FOUND");
  }

  return example;
}

export async function deleteApplicationPromptExample(params: {
  id: string;
  adminId: string;
}): Promise<ApplicationPromptExample> {
  const existing = await findApplicationPromptExampleById(params.id);

  if (!existing) {
    throw new Error("APPLICATION_PROMPT_EXAMPLE_NOT_FOUND");
  }

  await withTransaction(async (connection) => {
    const [result] = await connection.execute<ResultSetHeader>("delete from application_prompt_examples where id = ?", [params.id]);

    if (result.affectedRows === 0) {
      throw new Error("APPLICATION_PROMPT_EXAMPLE_NOT_FOUND");
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "delete_application_prompt_example",
        JSON.stringify({
          application_prompt_example_id: params.id,
          application_id: existing.application_id,
          title: existing.title
        })
      ]
    );
  });

  return existing;
}
