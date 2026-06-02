import { ZodError } from "zod";

import type { ImageModel, MediaType } from "@/lib/schema";
import type { CurrentUser } from "@/lib/auth";
import { findProfileById } from "@/lib/db/users";
import { countReservedWorkSlotsByUser } from "@/lib/db/generations";
import { findGenerationModel } from "@/lib/db/models";
import { getSavedWorkLimitMessage } from "@/lib/generation-limits";

export async function ensureProfileForUser(user: CurrentUser) {
  const profile = await findProfileById(user.id);

  if (!profile) {
    throw new Error("PROFILE_NOT_FOUND");
  }

  return profile;
}

export async function getEnabledModel(modelId: ImageModel, expectedType?: MediaType) {
  const data = await findGenerationModel(modelId, { includeApiKeys: true });

  if (!data) {
    throw new Error("MODEL_NOT_FOUND");
  }

  if (!data.is_enabled) {
    throw new Error("MODEL_DISABLED");
  }

  if (expectedType && data.model_type !== expectedType) {
    throw new Error("MODEL_TYPE_MISMATCH");
  }

  if (!data.channels.some((channel) => channel.is_enabled)) {
    throw new Error("MODEL_NO_CHANNEL");
  }

  return data;
}

export async function ensureSavedWorkCapacity(userId: string, requestedSlots: number) {
  const usedSlots = await countReservedWorkSlotsByUser(userId);
  const limitMessage = getSavedWorkLimitMessage(usedSlots, requestedSlots);

  if (limitMessage) {
    throw new Error(limitMessage);
  }
}

