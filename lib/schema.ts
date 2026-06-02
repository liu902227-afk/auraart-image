import { z } from "zod";

import { MAX_MONEY_AMOUNT_CENTS, parseYuanAmountToCents } from "@/lib/money";

export const imageModelSchema = z.string().trim().min(1).max(80);
export type ImageModel = z.infer<typeof imageModelSchema>;

export const mediaTypeSchema = z.enum(["image", "video"]);
export type MediaType = z.infer<typeof mediaTypeSchema>;

export const aspectRatioSchema = z.enum(["1:1", "16:9", "9:16", "4:3", "3:4"]);
export type AspectRatio = z.infer<typeof aspectRatioSchema>;

export const qualitySchema = z.enum(["low", "medium", "high"]);
export type Quality = z.infer<typeof qualitySchema>;

export const resolutionSchema = z.enum(["1K", "2K", "4K"]);
export type Resolution = z.infer<typeof resolutionSchema>;

export const outputFormatSchema = z.enum(["png", "jpeg", "webp"]);
export type OutputFormat = z.infer<typeof outputFormatSchema>;

export const generationStatusSchema = z.enum(["queued", "running", "succeeded", "failed"]);
export type GenerationStatus = z.infer<typeof generationStatusSchema>;

export const applicationModeSchema = z.enum(["generate", "edit"]);
export type ApplicationMode = z.infer<typeof applicationModeSchema>;

export const promptTextSchema = z
  .string()
  .trim()
  .min(3, "提示词至少需要 3 个字符")
  .max(32000, "提示词不能超过 32000 个字符");

export function parsePromptTemplateTags(value: unknown): string[] {
  const rawTags = (() => {
    if (Array.isArray(value)) {
      return value;
    }

    if (typeof value !== "string") {
      return [];
    }

    const trimmed = value.trim();

    if (!trimmed) {
      return [];
    }

    try {
      const parsed = JSON.parse(trimmed) as unknown;

      if (Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // Fall back to comma/newline parsing for admin form input.
    }

    return trimmed.split(/[\n,，]/);
  })();

  const tags = rawTags
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);

  return [...new Set(tags)];
}

const formBooleanSchema = z.preprocess((value) => {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return value !== 0;
  }

  if (typeof value === "string") {
    return ["1", "true", "on", "yes"].includes(value.trim().toLowerCase());
  }

  return false;
}, z.boolean());

const promptTemplateTagsSchema = z.preprocess(
  parsePromptTemplateTags,
  z.array(z.string().trim().min(1).max(32)).max(8, "标签最多填写 8 个")
);

export const createGenerationSchema = z.object({
  prompt: promptTextSchema,
  model: imageModelSchema.default("gpt-image-2"),
  n: z.coerce.number().int().min(1).max(4).default(1),
  aspectRatio: aspectRatioSchema.default("1:1"),
  quality: qualitySchema.default("medium"),
  resolution: resolutionSchema.default("1K"),
  outputFormat: outputFormatSchema.default("png")
});

export type CreateGenerationInput = z.infer<typeof createGenerationSchema>;

export type GenerateImageInput = {
  jobId: string;
  userId: string;
  prompt: string;
  model: ImageModel;
  n: 1 | 2 | 3 | 4;
  aspectRatio: AspectRatio;
  quality?: Quality;
  resolution?: Resolution;
  outputFormat: OutputFormat;
};

export const editGenerationSchema = createGenerationSchema.extend({
  n: z.coerce.number().int().min(1).max(4).default(1)
});

export type EditGenerationInput = z.infer<typeof editGenerationSchema>;

export type EditImageInput = GenerateImageInput & {
  images: Array<{
    bytes?: Uint8Array;
    b64Json?: string;
    mimeType: string;
    fileName?: string;
  }>;
};

const yuanAmountSchema = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const cents = parseYuanAmountToCents(value);

  if (cents === null) {
    ctx.addIssue({ code: "custom", message: "请输入正确金额，最多两位小数" });
    return z.NEVER;
  }

  if (Math.abs(cents) > MAX_MONEY_AMOUNT_CENTS) {
    ctx.addIssue({ code: "custom", message: "单笔金额不能超过 100 万元" });
    return z.NEVER;
  }

  return cents;
});

export const adminBalanceSchema = z.object({
  email: z.string().email("请输入有效邮箱").transform((email) => email.toLowerCase()),
  amount: yuanAmountSchema.refine((value) => value !== 0, "金额变动不能为 0"),
  reason: z.string().trim().min(2, "请填写原因").max(200)
});

export type AdminBalanceInput = z.infer<typeof adminBalanceSchema>;

export const adminBalanceAdjustmentSchema = z.object({
  amount: yuanAmountSchema.refine((value) => value !== 0, "金额变动不能为 0"),
  reason: z.string().trim().min(2, "请填写原因").max(200)
});

export const rechargeBalanceSchema = z.object({
  amount: yuanAmountSchema.refine((value) => value >= 1000, "充值金额最低 10 元起"),
  paymentScene: z.enum(["pc", "h5"]).default("pc")
});

