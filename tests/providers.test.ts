import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const openaiGenerateMock = vi.hoisted(() => vi.fn());

vi.mock("openai", () => ({
  default: class OpenAI {
    images = {
      generate: openaiGenerateMock
    };
  }
}));

import { BananaRestProvider } from "@/lib/providers/banana-rest";
import { getImageProvider, getImageProviderForEdit, getImageProviderForGeneration, selectImageGenerationChannel } from "@/lib/providers";
import { MockImageProvider } from "@/lib/providers/mock";
import { OpenAIImageProvider } from "@/lib/providers/openai";
import { providerImageToBytes } from "@/lib/storage";
import type { GenerationChannelRow } from "@/lib/db/types";
import type { EditImageInput, GenerateImageInput } from "@/lib/schema";

const baseInput: GenerateImageInput = {
  jobId: "job-1",
  userId: "user-1",
  prompt: "一张 AuraArt 产品海报",
  model: "gpt-image-2",
  n: 2,
  aspectRatio: "16:9",
  quality: "high",
  resolution: "1K",
  outputFormat: "png"
};

const originalProviderMode = process.env.AURAA_PROVIDER_MODE;

const configuredChannel: GenerationChannelRow = {
  id: "channel-1",
  display_name: "Configured channel",
  text_to_image_url: "https://gateway.example/v1/images/generations",
  image_edit_url: "https://gateway.example/v1/images/edits",
  text_to_video_url: null,
  image_to_video_url: null,
  api_key: "secret",
  is_enabled: true,
  created_at: "2026-05-18T00:00:00Z"
};

