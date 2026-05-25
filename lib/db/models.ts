import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { getPool, normalizeMysqlDate, withTransaction } from "@/lib/db/client";
import type { GenerationChannelRow, GenerationModelRow, ModelPricing } from "@/lib/db/types";
import { getBasePriceCentsForPricing, normalizePricingMatrix } from "@/lib/models";
import type { ImageModel, MediaType } from "@/lib/schema";

type ModelRow = RowDataPacket & {
  id: string;
  display_name: string;
  api_model_name: string;
  model_type: MediaType;
  price_cents: number;
  pricing: string | ModelPricing;
  edit_pricing: string | ModelPricing | null;
  defaults: string | Record<string, unknown>;
  is_enabled: 0 | 1 | boolean;
  created_at: string | Date;
};

type ChannelRow = RowDataPacket & {
  id: string;
  display_name: string;
  text_to_image_url: string | null;
  image_edit_url: string | null;
  text_to_video_url: string | null;
  image_to_video_url: string | null;
  api_key: string | null;
  is_enabled: 0 | 1 | boolean;
  created_at: string | Date;
};

type ModelChannelRow = ChannelRow & {
  model_id: string;
};

type CountRow = RowDataPacket & {
  total: number;
};

function parseJson<T>(value: string | T): T {
  if (typeof value !== "string") {
    return value;
  }

  return JSON.parse(value) as T;
}

function mapChannel(row: ChannelRow, options?: { includeApiKey?: boolean }): GenerationChannelRow {
  return {
    id: row.id,
    display_name: row.display_name,
    text_to_image_url: row.text_to_image_url,
    image_edit_url: row.image_edit_url,
    text_to_video_url: row.text_to_video_url,
    image_to_video_url: row.image_to_video_url,
    api_key: options?.includeApiKey ? row.api_key : null,
    api_key_set: Boolean(row.api_key),
    is_enabled: Boolean(row.is_enabled),
    created_at: normalizeMysqlDate(row.created_at)
  };
}

function mapModel(row: ModelRow, channels: GenerationChannelRow[] = []): GenerationModelRow {
  const modelType = row.model_type ?? "image";
  const rawPricing = row.pricing ? parseJson<ModelPricing>(row.pricing) : undefined;
  const rawEditPricing = row.edit_pricing ? parseJson<ModelPricing>(row.edit_pricing) : rawPricing;
  const pricing = normalizePricingMatrix(rawPricing, row.price_cents);
  const editPricing = normalizePricingMatrix(rawEditPricing, row.price_cents);

  return {
    id: row.id,
    display_name: row.display_name,
    api_model_name: row.api_model_name,
    model_type: modelType,
    price_cents: row.price_cents,
    pricing,
    edit_pricing: editPricing,
    defaults: parseJson<Record<string, unknown>>(row.defaults),
    is_enabled: Boolean(row.is_enabled),
    created_at: normalizeMysqlDate(row.created_at),
    channels
  };
}

async function attachChannels(
  models: GenerationModelRow[],
  options?: { includeApiKeys?: boolean }
): Promise<GenerationModelRow[]> {
  if (models.length === 0) {
    return models;
  }

  const placeholders = models.map(() => "?").join(",");
  const [rows] = await getPool().execute<ModelChannelRow[]>(
    `select mc.model_id, c.id, c.display_name, c.text_to_image_url, c.image_edit_url, c.text_to_video_url, c.image_to_video_url, c.api_key, c.is_enabled, c.created_at
     from generation_model_channels mc
     inner join generation_channels c on c.id = mc.channel_id
     where mc.model_id in (${placeholders})
     order by c.created_at asc`,
    models.map((model) => model.id)
  );
  const channelsByModel = new Map<string, GenerationChannelRow[]>();

  for (const row of rows) {
    const channel = mapChannel(row, { includeApiKey: options?.includeApiKeys });
    channelsByModel.set(row.model_id, [...(channelsByModel.get(row.model_id) ?? []), channel]);
  }

  return models.map((model) => ({
    ...model,
    channels: channelsByModel.get(model.id) ?? []
  }));
}