export type RechargeBalanceInput = z.infer<typeof rechargeBalanceSchema>;

export const modelProviderSchema = z.enum(["openai", "banana-rest", "mock"]);

const modelDefaultsSchema = z.object({
  aspectRatio: aspectRatioSchema.default("1:1"),
  quality: qualitySchema.default("medium"),
  resolution: resolutionSchema.default("1K"),
  outputFormat: outputFormatSchema.default("png"),
  n: z.coerce.number().int().min(1).max(4).default(1)
});

const positivePriceSchema = yuanAmountSchema.refine((value) => value > 0, "价格必须大于 0");

const priceRowSchema = z.object({
  "1K": positivePriceSchema,
  "2K": positivePriceSchema,
  "4K": positivePriceSchema
});

const priceMatrixSchema = z.object({
  low: priceRowSchema,
  medium: priceRowSchema,
  high: priceRowSchema
});

const optionalUrlSchema = z
  .string()
  .trim()
  .max(1024)
  .optional()
  .transform((value) => value || undefined)
  .refine((value) => {
    if (!value) {
      return true;
    }

    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "请输入完整接口地址");

export const adminChannelSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  displayName: z.string().trim().min(1).max(120),
  textToImageUrl: optionalUrlSchema,
  imageEditUrl: optionalUrlSchema,
  apiKey: z.string().trim().max(1024).optional(),
  isEnabled: z.coerce.boolean().default(true)
});

export const adminModelSchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  displayName: z.string().trim().min(1).max(120),
  apiModelName: z.string().trim().min(1).max(120),
  modelType: z.literal("image").default("image"),
  pricing: z.unknown(),
  editPricing: z.unknown().optional(),
  defaults: modelDefaultsSchema.optional(),
  channelIds: z.array(z.string().trim().min(1).max(120)).default([]),
  isEnabled: z.coerce.boolean().default(true)
}).transform((value, ctx) => {
  const pricing = priceMatrixSchema.safeParse(value.pricing);

  if (!pricing.success) {
    for (const issue of pricing.error.issues) {
      ctx.addIssue({ ...issue, path: ["pricing", ...issue.path] });
    }

    return z.NEVER;
  }

  const editPricing = priceMatrixSchema.safeParse(value.editPricing ?? value.pricing);

  if (!editPricing.success) {
    for (const issue of editPricing.error.issues) {
      ctx.addIssue({ ...issue, path: ["editPricing", ...issue.path] });
    }

    return z.NEVER;
  }

  return {
    ...value,
    pricing: pricing.data,
    editPricing: editPricing.data
  };
});

export const adminPromptTemplateSchema = z.object({
  title: z.string().trim().min(1, "请填写模板标题").max(120, "模板标题不能超过 120 个字符"),
  category: z.string().trim().min(1, "请填写分类").max(80, "分类不能超过 80 个字符"),
  styleLabel: z.string().trim().min(1, "请填写风格").max(80, "风格不能超过 80 个字符"),
  tags: promptTemplateTagsSchema.default([]),
  prompt: promptTextSchema,
  sortOrder: z.coerce.number().int("排序必须是整数").min(-9999).max(9999).default(0),
  isPublished: formBooleanSchema.default(false)
});

export type AdminPromptTemplateInput = z.infer<typeof adminPromptTemplateSchema>;

export const adminApplicationPromptExampleSchema = adminPromptTemplateSchema;
export type AdminApplicationPromptExampleInput = z.infer<typeof adminApplicationPromptExampleSchema>;

export const adminApplicationSchema = z.object({
  name: z.string().trim().min(1, "请填写应用名称").max(120, "应用名称不能超过 120 个字符"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "请填写应用链接标识")
    .max(80, "应用链接标识不能超过 80 个字符")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "应用链接标识只能包含小写字母、数字和短横线"),
  description: z.string().trim().min(1, "请填写应用描述").max(500, "应用描述不能超过 500 个字符"),
  iconKey: z.string().trim().min(1, "请选择应用图标").max(80),
  mode: applicationModeSchema.default("generate"),
  sortOrder: z.coerce.number().int("排序必须是整数").min(-9999).max(9999).default(0),
  isPublished: formBooleanSchema.default(true)
});

export type AdminApplicationInput = z.infer<typeof adminApplicationSchema>;

export const rechargeOrderStatusSchema = z.enum(["pending", "paid", "failed", "cancelled", "refunded"]);

export const reconcileRechargeOrderSchema = z.object({
  status: z.enum(["paid", "cancelled"]),
  reason: z.string().trim().min(2, "请填写原因").max(200)
});

export const signInSchema = z.object({
  email: z.string().email("请输入有效邮箱").transform((email) => email.toLowerCase()),
  password: z.string().min(1, "请输入密码")
});

export const signUpSchema = z.object({
  email: z.string().email("请输入有效邮箱").transform((email) => email.toLowerCase()),
  password: z.string().min(6, "密码至少需要 6 位"),
  displayName: z.string().trim().max(40).optional()
});