export function getDatabaseErrorMessage(error: unknown): string {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "请求参数无效。";
  }

  if (error instanceof Error) {
    if (error.message.includes("INSUFFICIENT_BALANCE")) {
      return "余额不足，请先充值。";
    }

    if (error.message.includes("INVALID_MONEY_AMOUNT")) {
      return "金额格式无效。";
    }

    if (error.message.includes("MODEL_DISABLED")) {
      return "当前模型已停用。";
    }

    if (error.message.includes("MODEL_NOT_FOUND")) {
      return "模型不存在或未配置。";
    }

    if (error.message.includes("MODEL_TYPE_MISMATCH")) {
      return "所选模型不支持当前创作类型。";
    }

    if (error.message.includes("MODEL_HAS_USAGE")) {
      return "该模型已有生成记录，不能删除。可以将它停用。";
    }

    if (error.message.includes("MODEL_NO_CHANNEL")) {
      return "当前模型没有可用渠道。";
    }

    if (error.message.includes("CHANNEL_NOT_FOUND")) {
      return "渠道不存在或未配置。";
    }

    if (error.message.includes("PROFILE_NOT_FOUND_OR_NEGATIVE_BALANCE")) {
      return "账户不存在或余额不足，不能扣成负数。";
    }

    if (error.message.includes("PROFILE_NOT_FOUND")) {
      return "账户资料不存在，请重新登录。";
    }

    if (error.message.includes("JOB_NOT_FOUND")) {
      return "生成任务不存在。";
    }

    if (error.message.includes("PROMPT_TEMPLATE_NOT_FOUND")) {
      return "模板不存在或已下架。";
    }

    if (error.message.includes("APPLICATION_NOT_FOUND")) {
      return "应用不存在或已下架。";
    }

    if (error.message.includes("APPLICATION_PROMPT_EXAMPLE_NOT_FOUND")) {
      return "应用示例不存在或已下架。";
    }

    if ((error.message.includes("applications_slug_unique") || error.message.includes("Duplicate entry")) && error.message.includes("applications")) {
      return "应用链接标识已存在，请换一个。";
    }

    if (error.message.includes("PROMPT_TEMPLATE_COVER_REQUIRED")) {
      return "请上传模板封面图。";
    }

    if (error.message.includes("PROMPT_TEMPLATE_COVER_UNSUPPORTED_TYPE")) {
      return "模板封面仅支持 PNG、JPEG 或 WebP。";
    }

    if (error.message.includes("PROMPT_TEMPLATE_COVER_INVALID_SIZE")) {
      return "模板封面大小必须在 1B 到 10MB 之间。";
    }

    if (error.message.includes("PROMPT_TEMPLATE_COVER_MISSING")) {
      return "模板封面文件不存在。";
    }

    if (error.message.includes("GENERATION_IN_PROGRESS")) {
      return "生成中的作品暂不能删除，请完成后再操作。";
    }

    if (error.message.includes("RECHARGE_ORDER_NOT_RECONCILABLE")) {
      return "当前充值订单状态不允许对账。";
    }

    if (error.message.includes("RECHARGE_ORDER_NOT_FOUND")) {
      return "充值订单不存在。";
    }

    if (error.message.includes("Unsupported payment provider")) {
      return "支付渠道暂未支持。";
    }

    if (error.message.includes("Missing required environment variable: ALIPAY_")) {
      return "支付宝支付参数未配置完整，请检查 ALIPAY_APP_ID、ALIPAY_PRIVATE_KEY 和 ALIPAY_PUBLIC_KEY。";
    }

    if (error.message.includes("ALIPAY_PUBLIC_KEY_MUST_BE_ALIPAY_PUBLIC_KEY_NOT_APP_PUBLIC_KEY")) {
      return "支付宝公钥配置错误，请填写支付宝公钥，不要填写应用公钥。";
    }

    if (
      error.message.includes("INVALID_ALIPAY_APP_ID") ||
      error.message.includes("INVALID_ALIPAY_SELLER_ID") ||
      error.message.includes("INVALID_ALIPAY_SIGNATURE") ||
      error.message.includes("INVALID_ALIPAY_CALLBACK")
    ) {
      return "支付宝回调校验失败。";
    }

    if (error.message.includes("INVALID_STORAGE_PATH")) {
      return "文件路径无效。";
    }

    if (error.message.includes("PROVIDER_NO_IMAGE")) {
      return "上游未返回可保存的图片。";
    }

    if (error.message.includes("PROVIDER_NO_VIDEO")) {
      return "上游未返回可保存的视频。";
    }

    if (error.message.includes("IMAGE_TO_VIDEO_SOURCE_REQUIRED")) {
      return "请上传图生视频的起始帧和结束帧。";
    }

    if (error.message.includes("IMAGE_TO_VIDEO_UNSUPPORTED_TYPE")) {
      return "图生视频仅支持 PNG、JPEG 或 WebP。";
    }

    if (error.message.includes("IMAGE_TO_VIDEO_INVALID_SIZE")) {
      return "图生视频每张源图大小必须在 1B 到 50MB 之间。";
    }

    if (error.message.includes("VIDEO_GATEWAY_TIMEOUT")) {
      return "视频生成请求超时。";
    }

    if (error.message.includes("safety_violations") || error.message.includes("rejected by the safety system")) {
      return "内容安全系统拒绝了这次请求，请调整提示词或输入图片后重试。";
    }

    if (error.message.includes("BANANA_PRO_SINGLE_IMAGE_ONLY")) {
      return "Banana Pro 当前一次只支持生成 1 张图片。";
    }

    if (error.message.includes("IMAGE_EDIT_SOURCE_REQUIRED")) {
      return "请上传需要编辑的图片。";
    }

    if (error.message.includes("IMAGE_EDIT_TOO_MANY_SOURCES")) {
      return "图片编辑最多上传 3 张图片。";
    }

    if (error.message.includes("IMAGE_EDIT_UNSUPPORTED_TYPE")) {
      return "图片编辑仅支持 PNG、JPEG 或 WebP。";
    }

    if (error.message.includes("IMAGE_EDIT_INVALID_SIZE")) {
      return "上传图片大小必须在 1B 到 50MB 之间。";
    }

    if (error.message.includes("IMAGE_EDIT_GATEWAY_UPLOAD_TOO_LARGE")) {
      return "上传图片过大，当前渠道网关拒绝接收该文件。请压缩图片后重试。";
    }

    if (error.message.includes("IMAGE_EDIT_GATEWAY_TIMEOUT")) {
      return "图片编辑请求超时，渠道网关未及时返回。请稍后重试，或检查图片编辑渠道地址是否正确。";
    }

    if (error.message.includes("fetch failed")) {
      return "图片编辑上游请求失败，请稍后重试，或检查渠道地址和网络连接。";
    }

    if (error.message.includes("model_price_error") && error.message.includes("recognizable input image")) {
      return "上游渠道未识别到输入图片，请重新上传图片后重试。";
    }

    return error.message;
  }

  return "未知错误";
}