export async function findGenerationModel(
  modelId: ImageModel,
  options?: { includeApiKeys?: boolean }
): Promise<GenerationModelRow | null> {
  const [rows] = await getPool().execute<ModelRow[]>(
    "select id, display_name, api_model_name, model_type, price_cents, pricing, edit_pricing, defaults, is_enabled, created_at from generation_models where id = ? limit 1",
    [modelId]
  );

  if (!rows[0]) {
    return null;
  }

  const [model] = await attachChannels([mapModel(rows[0])], options);
  return model ?? null;
}

export async function listGenerationModels(options?: {
  enabledOnly?: boolean;
  includeApiKeys?: boolean;
  modelType?: MediaType;
}): Promise<GenerationModelRow[]> {
  const where: string[] = [];
  const values: string[] = [];

  if (options?.enabledOnly) {
    where.push("is_enabled = true");
  }

  if (options?.modelType) {
    where.push("model_type = ?");
    values.push(options.modelType);
  }

  const whereSql = where.length > 0 ? ` where ${where.join(" and ")}` : "";
  const [rows] = await getPool().execute<ModelRow[]>(
    `select id, display_name, api_model_name, model_type, price_cents, pricing, edit_pricing, defaults, is_enabled, created_at
     from generation_models${whereSql}
     order by created_at asc`,
    values
  );
  const models = await attachChannels(rows.map((row) => mapModel(row)), options);

  if (options?.enabledOnly) {
    return models.filter((model) => model.channels.some((channel) => channel.is_enabled));
  }

  return models;
}

export async function findGenerationChannel(
  channelId: string,
  options?: { includeApiKey?: boolean }
): Promise<GenerationChannelRow | null> {
  const [rows] = await getPool().execute<ChannelRow[]>(
    "select id, display_name, text_to_image_url, image_edit_url, text_to_video_url, image_to_video_url, api_key, is_enabled, created_at from generation_channels where id = ? limit 1",
    [channelId]
  );

  return rows[0] ? mapChannel(rows[0], options) : null;
}

export async function listGenerationChannels(options?: {
  enabledOnly?: boolean;
  includeApiKeys?: boolean;
}): Promise<GenerationChannelRow[]> {
  const where = options?.enabledOnly ? " where is_enabled = true" : "";
  const [rows] = await getPool().execute<ChannelRow[]>(
    `select id, display_name, text_to_image_url, image_edit_url, text_to_video_url, image_to_video_url, api_key, is_enabled, created_at
     from generation_channels${where}
     order by created_at asc`
  );

  return rows.map((row) => mapChannel(row, { includeApiKey: options?.includeApiKeys }));
}

export async function upsertGenerationChannel(params: {
  id: string;
  displayName: string;
  textToImageUrl?: string | null;
  imageEditUrl?: string | null;
  textToVideoUrl?: string | null;
  imageToVideoUrl?: string | null;
  apiKey?: string | null;
  isEnabled: boolean;
  adminId: string;
}): Promise<GenerationChannelRow> {
  await getPool().execute(
    `insert into generation_channels (id, display_name, text_to_image_url, image_edit_url, text_to_video_url, image_to_video_url, api_key, is_enabled)
     values (?, ?, ?, ?, ?, ?, ?, ?)
     on duplicate key update
       display_name = values(display_name),
       text_to_image_url = values(text_to_image_url),
       image_edit_url = values(image_edit_url),
       text_to_video_url = values(text_to_video_url),
       image_to_video_url = values(image_to_video_url),
       api_key = coalesce(values(api_key), api_key),
       is_enabled = values(is_enabled)`,
    [
      params.id,
      params.displayName,
      params.textToImageUrl || null,
      params.imageEditUrl || null,
      params.textToVideoUrl || null,
      params.imageToVideoUrl || null,
      params.apiKey || null,
      params.isEnabled
    ]
  );

  await getPool().execute(
    "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
    [
      params.adminId,
      "upsert_channel",
      JSON.stringify({
        channel_id: params.id,
        text_to_image_url: params.textToImageUrl ?? null,
        image_edit_url: params.imageEditUrl ?? null,
        text_to_video_url: params.textToVideoUrl ?? null,
        image_to_video_url: params.imageToVideoUrl ?? null,
        is_enabled: params.isEnabled
      })
    ]
  );

  const channel = await findGenerationChannel(params.id);

  if (!channel) {
    throw new Error("CHANNEL_NOT_FOUND");
  }

  return channel;
}

