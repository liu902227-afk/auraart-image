import { describe, expect, it } from "vitest";

import { estimatePriceCentsFromBase } from "@/lib/models";
import { formatCnyFromCents, parseYuanAmountToCents } from "@/lib/money";
import {
  adminApplicationPromptExampleSchema,
  adminApplicationSchema,
  adminChannelSchema,
  adminModelSchema,
  adminPromptTemplateSchema,
  parsePromptTemplateTags,
  rechargeBalanceSchema
} from "@/lib/schema";

type ImagePricingMatrix = {
  low: Record<"1K" | "2K" | "4K", number>;
  medium: Record<"1K" | "2K" | "4K", number>;
  high: Record<"1K" | "2K" | "4K", number>;
};

describe("admin console helpers", () => {
  it("parses and formats yuan amounts as integer cents", () => {
    expect(parseYuanAmountToCents("20")).toBe(2000);
    expect(parseYuanAmountToCents("-5.25")).toBe(-525);
    expect(parseYuanAmountToCents("1.234")).toBeNull();
    expect(formatCnyFromCents(1234)).toBe("¥12.34");
  });

  it("requires recharge amounts to start from 10 yuan", () => {
    expect(rechargeBalanceSchema.parse({ amount: "10.00" }).amount).toBe(1000);
    expect(() => rechargeBalanceSchema.parse({ amount: "9.99" })).toThrow("充值金额最低 10 元起");
  });

  it("estimates generation cost from database model price", () => {
    expect(
      estimatePriceCentsFromBase({
        basePriceCents: 900,
        n: 2,
        quality: "high",
        resolution: "2K"
      })
    ).toBe(4860);
  });

  it("validates channel configuration", () => {
    const parsed = adminChannelSchema.parse({
      id: "mock-channel",
      displayName: "Mock Channel",
      textToImageUrl: "https://mock.example/v1/images/generations",
      imageEditUrl: "https://mock.example/v1/images/edits",
      apiKey: "secret",
      isEnabled: true
    });

    expect(parsed.textToImageUrl).toBe("https://mock.example/v1/images/generations");
    expect(parsed.imageEditUrl).toBe("https://mock.example/v1/images/edits");
  });

  it("validates model pricing and multiple channels", () => {
    const parsed = adminModelSchema.parse({
      id: "new-model",
      displayName: "New Model",
      apiModelName: "gpt-image-2-pro",
      modelType: "image",
      pricing: {
        low: { "1K": "3.00", "2K": "6.00", "4K": "12.00" },
        medium: { "1K": "3.50", "2K": "7.00", "4K": "14.00" },
        high: { "1K": "4.00", "2K": "8.00", "4K": "16.00" }
      },
      editPricing: {
        low: { "1K": "2.00", "2K": "4.00", "4K": "8.00" },
        medium: { "1K": "2.50", "2K": "5.00", "4K": "10.00" },
        high: { "1K": "3.00", "2K": "6.00", "4K": "12.00" }
      },
      defaults: {
        aspectRatio: "1:1",
        quality: "medium",
        resolution: "1K",
        outputFormat: "png",
        n: 1
      },
      channelIds: ["mock-channel-a", "mock-channel-b"],
      isEnabled: true
    });

    const pricing = parsed.pricing as ImagePricingMatrix;
    const editPricing = parsed.editPricing as ImagePricingMatrix;

    expect(pricing.medium["1K"]).toBe(350);
    expect(editPricing.medium["1K"]).toBe(250);
    expect(parsed.apiModelName).toBe("gpt-image-2-pro");
    expect(parsed.modelType).toBe("image");
    expect(parsed.channelIds).toEqual(["mock-channel-a", "mock-channel-b"]);
  });

  it("defaults admin models to image type and rejects video models", () => {
    const imageModel = adminModelSchema.parse({
      displayName: "Legacy Model",
      apiModelName: "legacy-image",
      pricing: {
        low: { "1K": "3.00", "2K": "6.00", "4K": "12.00" },
        medium: { "1K": "3.50", "2K": "7.00", "4K": "14.00" },
        high: { "1K": "4.00", "2K": "8.00", "4K": "16.00" }
      }
    });

    expect(imageModel.modelType).toBe("image");
    expect(() =>
      adminModelSchema.parse({
        displayName: "Video Model",
        apiModelName: "kling-video",
        modelType: "video",
        pricing: {
          "480p": "5.00",
          "720p": "8.00",
          "1080p": "12.00"
        }
      })
    ).toThrow();
  });

  it("defaults edit pricing to text-to-image pricing for older requests", () => {
    const parsed = adminModelSchema.parse({
      displayName: "Legacy Model",
      apiModelName: "legacy-image",
      pricing: {
        low: { "1K": "3.00", "2K": "6.00", "4K": "12.00" },
        medium: { "1K": "3.50", "2K": "7.00", "4K": "14.00" },
        high: { "1K": "4.00", "2K": "8.00", "4K": "16.00" }
      }
    });

    const pricing = parsed.pricing as ImagePricingMatrix;
    const editPricing = parsed.editPricing as ImagePricingMatrix;

    expect(editPricing.high["4K"]).toBe(pricing.high["4K"]);
  });

  it("validates admin applications", () => {
    const parsed = adminApplicationSchema.parse({
      name: "Demo App",
      slug: "Demo-App",
      description: "Demo application entry",
      iconKey: "Sparkles",
      mode: "edit",
      sortOrder: "30",
      isPublished: "true"
    });

    expect(parsed.slug).toBe("demo-app");
    expect(parsed.mode).toBe("edit");
    expect(parsed.sortOrder).toBe(30);
    expect(parsed.isPublished).toBe(true);
  });

  it("validates prompt templates and parses tags", () => {
    expect(parsePromptTemplateTags("电影感，产品摄影\n高级感")).toEqual(["电影感", "产品摄影", "高级感"]);
    expect(parsePromptTemplateTags("[\"电影感\",\"电影感\",\"海报\"]")).toEqual(["电影感", "海报"]);

    const parsed = adminPromptTemplateSchema.parse({
      title: "高端产品海报",
      category: "商业海报",
      styleLabel: "暗调摄影",
      tags: "产品摄影，高级感",
      prompt: "高端护肤品广告海报，黑色玻璃台面，柔和边光，产品瓶身无文字",
      sortOrder: "12",
      isPublished: "false"
    });

    expect(parsed.tags).toEqual(["产品摄影", "高级感"]);
    expect(parsed.sortOrder).toBe(12);
    expect(parsed.isPublished).toBe(false);
  });

  it("validates application prompt examples separately from prompt templates", () => {
    const parsed = adminApplicationPromptExampleSchema.parse({
      title: "应用内示例",
      category: "电商设计",
      styleLabel: "清爽产品图",
      tags: "产品，白底",
      prompt: "白底商品主图，柔和自然光，产品居中，干净商业摄影",
      sortOrder: "3",
      isPublished: "true"
    });

    expect(parsed.category).toBe("电商设计");
    expect(parsed.tags).toEqual(["产品", "白底"]);
    expect(parsed.isPublished).toBe(true);
  });
});
