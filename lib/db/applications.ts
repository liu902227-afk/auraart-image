import { randomUUID } from "node:crypto";

import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate, toMysqlUtcDateTime, withTransaction } from "@/lib/db/client";
import { listApplicationPromptExamples } from "@/lib/db/application-prompt-examples";
import type { Application, ApplicationMode } from "@/lib/db/types";

type ApplicationRow = RowDataPacket & {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon_key: string;
  mode: ApplicationMode;
  sort_order: number;
  is_published: 0 | 1 | boolean;
  created_by_admin_id: string | null;
  updated_by_admin_id: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

export type ApplicationInput = {
  name: string;
  slug: string;
  description: string;
  iconKey: string;
  mode: ApplicationMode;
  sortOrder: number;
  isPublished: boolean;
};

function mapApplication(row: ApplicationRow): Application {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon_key: row.icon_key,
    mode: row.mode,
    sort_order: Number(row.sort_order),
    is_published: Boolean(row.is_published),
    created_by_admin_id: row.created_by_admin_id,
    updated_by_admin_id: row.updated_by_admin_id,
    created_at: normalizeMysqlDate(row.created_at),
    updated_at: normalizeMysqlDate(row.updated_at)
  };
}

const applicationSelect = `
  select id, slug, name, description, icon_key, mode, sort_order, is_published,
         created_by_admin_id, updated_by_admin_id, created_at, updated_at
  from applications
`;

async function attachExamples(applications: Application[], publishedOnly?: boolean): Promise<Application[]> {
  if (applications.length === 0) {
    return applications;
  }

  const examples = await listApplicationPromptExamples({
    applicationIds: applications.map((application) => application.id),
    publishedOnly
  });
  const examplesByApplication = new Map<string, typeof examples>();

  for (const example of examples) {
    examplesByApplication.set(example.application_id, [...(examplesByApplication.get(example.application_id) ?? []), example]);
  }

  return applications.map((application) => ({
    ...application,
    prompt_examples: examplesByApplication.get(application.id) ?? []
  }));
}

export async function listApplications(options?: {
  publishedOnly?: boolean;
  includeExamples?: boolean;
  examplesPublishedOnly?: boolean;
}): Promise<Application[]> {
  const filters = options?.publishedOnly ? "where is_published = true" : "";
  const [rows] = await getPool().execute<ApplicationRow[]>(
    `${applicationSelect}
     ${filters}
     order by sort_order asc, created_at desc`
  );
  const applications = rows.map(mapApplication);

  return options?.includeExamples ? attachExamples(applications, options.examplesPublishedOnly) : applications;
}

export async function findApplicationById(id: string, options?: { includeExamples?: boolean; examplesPublishedOnly?: boolean }): Promise<Application | null> {
  const [rows] = await getPool().execute<ApplicationRow[]>(
    `${applicationSelect}
     where id = ?
     limit 1`,
    [id]
  );
  const application = rows[0] ? mapApplication(rows[0]) : null;

  if (!application || !options?.includeExamples) {
    return application;
  }

  const [applicationWithExamples] = await attachExamples([application], options.examplesPublishedOnly);
  return applicationWithExamples ?? null;
}

export async function findApplicationBySlug(slug: string, options?: {
  publishedOnly?: boolean;
  includeExamples?: boolean;
  examplesPublishedOnly?: boolean;
}): Promise<Application | null> {
  const filters = ["slug = ?"];

  if (options?.publishedOnly) {
    filters.push("is_published = true");
  }

  const [rows] = await getPool().execute<ApplicationRow[]>(
    `${applicationSelect}
     where ${filters.join(" and ")}
     limit 1`,
    [slug]
  );
  const application = rows[0] ? mapApplication(rows[0]) : null;

  if (!application || !options?.includeExamples) {
    return application;
  }

  const [applicationWithExamples] = await attachExamples([application], options.examplesPublishedOnly);
  return applicationWithExamples ?? null;
}

export async function createApplication(params: ApplicationInput & { adminId: string }): Promise<Application> {
  const id = randomUUID();
  const now = toMysqlUtcDateTime(new Date());

  await withTransaction(async (connection) => {
    await connection.execute(
      `insert into applications
         (id, slug, name, description, icon_key, mode, sort_order, is_published,
          created_by_admin_id, updated_by_admin_id, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        params.slug,
        params.name,
        params.description,
        params.iconKey,
        params.mode,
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
        "create_application",
        JSON.stringify({
          application_id: id,
          slug: params.slug,
          name: params.name,
          is_published: params.isPublished
        })
      ]
    );
  });

  const application = await findApplicationById(id);

  if (!application) {
    throw new Error("APPLICATION_NOT_FOUND");
  }

  return application;
}

export async function updateApplication(params: ApplicationInput & { id: string; adminId: string }): Promise<Application> {
  await withTransaction(async (connection) => {
    const [result] = await connection.execute<ResultSetHeader>(
      `update applications
       set slug = ?, name = ?, description = ?, icon_key = ?, mode = ?, sort_order = ?,
           is_published = ?, updated_by_admin_id = ?, updated_at = ?
       where id = ?`,
      [
        params.slug,
        params.name,
        params.description,
        params.iconKey,
        params.mode,
        params.sortOrder,
        params.isPublished,
        params.adminId,
        toMysqlUtcDateTime(new Date()),
        params.id
      ]
    );

    if (result.affectedRows === 0) {
      throw new Error("APPLICATION_NOT_FOUND");
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "update_application",
        JSON.stringify({
          application_id: params.id,
          slug: params.slug,
          name: params.name,
          is_published: params.isPublished
        })
      ]
    );
  });

  const application = await findApplicationById(params.id);

  if (!application) {
    throw new Error("APPLICATION_NOT_FOUND");
  }

  return application;
}

export async function deleteApplication(params: { id: string; adminId: string }): Promise<Application> {
  const application = await findApplicationById(params.id);

  if (!application) {
    throw new Error("APPLICATION_NOT_FOUND");
  }

  await withTransaction(async (connection) => {
    const [result] = await connection.execute<ResultSetHeader>("delete from applications where id = ?", [params.id]);

    if (result.affectedRows === 0) {
      throw new Error("APPLICATION_NOT_FOUND");
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "delete_application",
        JSON.stringify({
          application_id: params.id,
          slug: application.slug,
          name: application.name
        })
      ]
    );
  });

  return application;
}