export async function deleteGenerationChannel(params: {
  id: string;
  adminId: string;
}): Promise<void> {
  const [result] = await getPool().execute<ResultSetHeader>("delete from generation_channels where id = ?", [params.id]);

  if (result.affectedRows === 0) {
    throw new Error("CHANNEL_NOT_FOUND");
  }

  await getPool().execute(
    "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
    [
      params.adminId,
      "delete_channel",
      JSON.stringify({
        channel_id: params.id
      })
    ]
  );
}

export async function upsertGenerationModel(params: {
  id: string;
  displayName: string;
  apiModelName: string;
  modelType: MediaType;
  pricing: ModelPricing;
  editPricing: ModelPricing;
  defaults: Record<string, unknown>;
  channelIds: string[];
  isEnabled: boolean;
  adminId: string;
}): Promise<GenerationModelRow> {
  const basePriceCents = getBasePriceCentsForPricing({ modelType: params.modelType, pricing: params.pricing });
  const channelIds = [...new Set(params.channelIds)];

  await withTransaction(async (connection) => {
    await connection.execute(
      `insert into generation_models (id, display_name, api_model_name, model_type, description, price_cents, pricing, edit_pricing, defaults, is_enabled)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on duplicate key update
         display_name = values(display_name),
         api_model_name = values(api_model_name),
         model_type = values(model_type),
         description = values(description),
         price_cents = values(price_cents),
         pricing = values(pricing),
         edit_pricing = values(edit_pricing),
         defaults = values(defaults),
         is_enabled = values(is_enabled)`,
      [
        params.id,
        params.displayName,
        params.apiModelName,
        params.modelType,
        params.displayName,
        basePriceCents,
        JSON.stringify(params.pricing),
        JSON.stringify(params.editPricing),
        JSON.stringify(params.defaults),
        params.isEnabled
      ]
    );

    await connection.execute("delete from generation_model_channels where model_id = ?", [params.id]);

    if (channelIds.length > 0) {
      const valuesSql = channelIds.map(() => "(?, ?)").join(", ");
      await connection.execute(
        `insert into generation_model_channels (model_id, channel_id) values ${valuesSql}`,
        channelIds.flatMap((channelId) => [params.id, channelId])
      );
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "upsert_model",
        JSON.stringify({
          model_id: params.id,
          api_model_name: params.apiModelName,
          model_type: params.modelType,
          pricing: params.pricing,
          edit_pricing: params.editPricing,
          channel_ids: channelIds,
          is_enabled: params.isEnabled
        })
      ]
    );
  });

  const model = await findGenerationModel(params.id);

  if (!model) {
    throw new Error("MODEL_NOT_FOUND");
  }

  return model;
}

export async function deleteGenerationModel(params: {
  id: string;
  adminId: string;
}): Promise<void> {
  const [countRows] = await getPool().execute<CountRow[]>(
    "select count(*) as total from generation_jobs where model_id = ?",
    [params.id]
  );

  if (Number(countRows[0]?.total ?? 0) > 0) {
    throw new Error("MODEL_HAS_USAGE");
  }

  await withTransaction(async (connection) => {
    const [result] = await connection.execute<ResultSetHeader>("delete from generation_models where id = ?", [params.id]);

    if (result.affectedRows === 0) {
      throw new Error("MODEL_NOT_FOUND");
    }

    await connection.execute(
      "insert into admin_audit_log (id, admin_id, action, target_user_id, metadata) values (uuid(), ?, ?, null, ?)",
      [
        params.adminId,
        "delete_model",
        JSON.stringify({
          model_id: params.id
        })
      ]
    );
  });
}