const baseEditInput: EditImageInput = {
  ...baseInput,
  n: 1,
  images: [{ bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", fileName: "source.png" }]
};

describe("image providers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();

    if (originalProviderMode === undefined) {
      delete process.env.AURAA_PROVIDER_MODE;
    } else {
      process.env.AURAA_PROVIDER_MODE = originalProviderMode;
    }
  });

  it("returns requested count and valid image bytes from mock provider", async () => {
    const provider = new MockImageProvider();
    const result = await provider.generate(baseInput);
    const bytes = await providerImageToBytes(result.images[0]);

    expect(result.images).toHaveLength(2);
    expect(result.images[0].mimeType).toBe("image/png");
    expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });

  it("maps OpenAI image generation response", async () => {
    openaiGenerateMock.mockResolvedValue({
      id: "openai-job",
      data: [{ b64_json: "abc" }]
    });

    const provider = new OpenAIImageProvider("test-key");
    const result = await provider.generate({ ...baseInput, model: "custom-openai-image", n: 1 });

    expect(openaiGenerateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "custom-openai-image",
        prompt: baseInput.prompt,
        n: 1,
        size: "1536x864",
        quality: "high",
        output_format: "png"
      })
    );
    expect(result.providerJobId).toBe("openai-job");
    expect(result.images[0].b64Json).toBe("abc");
  });

  it("maps the AURACloud GPT Image 2 platform name back to OpenAI when using the OpenAI SDK", async () => {
    openaiGenerateMock.mockResolvedValue({
      id: "openai-job",
      data: [{ b64_json: "abc" }]
    });

    const provider = new OpenAIImageProvider("test-key");
    await provider.generate({ ...baseInput, model: "gpt-image-2-pro", n: 1 });

    expect(openaiGenerateMock).toHaveBeenCalledWith(expect.objectContaining({ model: "gpt-image-2" }));
  });

  it("calls custom Banana REST gateway", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "banana-job",
            status: "succeeded",
            data: [{ url: "https://example.com/a.png" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const provider = new BananaRestProvider("https://banana.example/custom/generate", "secret");
    const result = await provider.generate({ ...baseInput, model: "nano-banana-pro", n: 1 });

    expect(fetch).toHaveBeenCalledWith(
      "https://banana.example/custom/generate",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer secret"
        }),
        body: expect.stringContaining('"model":"nano-banana-pro"')
      })
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: expect.stringContaining('"size":"1K"')
      })
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: expect.stringContaining('"aspect_ratio":"16:9"')
      })
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: expect.stringContaining('"output_format":"image/png"')
      })
    );
    expect(result.providerJobId).toBe("banana-job");
    expect(result.images[0].url).toBe("https://example.com/a.png");
  });

  it("uses an explicit channel endpoint even when mock mode is set", async () => {
    process.env.AURAA_PROVIDER_MODE = "mock";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "channel-job",
            data: [{ b64_json: "abc" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const provider = getImageProvider(configuredChannel);
    const result = await provider.generate({ ...baseInput, n: 1 });

    expect(fetch).toHaveBeenCalledWith(
      "https://gateway.example/v1/images/generations",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer secret"
        })
      })
    );
    expect(result.providerJobId).toBe("channel-job");
  });

  it("formats AURACloud PPIO GPT Image 2 REST requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "ppio-job",
            data: [{ url: "https://example.com/gpt.png" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const provider = getImageProviderForGeneration({
      modelId: "gpt-image-2",
      channel: configuredChannel
    });
    const result = await provider.generate({ ...baseInput, model: "gpt-image-2-pro", outputFormat: "webp", n: 1 });

    expect(fetch).toHaveBeenCalledWith(
      "https://gateway.example/v1/images/generations",
      expect.objectContaining({
        body: expect.stringContaining('"model":"gpt-image-2-pro"')
      })
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: expect.stringContaining('"size":"1536x1024"')
      })
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: expect.stringContaining('"output_format":"png"')
      })
    );
    expect(result.providerJobId).toBe("ppio-job");
  });

  it("formats AURACloud nano-banana-pro edit requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "edit-job",
            data: [{ url: "https://example.com/edited.png" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const provider = new BananaRestProvider("https://gateway.example/v1/images/generations", "secret", "https://gateway.example/v1/images/edits");
    const result = await provider.edit({ ...baseEditInput, model: "nano-banana-pro", outputFormat: "webp" });

    expect(fetch).toHaveBeenCalledWith(
      "https://gateway.example/v1/images/edits",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"model":"nano-banana-pro"')
      })
    );
    const request = vi.mocked(fetch).mock.calls[0][1] as RequestInit;

    expect(request.headers).toEqual({ Authorization: "Bearer secret", "Content-Type": "application/json" });
    expect(request.body).toEqual(expect.stringContaining('"image_base64s":["AQID"]'));
    expect(request.body).not.toEqual(expect.stringContaining('"image":"data:image/png;base64,AQID"'));
    expect(request.body).toEqual(expect.stringContaining('"size":"1K"'));
    expect(request.body).toEqual(expect.stringContaining('"aspect_ratio":"16:9"'));
    expect(request.body).not.toEqual(expect.stringContaining("output_format"));
    expect(request.body).not.toEqual(expect.stringContaining('"quality"'));
    expect(result.providerJobId).toBe("edit-job");
  });

  it("passes multiple source images to nano-banana-pro edits", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "multi-source-edit-job",
            data: [{ url: "https://example.com/edited.png" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const provider = new BananaRestProvider("https://gateway.example/v1/images/generations", "secret", "https://gateway.example/v1/images/edits");
    const result = await provider.edit({
      ...baseEditInput,
      model: "nano-banana-pro",
      images: [
        { bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", fileName: "source-1.png" },
        { bytes: new Uint8Array([4, 5]), mimeType: "image/jpeg", fileName: "source-2.jpg" }
      ]
    });
    const request = vi.mocked(fetch).mock.calls[0][1] as RequestInit;

    expect(request.body).toEqual(expect.stringContaining('"image_base64s":["AQID","BAU="]'));
    expect(result.providerJobId).toBe("multi-source-edit-job");
  });

  it("splits multiple nano-banana-pro edits into single-image upstream requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "edit-job-1",
              data: [{ url: "https://example.com/edited-a.png" }]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "edit-job-2",
              data: [{ url: "https://example.com/edited-b.png" }]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
    );

    const provider = new BananaRestProvider("https://gateway.example/v1/images/generations", "secret", "https://gateway.example/v1/images/edits");
    const result = await provider.edit({ ...baseEditInput, model: "nano-banana-pro", n: 2 });
    const firstRequest = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    const secondRequest = vi.mocked(fetch).mock.calls[1][1] as RequestInit;

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(firstRequest.body).toEqual(expect.stringContaining('"n":1'));
    expect(secondRequest.body).toEqual(expect.stringContaining('"n":1'));
    expect(result.providerJobId).toBe("edit-job-1,edit-job-2");
    expect(result.images.map((image) => image.url)).toEqual(["https://example.com/edited-a.png", "https://example.com/edited-b.png"]);
  });

  it("retries nano-banana-pro edits with data URLs when base64 input is not recognized", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: {
                message: "image edit billing requires at least one recognizable input image",
                code: "model_price_error"
              }
            }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "retry-edit-job",
              data: [{ url: "https://example.com/retry-edited.png" }]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
    );

    const provider = new BananaRestProvider("https://gateway.example/v1/images/generations", "secret", "https://gateway.example/v1/images/edits");
    const result = await provider.edit({ ...baseEditInput, model: "nano-banana-pro" });
    const firstRequest = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    const secondRequest = vi.mocked(fetch).mock.calls[1][1] as RequestInit;

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(firstRequest.body).toEqual(expect.stringContaining('"image_base64s":["AQID"]'));
    expect(secondRequest.body).toEqual(expect.stringContaining('"image":"data:image/png;base64,AQID"'));
    expect(secondRequest.body).not.toEqual(expect.stringContaining("output_format"));
    expect(result.providerJobId).toBe("retry-edit-job");
  });

  it("formats AURACloud PPIO GPT Image 2 edit requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "ppio-edit-job",
            data: [{ url: "https://example.com/edited-gpt.png" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const provider = getImageProviderForEdit({
      modelId: "gpt-image-2",
      channel: configuredChannel
    });
    const result = await provider.edit({ ...baseEditInput, model: "gpt-image-2-pro", outputFormat: "webp" });

    const request = vi.mocked(fetch).mock.calls[0][1] as RequestInit;

    expect(fetch).toHaveBeenCalledWith(
      "https://gateway.example/v1/images/edits",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"model":"gpt-image-2-pro"')
      })
    );
    expect(request.headers).toEqual({ Authorization: "Bearer secret", "Content-Type": "application/json" });
    expect(request.body).toEqual(expect.stringContaining('"image":"data:image/png;base64,AQID"'));
    expect(request.body).not.toEqual(expect.stringContaining("image_base64s"));
    expect(request.body).toEqual(expect.stringContaining('"size":"1536x1024"'));
    expect(request.body).toEqual(expect.stringContaining('"background":"opaque"'));
    expect(request.body).toEqual(expect.stringContaining('"output_format":"png"'));
    expect(result.providerJobId).toBe("ppio-edit-job");
  });

  it("passes multiple source images to AURACloud PPIO GPT Image 2 edits", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: "ppio-multi-source-edit-job",
            data: [{ url: "https://example.com/edited-gpt.png" }]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    const provider = getImageProviderForEdit({
      modelId: "gpt-image-2",
      channel: configuredChannel
    });
    const result = await provider.edit({
      ...baseEditInput,
      model: "gpt-image-2-pro",
      images: [
        { bytes: new Uint8Array([1, 2, 3]), mimeType: "image/png", fileName: "source-1.png" },
        { bytes: new Uint8Array([4, 5]), mimeType: "image/jpeg", fileName: "source-2.jpg" }
      ]
    });
    const request = vi.mocked(fetch).mock.calls[0][1] as RequestInit;

    expect(request.body).toEqual(expect.stringContaining('"image":["data:image/png;base64,AQID","data:image/jpeg;base64,BAU="]'));
    expect(result.providerJobId).toBe("ppio-multi-source-edit-job");
  });

  it("splits multiple nano-banana-pro generations into single-image upstream requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "banana-job-1",
              data: [{ url: "https://example.com/a.png" }]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: "banana-job-2",
              data: [{ url: "https://example.com/b.png" }]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
    );
    const provider = new BananaRestProvider("https://banana.example/custom/generate", "secret");
    const result = await provider.generate({ ...baseInput, model: "nano-banana-pro", n: 2 });
    const firstRequest = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    const secondRequest = vi.mocked(fetch).mock.calls[1][1] as RequestInit;

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(firstRequest.body).toEqual(expect.stringContaining('"n":1'));
    expect(secondRequest.body).toEqual(expect.stringContaining('"n":1'));
    expect(result.providerJobId).toBe("banana-job-1,banana-job-2");
    expect(result.images.map((image) => image.url)).toEqual(["https://example.com/a.png", "https://example.com/b.png"]);
  });

  it("uses OpenAI for gpt-image-2 when the selected channel has no endpoint", async () => {
    delete process.env.AURAA_PROVIDER_MODE;
    openaiGenerateMock.mockResolvedValue({
      id: "openai-job",
      data: [{ b64_json: "abc" }]
    });
    vi.stubGlobal("fetch", vi.fn());

    const provider = getImageProviderForGeneration({
      modelId: "gpt-image-2",
      channel: {
        ...configuredChannel,
        id: "openai-default",
        text_to_image_url: null
      }
    });
    const result = await provider.generate({ ...baseInput, n: 1 });

    expect(openaiGenerateMock).toHaveBeenCalledWith(expect.objectContaining({ model: "gpt-image-2" }));
    expect(fetch).not.toHaveBeenCalled();
    expect(result.providerJobId).toBe("openai-job");
  });

  it("prefers enabled channels with a text-to-image endpoint", () => {
    const fallbackChannel: GenerationChannelRow = {
      ...configuredChannel,
      id: "fallback-channel",
      text_to_image_url: null,
      created_at: "2026-05-17T00:00:00Z"
    };

    expect(selectImageGenerationChannel([fallbackChannel, configuredChannel])?.id).toBe("channel-1");
  });

  it("rejects invalid Banana REST response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ images: [] }), { status: 200 }))
    );

    const provider = new BananaRestProvider("https://banana.example/custom/generate", "secret");

    await expect(provider.generate({ ...baseInput, model: "nano-banana-pro", n: 1 })).rejects.toThrow();
  });

  it("rejects Banana REST images without url or base64 payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ data: [{ mime_type: "image/png" }] }), { status: 200 }))
    );

    const provider = new BananaRestProvider("https://banana.example/custom/generate", "secret");

    await expect(provider.generate({ ...baseInput, model: "nano-banana-pro", n: 1 })).rejects.toThrow();
  });
});
