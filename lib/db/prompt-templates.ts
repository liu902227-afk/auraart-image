import { randomUUID } from "node:crypto";

import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate, toMysqlUtcDateTime, withTransaction } from "@/lib/db/client";
import type { PromptTemplate } from "@/lib/db/types";

type PromptTemplateRow = RowDataPacket & {
  id: string;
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
};

type PromptTemplateInput = {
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

function mapPromptTemplate(row: PromptTemplateRow): PromptTemplate {
  return {
    id: row.id,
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
    cover_url: `/api/prompt-templates/${row.id}/cover`,
    cover_thumbnail_url: `/api/prompt-templates/${row.id}/cover?variant=thumbnail`
  };
}

const promptTemplateSelect = `
  select id, title, category, style_label, tags, prompt,
         cover_storage_path, cover_mime_type, sort_order, is_published,
         created_by_admin_id, updated_by_admin_id, created_at, updated_at
  from prompt_templates
`;

export async function listPromptTemplates(options?: {
  publishedOnly?: boolean;
}): Promise<PromptTemplate[]> {
  const filters = options?.publishedOnly ? "where is_published = true" : "";
  const [rows] = await getPool().execute<PromptTemplateRow[]>(
    `${promptTemplateSelect}
     ${filters}
     order by sort_order asc, created_at desc`
  );

  return rows.map(mapPromptTemplate);
}

export async function findPromptTemplateById(id: string): Promise<PromptTemplate | null> {
  const [rows] = await getPool().execute<PromptTemplateRow[]>(
    `${promptTemplateSelect}
     where id = ?
     limit 1`,
    [id]
  );

  return rows[0] ? mapPromptTemplate(rows[0]) : null;
}

export async function findPublishedPromptTemplateById(id: string): Promise<PromptTemplate | null> {
  const [rows] = await getPool().execute<PromptTemplateRow[]>(
    `${promptTemplateSelect}
     where id = ? and is_published = true
     limit 1`,
    [id]
  );

  return rows[0] ? mapPromptTemplate(rows[0]) : null;
}

export async function createPromptTemplate(params: PromptTemplateInput & {
  id?: string;
  coverStoragePath: string;
  coverMimeType: string;
  adminId: string;
}): Promise<PromptTemplate> {
  const id = params.id ?? randomUUID();
  const now = toMysqlUtcDateTime(new Date());

  await withTransaction(async (connection) => {
    await connection.execute(
      `insert into prompt_templates
         (id, title, category, style_label, tags, prompt, cover_storage_path, cover_mime_type,
          sort_order, is_published, created_by_admin_id, updated_by_admin_id, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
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
        "create_prompt_template",
        JSON.stringify({
          prompt_template_id: id,
          title: params.title,
          category: params.category,
          is_published: params.isPublished
        })
      ]
    );
  });

  const template = await findPromptTemplateById(id);

  if (!template) {
    throw new Error("PROMPT_TEMPLATE_NOT_FOUND");
  }

  return template;
}

export async function updatePromptTemplate(params: PromptTemplateInput & {
  id: string;
  coverStoragePath?: string;
  coverMimeType?: string;
  adminId: string;
}): Promise<PromptTemplate> {
  const updates = [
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
      `update prompt_templates
       set ${updates.join(", ")}
       where id = ?`,
      [...values, params.id]
    );

    if (result.affectedRows === 0) {
      throw new Error("PROMPT_TEMPLATE_NOT_FOUND");
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "update_prompt_template",
        JSON.stringify({
          prompt_template_id: params.id,
          title: params.title,
          category: params.category,
          is_published: params.isPublished,
          cover_replaced: Boolean(params.coverStoragePath)
        })
      ]
    );
  });

  const template = await findPromptTemplateById(params.id);

  if (!template) {
    throw new Error("PROMPT_TEMPLATE_NOT_FOUND");
  }

  return template;
}

export async function deletePromptTemplate(params: {
  id: string;
  adminId: string;
}): Promise<PromptTemplate> {
  const existing = await findPromptTemplateById(params.id);

  if (!existing) {
    throw new Error("PROMPT_TEMPLATE_NOT_FOUND");
  }

  await withTransaction(async (connection) => {
    const [result] = await connection.execute<ResultSetHeader>("delete from prompt_templates where id = ?", [params.id]);

    if (result.affectedRows === 0) {
      throw new Error("PROMPT_TEMPLATE_NOT_FOUND");
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "delete_prompt_template",
        JSON.stringify({
          prompt_template_id: params.id,
          title: existing.title
        })
      ]
    );
  });

  return existing;
}
