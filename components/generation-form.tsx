"use client";

import Link from "next/link";
import { ChevronDown, Copy, Download, ImagePlus, Loader2, LogIn, Settings2, Sparkles, Wand2, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GenerationCard } from "@/components/generation-card";
import { EDIT_IMAGE_UPLOAD_TARGET_BYTES, compressEditImage, formatFileSize } from "@/components/image-edit-compression";
import type { GenerationModelRow } from "@/lib/db/types";
import { buildGenerationEditHref } from "@/lib/generation-edit-link";
import { MAX_SAVED_WORKS, getSavedWorkLimitMessage } from "@/lib/generation-limits";
import { estimatePriceCentsFromMatrix, normalizePricingMatrix } from "@/lib/models";
import { formatCnyFromCents } from "@/lib/money";
import {
  type AspectRatio,
  type ImageModel,
  type MediaType,
  type OutputFormat,
  type Quality,
  type Resolution
} from "@/lib/schema";

type CreationMode = "generate" | "edit";

type SourceImageMeta = {
  originalSize: number;
  finalSize: number;
  compressed: boolean;
  width: number;
  height: number;
};

type SourceImageItem = SourceImageMeta & {
  id: string;
  file: File;
  previewUrl: string;
};

type JobView = {
  id: string;
  prompt: string;
  model_id: string;
  media_type?: MediaType;
  status: string;
  error_message?: string | null;
  created_at: string;
  generation_assets?: Array<{
    id: string;
    signed_url?: string | null;
    thumbnail_url?: string | null;
    prompt?: string;
    mime_type?: string | null;
    media_type?: MediaType;
  }>;
};

const promptIdeasByMode: Record<CreationMode, string[]> = {
  generate: [
    "高端护肤品海报，白色背景，柔和轮廓光，产品瓶身无文字，适合电商主图",
    "小红书封面，生活方式摄影，主体清晰，顶部留标题区域，明亮自然光",
    "现代品牌标志，简洁几何图形，高级留白，适合新消费品牌",
    "竖版活动海报主视觉，主体明确，顶部和底部留文字排版空间"
  ],
  edit: [
    "把上传图片精修成高级商业大片，保留主体结构，去除杂物，增强质感",
    "保留商品主体，把背景换成干净白底，柔和补光，适合电商主图",
    "保持人物姿态和面部特征，自然替换服装，统一光线和材质",
    "保持主体构图，把整体风格转换成电影感高级视觉"
  ]
};

const scenarioPresets: Array<{
  id: string;
  label: string;
  description: string;
  mode: CreationMode;
  aspectRatio: AspectRatio;
  prompt: string;
}> = [
  {
    id: "ecommerce-design",
    label: "电商设计",
    description: "主图、详情页素材、促销视觉",
    mode: "generate",
    aspectRatio: "1:1",
    prompt: "生成一张高转化电商主图，产品居中突出，干净背景，柔和商业布光，画面适合放入中文卖点文案。"
  },
  {
    id: "graphic-design",
    label: "平面设计",
    description: "海报、封面、品牌物料",
    mode: "generate",
    aspectRatio: "4:3",
    prompt: "生成一张现代平面设计视觉，主体明确，留出标题和副标题区域，色彩干净，适合活动海报或社媒封面。"
  },
  {
    id: "product-replace",
    label: "商品替换",
    description: "保留场景，替换商品主体",
    mode: "edit",
    aspectRatio: "1:1",
    prompt: "上传原场景图和商品参考图，保留原画面光线、透视和背景，把商品主体自然替换成参考商品，边缘真实。"
  },
  {
    id: "product",
    label: "电商主图",
    description: "白底图、场景图、质感增强",
    mode: "edit",
    aspectRatio: "1:1",
    prompt: "上传商品图，把产品改成高级电商主图，白色干净背景，柔和补光，保留产品结构和真实材质，不添加品牌文字。"
  },
  {
    id: "outfit",
    label: "模特换装",
    description: "保留人物姿态，替换服装风格",
    mode: "edit",
    aspectRatio: "3:4",
    prompt: "上传人物和服装参考图，保留人物姿态和面部特征，把服装自然替换到模特身上，光线统一，真实摄影质感。"
  },
  {
    id: "id-photo",
    label: "证件照",
    description: "换底色、裁切比例、自然修饰",
    mode: "edit",
    aspectRatio: "3:4",
    prompt: "上传人像，把照片处理成标准证件照，蓝色背景，面部自然修饰，五官真实，服装整洁，光线均匀。"
  },
  {
    id: "avatar",
    label: "头像",
    description: "职业形象、社媒头像、动漫风",
    mode: "generate",
    aspectRatio: "1:1",
    prompt: "生成一张高级职业头像，正面半身，干净背景，自然微笑，柔和摄影棚光线，适合作为社交媒体头像。"
  },
  {
    id: "poster",
    label: "宣传海报",
    description: "活动视觉、直播封面、品牌物料",
    mode: "generate",
    aspectRatio: "9:16",
    prompt: "生成一张竖版宣传海报主视觉，主体明确，背景有层次，顶部和底部保留文字排版空间，高级商业摄影质感。"
  },
  {
    id: "xiaohongshu",
    label: "小红书封面",
    description: "标题留白、生活方式图、强点击",
    mode: "generate",
    aspectRatio: "3:4",
    prompt: "生成一张小红书封面图，明亮生活方式摄影风格，主体清晰，画面上方留出标题区域，色彩干净，有真实质感。"
  },
  {
    id: "retouch",
    label: "产品精修",
    description: "去杂物、补光、材质提升",
    mode: "edit",
    aspectRatio: "1:1",
    prompt: "上传产品图，去除杂物，增强材质和轮廓光，把画面精修成高级商业产品图，保留产品真实形状。"
  },
  {
    id: "logo",
    label: "标志设计",
    description: "品牌符号、字标、图形标",
    mode: "generate",
    aspectRatio: "1:1",
    prompt: "生成一个简洁高级的品牌标志设计，矢量感图形，清晰轮廓，适合新消费品牌，纯色背景，不生成复杂文字。"
  },
  {
    id: "style",
    label: "风格转换",
    description: "保持构图，替换视觉风格",
    mode: "edit",
    aspectRatio: "1:1",
    prompt: "上传图片，保持主体构图，把整体风格转换成电影感高级视觉，增强光影层次和空间氛围。"
  },
  {
    id: "background",
    label: "背景转换",
    description: "换白底、换场景、保留主体",
    mode: "edit",
    aspectRatio: "1:1",
    prompt: "上传图片，保留主体外观和真实比例，把背景替换成干净高级的商业摄影场景，光线与主体自然融合。"
  },
  {
    id: "other",
    label: "其他",
    description: "自由描述任意图片需求",
    mode: "generate",
    aspectRatio: "1:1",
    prompt: "生成一张高质量图片，主体明确，构图干净，光影自然，请根据我的具体描述完成画面。"
  }
];

const aspectRatios: AspectRatio[] = ["1:1", "16:9", "9:16", "4:3", "3:4"];
const qualities: Quality[] = ["low", "medium", "high"];
const imageResolutions: Resolution[] = ["1K", "2K", "4K"];
const outputFormats: OutputFormat[] = ["png", "jpeg", "webp"];
const MAX_EDIT_SOURCE_IMAGES = 3;

const aspectRatioMeta: Record<AspectRatio, string> = {
  "1:1": "头像框",
  "16:9": "电脑壁纸",
  "9:16": "宣传竖版",
  "4:3": "横版名片",
  "3:4": "小红书图"
};

const qualityLabels: Record<Quality, string> = {
  low: "快速",
  medium: "标准",
  high: "精细"
};

const stylePreviewByPresetId: Record<string, string> = {
  "ecommerce-design": "/brand/sample-product.png",
  "graphic-design": "/brand/sample-story.png",
  avatar: "/brand/sample-edit.png",
  poster: "/brand/sample-city.png",
  xiaohongshu: "/brand/sample-story.png",
  logo: "/brand/hero-canvas.png",
  other: "/brand/sample-city.png"
};

const creationModes: Array<{
  id: CreationMode;
  label: string;
  eyebrow: string;
  title: string;
  icon: typeof Sparkles;
}> = [
  { id: "generate", label: "文生图", eyebrow: "文字生成图片", title: "描述想法并生成图片", icon: Sparkles },
  { id: "edit", label: "图片编辑", eyebrow: "图片编辑", title: "上传图片并描述修改", icon: Wand2 }
];

function defaultOption<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === "string" && options.includes(value as T) ? (value as T) : fallback;
}

function extensionFromMimeType(mimeType: string) {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) {
    return "jpg";
  }

  if (mimeType.includes("webp")) {
    return "webp";
  }

  return "png";
}

function createSourceImageItem(result: Awaited<ReturnType<typeof compressEditImage>>, index: number): SourceImageItem {
  return {
    id: `${Date.now()}-${index}-${result.file.name}`,
    file: result.file,
    previewUrl: URL.createObjectURL(result.file),
    originalSize: result.originalSize,
    finalSize: result.file.size,
    compressed: result.compressed,
    width: result.width,
    height: result.height
  };
}

function formatSourceImageDetails(image: SourceImageItem) {
  return image.compressed
    ? `${formatFileSize(image.originalSize)} -> ${formatFileSize(image.finalSize)}, ${image.width}x${image.height}`
    : `${formatFileSize(image.finalSize)}, ${image.width}x${image.height}`;
}

export function GenerationForm({
  disabled,
  requiresLogin = false,
  models,
  savedWorkCount,
  initialPrompt,
  initialIntent,
  lockedMode,
  recentJobs = []
}: {
  disabled: boolean;
  requiresLogin?: boolean;
  models: GenerationModelRow[];
  savedWorkCount: number;
  initialPrompt?: string;
  initialIntent?: string;
  lockedMode?: CreationMode;
  recentJobs?: JobView[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const imageModels = useMemo(() => models.filter((item) => item.model_type === "image"), [models]);
  const initialModel = imageModels[0]?.id ?? "";
  const initialDefaults = imageModels[0]?.defaults ?? {};
  const initialPreset = useMemo(() => {
    const matchedPreset = scenarioPresets.find((item) => item.id === initialIntent);
    return matchedPreset && (!lockedMode || matchedPreset.mode === lockedMode) ? matchedPreset : undefined;
  }, [initialIntent, lockedMode]);
  const inferredInitialMode: CreationMode =
    lockedMode ?? (searchParams.get("mode") === "edit" || searchParams.get("jobId") || searchParams.get("assetId") || initialPreset?.mode === "edit" ? "edit" : "generate");
  const [mode, setMode] = useState<CreationMode>(inferredInitialMode);
  const [prompt, setPrompt] = useState(initialPrompt || initialPreset?.prompt || promptIdeasByMode[inferredInitialMode][0]);
  const [model, setModel] = useState<ImageModel>(initialModel);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => initialPreset?.aspectRatio ?? defaultOption(initialDefaults.aspectRatio, aspectRatios, "1:1"));
  const [quality, setQuality] = useState<Quality>(() => defaultOption(initialDefaults.quality, qualities, "medium"));
  const [imageResolution, setImageResolution] = useState<Resolution>(() => defaultOption(initialDefaults.resolution, imageResolutions, "1K"));
  const [outputFormat, setOutputFormat] = useState<OutputFormat>(() => defaultOption(initialDefaults.outputFormat, outputFormats, "png"));
  const [n, setN] = useState(Number(initialDefaults.n ?? 1));
  const [selectedPresetId, setSelectedPresetId] = useState(initialPreset?.id ?? "");
  const [sourceImages, setSourceImages] = useState<SourceImageItem[]>([]);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isLoadingEditSource, setIsLoadingEditSource] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const compressionRunRef = useRef(0);
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const editRequestKeyRef = useRef("");
  const sourceImagesRef = useRef<SourceImageItem[]>([]);
  const activeMode = creationModes.find((item) => item.id === mode) ?? creationModes[0];
  const selectedModel = useMemo(() => imageModels.find((item) => item.id === model) ?? imageModels[0], [imageModels, model]);
  const selectedModelId = selectedModel?.id ?? "";
  const effectiveN = mode === "generate" ? n : 1;
  const visibleScenarioPresets = useMemo(() => scenarioPresets.filter((item) => !lockedMode || item.mode === lockedMode), [lockedMode]);
  const visiblePromptIdeas = promptIdeasByMode[mode];
  const workLimitMessage = useMemo(() => getSavedWorkLimitMessage(savedWorkCount, effectiveN), [savedWorkCount, effectiveN]);
  const submitDisabled = disabled || !selectedModel || isBusy || isLoadingEditSource || isCompressing || Boolean(workLimitMessage);
  const resultAssets = (job?.generation_assets ?? []).filter((asset) => Boolean(asset.signed_url) && (asset.media_type === "image" || asset.mime_type?.startsWith("image/")));
  const primaryResultAsset = resultAssets[0];
  const resultEditHref = job && primaryResultAsset ? buildGenerationEditHref({ jobId: job.id, assetId: primaryResultAsset.id }) : "/edit";
  const isGenerateTool = lockedMode === "generate";
  const isEditTool = lockedMode === "edit";
  const isToolLayout = isGenerateTool || isEditTool;
  const resultFeedJobs = useMemo(() => {
    const currentJob = job ? [job] : [];
    const currentIds = new Set(currentJob.map((item) => item.id));
    return [...currentJob, ...recentJobs.filter((item) => !currentIds.has(item.id))].slice(0, 8);
  }, [job, recentJobs]);

  const replaceSourceImages = useCallback((nextImages: SourceImageItem[]) => {
    for (const image of sourceImagesRef.current) {
      URL.revokeObjectURL(image.previewUrl);
    }

    sourceImagesRef.current = nextImages;
    setSourceImages(nextImages);
  }, []);

  useEffect(() => {
    return () => {
      for (const image of sourceImagesRef.current) {
        URL.revokeObjectURL(image.previewUrl);
      }
    };
  }, []);

  const estimatedCostCents = useMemo(() => {
    if (!selectedModel) {
      return 0;
    }

    return estimatePriceCentsFromMatrix({
      pricing: normalizePricingMatrix(mode === "edit" ? selectedModel.edit_pricing : selectedModel.pricing),
      n: effectiveN,
      quality,
      resolution: imageResolution
    });
  }, [selectedModel, mode, effectiveN, quality, imageResolution]);

  function changeMode(nextMode: CreationMode) {
    if (lockedMode || nextMode === mode) {
      return;
    }

    replaceSourceImages([]);

    if (sourceInputRef.current) {
      sourceInputRef.current.value = "";
    }

    setMode(nextMode);
    setSelectedPresetId("");
  }

  function applyScenarioPreset(preset: (typeof scenarioPresets)[number]) {
    if (lockedMode && preset.mode !== lockedMode) {
      return;
    }

    setMode(lockedMode ?? preset.mode);
    setPrompt(preset.prompt);
    setAspectRatio(preset.aspectRatio);
    setSelectedPresetId(preset.id);
    setError("");

    if ((lockedMode ?? preset.mode) === "generate") {
      replaceSourceImages([]);

      if (sourceInputRef.current) {
        sourceInputRef.current.value = "";
      }
    }
  }

  async function copyCurrentPrompt() {
    setCopyMessage("");

    try {
      await navigator.clipboard.writeText(job?.prompt || prompt);
      setCopyMessage("提示词已复制。");
    } catch {
      setCopyMessage("当前浏览器不允许复制，请手动选中文字复制。");
    }
  }

  const removeSourceImage = useCallback((id: string) => {
    const removedImage = sourceImagesRef.current.find((image) => image.id === id);
    const nextImages = sourceImagesRef.current.filter((image) => image.id !== id);

    if (removedImage) {
      URL.revokeObjectURL(removedImage.previewUrl);
    }

    sourceImagesRef.current = nextImages;
    setSourceImages(nextImages);

    if (nextImages.length === 0 && sourceInputRef.current) {
      sourceInputRef.current.value = "";
    }
  }, []);

  async function updateSourceImages(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    const runId = compressionRunRef.current + 1;
    compressionRunRef.current = runId;
    setError("");
    replaceSourceImages([]);

    if (files.length === 0) {
      return;
    }

    if (files.length > MAX_EDIT_SOURCE_IMAGES) {
      input.value = "";
      setError(`最多上传 ${MAX_EDIT_SOURCE_IMAGES} 张图片。`);
      return;
    }

    setIsCompressing(true);

    try {
      const results = await Promise.all(files.map((file) => compressEditImage(file)));

      if (compressionRunRef.current !== runId) {
        return;
      }

      replaceSourceImages(results.map(createSourceImageItem));
    } catch (compressionError) {
      if (compressionRunRef.current !== runId) {
        return;
      }

      input.value = "";
      setError(compressionError instanceof Error ? compressionError.message : "图片压缩失败。");
    } finally {
      if (compressionRunRef.current === runId) {
        setIsCompressing(false);
      }
    }
  }

  const loadGeneratedAssetForEdit = useCallback(async (jobId: string, assetId: string) => {
    setError("");
    setMode("edit");
    setIsLoadingEditSource(true);

    try {
      const jobResponse = await fetch(`/api/generations/${encodeURIComponent(jobId)}`);
      const jobData = (await jobResponse.json().catch(() => ({}))) as { job?: JobView; error?: string };

      if (!jobResponse.ok || !jobData.job) {
        throw new Error(jobData.error ?? "无法加载作品。");
      }

      if (jobData.job.status !== "succeeded") {
        throw new Error("只有已完成作品可以继续编辑。");
      }

      const asset = jobData.job.generation_assets?.find((item) => item.id === assetId);

      if (!asset?.signed_url) {
        throw new Error("源图不可用。");
      }

      if (asset.media_type !== "image" && !asset.mime_type?.startsWith("image/")) {
        throw new Error("只有图片作品可以用于图片编辑。");
      }

      const assetResponse = await fetch(asset.signed_url);

      if (!assetResponse.ok) {
        throw new Error("无法获取源图。");
      }

      const blob = await assetResponse.blob();
      const mimeType = blob.type || asset.mime_type || "image/png";
      const file = new File([blob], `auraart-${assetId}.${extensionFromMimeType(mimeType)}`, {
        type: mimeType,
        lastModified: Date.now()
      });
      const runId = compressionRunRef.current + 1;
      compressionRunRef.current = runId;
      setIsCompressing(true);

      try {
        const result = await compressEditImage(file);

        if (compressionRunRef.current !== runId) {
          return;
        }

        replaceSourceImages([createSourceImageItem(result, 0)]);
        setPrompt(jobData.job.prompt);

        if (sourceInputRef.current) {
          sourceInputRef.current.value = "";
        }
      } catch (compressionError) {
        if (compressionRunRef.current !== runId) {
          return;
        }

        setError(compressionError instanceof Error ? compressionError.message : "图片处理失败。");
      } finally {
        if (compressionRunRef.current === runId) {
          setIsCompressing(false);
        }
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "无法加载源图。");
    } finally {
      setIsLoadingEditSource(false);
    }
  }, [replaceSourceImages]);

  useEffect(() => {
    const shouldLoadEditSource = lockedMode === "edit" || (!lockedMode && searchParams.get("mode") === "edit");

    if (!shouldLoadEditSource) {
      return;
    }

    const jobId = searchParams.get("jobId");
    const assetId = searchParams.get("assetId");

    if (!jobId || !assetId) {
      return;
    }

    const requestKey = `${jobId}:${assetId}`;

    if (editRequestKeyRef.current === requestKey) {
      return;
    }

    editRequestKeyRef.current = requestKey;
    void loadGeneratedAssetForEdit(jobId, assetId);
  }, [loadGeneratedAssetForEdit, lockedMode, searchParams]);

  async function pollJob(id: string) {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const response = await fetch(`/api/generations/${id}`);

      if (!response.ok) {
        continue;
      }

      const data = (await response.json()) as { job: JobView };
      setJob(data.job);
      setPrompt(data.job.prompt);

      if (["succeeded", "failed"].includes(data.job.status)) {
        break;
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!selectedModel) {
      setError("暂无可用图片模型。");
      return;
    }

    if (workLimitMessage) {
      setError(workLimitMessage);
      return;
    }

    if (requiresLogin) {
      setError("登录后即可生成、扣费和保存作品。你填写的任务和提示词会保留在当前页面。");
      return;
    }

    setIsBusy(true);

    try {
      const response = mode === "edit" ? await submitImageEdit() : await submitGeneration();
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "生成失败。");
      }

      setJob(data.job);
      if (typeof data.job?.prompt === "string") {
        setPrompt(data.job.prompt);
      }

      if (data.job && !["succeeded", "failed"].includes(data.job.status)) {
        void pollJob(data.job.id);
      }

      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "生成失败。");
    } finally {
      setIsBusy(false);
    }
  }

  async function submitGeneration() {
    return fetch("/api/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        model: selectedModelId,
        aspectRatio,
        quality,
        resolution: imageResolution,
        outputFormat,
        n: effectiveN
      })
    });
  }

  async function submitImageEdit() {
    if (isCompressing) {
      throw new Error("图片仍在压缩，请稍候。");
    }

    if (sourceImages.length === 0) {
      throw new Error("请先上传至少一张图片。");
    }

    const formData = new FormData();
    formData.set("prompt", prompt);
    formData.set("model", selectedModelId);
    formData.set("aspectRatio", aspectRatio);
    formData.set("quality", quality);
    formData.set("resolution", imageResolution);
    formData.set("outputFormat", outputFormat);
    formData.set("n", String(effectiveN));
    for (const sourceImage of sourceImages) {
      formData.append("images", sourceImage.file);
    }

    return fetch("/api/generations/edits", {
      method: "POST",
      body: formData
    });
  }

  return (
    <section className={isToolLayout ? "creator-grid ux-creator-grid generator-page-grid" : "creator-grid ux-creator-grid"} aria-label="创作表单">
      <form className={isToolLayout ? "creator-panel ux-creator-panel generator-control-panel" : "creator-panel ux-creator-panel"} onSubmit={submit}>
        {isToolLayout ? (
          <div className="generator-panel-title">
            <span className="generator-title-icon">
              {isEditTool ? <Wand2 size={22} aria-hidden="true" /> : <Sparkles size={22} aria-hidden="true" />}
            </span>
            <div>
              <p className="eyebrow">{isEditTool ? "图片编辑" : "图像生成"}</p>
              <h1>{isEditTool ? "图片编辑" : "图像生成"}</h1>
              <p>{isEditTool ? "使用AI驱动的图片编辑功能来编辑你的图像。" : "使用强大的AI文字，一键生成高质量图片。"}</p>
            </div>
          </div>
        ) : null}
        <div className="creator-step">
          {isToolLayout ? (
            <>
              <div className="generator-model-strip" aria-label="模型选择">
                {imageModels.length > 0 ? (
                  imageModels.map((item) => (
                    <button
                      className={selectedModelId === item.id ? "generator-model-card active" : "generator-model-card"}
                      key={item.id}
                      type="button"
                      onClick={() => setModel(item.id as ImageModel)}
                    >
                      <strong>{item.display_name}</strong>
                      <span>{item.channels.length > 0 ? `${item.channels.length} 个可用渠道` : "AI 图像模型"}</span>
                    </button>
                  ))
                ) : (
                  <button className="generator-model-card" type="button" disabled>
                    <strong>暂无模型</strong>
                    <span>请先在后台启用图像模型</span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="step-heading">
                <span>1</span>
                <div>
                  <p className="eyebrow">选择任务</p>
                  <h2>先告诉我你要做哪类图</h2>
                </div>
              </div>
              <div className="scenario-preset-grid" aria-label="常用创作场景">
                {visibleScenarioPresets.map((preset) => (
                  <button
                    className={selectedPresetId === preset.id ? "scenario-preset active" : "scenario-preset"}
                    key={preset.id}
                    type="button"
                    onClick={() => applyScenarioPreset(preset)}
                  >
                    <strong>{preset.label}</strong>
                    <span>{preset.description}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {!lockedMode ? (
            <div className="mode-switch" aria-label="创作类型">
              {creationModes.map((item) => {
                const Icon = item.icon;

                return (
                  <button className={mode === item.id ? "mode-option active" : "mode-option"} type="button" onClick={() => changeMode(item.id)} key={item.id}>
                    <Icon size={17} aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="creator-step">
          {!isToolLayout ? (
            <div className="step-heading">
              <span>2</span>
              <div>
                <p className="eyebrow">{activeMode.eyebrow}</p>
                <h2>{activeMode.title}</h2>
              </div>
            </div>
          ) : null}

          {mode === "edit" ? (
            <div className={isEditTool ? "field-group editor-upload-field" : "field-group"}>
              <label htmlFor="source-image">{isEditTool ? `目标图片，最多上传${MAX_EDIT_SOURCE_IMAGES}张` : "上传图片"}</label>
              <label className={sourceImages.length > 0 ? "upload-dropzone compact" : "upload-dropzone"} htmlFor="source-image">
                <span>
                  <ImagePlus size={24} aria-hidden="true" />
                  {sourceImages.length > 0 ? `已选择 ${sourceImages.length} 张图片` : isEditTool ? "上传目标图片" : `选择 1-${MAX_EDIT_SOURCE_IMAGES} 张 PNG、JPEG 或 WebP 图片`}
                </span>
              </label>
              {sourceImages.length > 0 ? (
                <div className="upload-preview-grid" aria-label="源图列表">
                  {sourceImages.map((image, index) => (
                    <figure className="upload-preview-item" key={image.id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image.previewUrl} alt={`源图 ${index + 1}`} />
                      <figcaption>
                        <strong>图片 {index + 1}</strong>
                        <span>{formatSourceImageDetails(image)}</span>
                      </figcaption>
                      <button className="icon-button compact-button upload-preview-remove" type="button" onClick={() => removeSourceImage(image.id)} aria-label={`移除第 ${index + 1} 张图片`}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    </figure>
                  ))}
                </div>
              ) : null}
              <input
                ref={sourceInputRef}
                id="source-image"
                className="source-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={updateSourceImages}
                required={sourceImages.length === 0}
              />
              <p className="upload-hint">
                {isLoadingEditSource
                  ? "正在加载源图..."
                  : isCompressing
                    ? "正在压缩图片..."
                    : `图片会压缩到 ${formatFileSize(EDIT_IMAGE_UPLOAD_TARGET_BYTES)} 以内。`}
              </p>
            </div>
          ) : null}

          <div className="prompt-composer">
            <label className="field-group" htmlFor="prompt">
              {isGenerateTool ? "文字描述" : isEditTool ? "编辑指令" : "提示词"}
              <textarea
                id="prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                minLength={3}
                maxLength={isToolLayout ? 1000 : 32000}
                rows={isToolLayout ? 5 : 6}
                required
                placeholder={
                  isGenerateTool
                    ? "请输入生成图片的文字描述，多个要求请用中文逗号隔开，最多1000字"
                    : isEditTool
                      ? "请输入修改上方图片的文字编辑描述，多个要求请用中文逗号隔开，最多1000字"
                      : "用一句中文说明你要生成或修改什么。"
                }
              />
            </label>

            {!isToolLayout ? (
              <div className="prompt-ideas" aria-label="提示词示例">
                {visiblePromptIdeas.map((idea) => (
                  <button key={idea} type="button" onClick={() => setPrompt(idea)}>
                    {idea.slice(0, 24)}...
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <div className="creator-step">
          {isToolLayout ? (
            <div className="generator-visible-options">
              {isGenerateTool ? (
                <div className="generator-option-block">
                  <div className="generator-option-heading">
                    <span>生成比例</span>
                  </div>
                  <div className="ratio-card-grid" aria-label="生成比例">
                    {aspectRatios.map((item) => (
                      <button className={aspectRatio === item ? "ratio-card active" : "ratio-card"} key={item} type="button" onClick={() => setAspectRatio(item)}>
                        <strong>{item}</strong>
                        <span>{aspectRatioMeta[item]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="generator-split-options">
                <div className="generator-option-block">
                  <div className="generator-option-heading">
                    <span>清晰度</span>
                  </div>
                  <div className="segmented-control" aria-label="清晰度">
                    {imageResolutions.map((item) => (
                      <button className={imageResolution === item ? "active" : ""} key={item} type="button" onClick={() => setImageResolution(item)}>
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="generator-option-block">
                  <div className="generator-option-heading">
                    <span>质量</span>
                  </div>
                  <div className="segmented-control" aria-label="质量">
                    {qualities.map((item) => (
                      <button className={quality === item ? "active" : ""} key={item} type="button" onClick={() => setQuality(item)}>
                        {qualityLabels[item]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="generator-option-block">
                  <div className="generator-option-heading">
                    <span>图片格式</span>
                  </div>
                  <div className="segmented-control" aria-label="图片格式">
                    {outputFormats.map((item) => (
                      <button className={outputFormat === item ? "active" : ""} key={item} type="button" onClick={() => setOutputFormat(item)}>
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                {isGenerateTool ? (
                  <div className="generator-option-block">
                    <div className="generator-option-heading">
                      <span>张数</span>
                    </div>
                    <div className="segmented-control" aria-label="张数">
                      {[1, 2, 3, 4].map((item) => (
                        <button className={effectiveN === item ? "active" : ""} key={item} type="button" onClick={() => setN(item)}>
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              {isGenerateTool ? (
                <div className="generator-option-block">
                  <div className="generator-option-heading">
                    <span>图片风格</span>
                  </div>
                  <div className="generator-style-grid" aria-label="图片风格">
                    {visibleScenarioPresets.map((preset) => (
                      <button
                        className={selectedPresetId === preset.id ? "generator-style-card active" : "generator-style-card"}
                        key={preset.id}
                        type="button"
                        onClick={() => applyScenarioPreset(preset)}
                      >
                        <span className="style-preview">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={stylePreviewByPresetId[preset.id] ?? "/brand/hero-canvas.png"} alt="" />
                        </span>
                        <strong>{preset.label}</strong>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <button className="advanced-toggle" type="button" onClick={() => setShowAdvanced((value) => !value)} aria-expanded={showAdvanced}>
                <Settings2 size={18} aria-hidden="true" />
                高级设置
                <ChevronDown size={18} aria-hidden="true" />
              </button>

              {showAdvanced ? (
            <div className="control-grid advanced-control-grid">
              <label>
                模型
                <select value={selectedModelId} onChange={(event) => setModel(event.target.value as ImageModel)} disabled={imageModels.length === 0}>
                  {imageModels.length > 0 ? (
                    imageModels.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.display_name}
                      </option>
                    ))
                  ) : (
                    <option value="">暂无图片模型</option>
                  )}
                </select>
              </label>

              <label>
                比例
                <select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value as AspectRatio)}>
                  <option value="1:1">1:1</option>
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="4:3">4:3</option>
                  <option value="3:4">3:4</option>
                </select>
              </label>

              <label>
                质量
                <select value={quality} onChange={(event) => setQuality(event.target.value as Quality)}>
                  <option value="low">低</option>
                  <option value="medium">中</option>
                  <option value="high">高</option>
                </select>
              </label>

              <label>
                分辨率
                <select value={imageResolution} onChange={(event) => setImageResolution(event.target.value as Resolution)}>
                  {imageResolutions.map((item) => (
                    <option value={item} key={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                格式
                <select value={outputFormat} onChange={(event) => setOutputFormat(event.target.value as OutputFormat)}>
                  <option value="png">png</option>
                  <option value="jpeg">jpeg</option>
                  <option value="webp">webp</option>
                </select>
              </label>

              <label>
                张数
                <select value={effectiveN} onChange={(event) => setN(Number(event.target.value))} disabled={mode === "edit"}>
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                </select>
              </label>
            </div>
              ) : null}
            </>
          )}

          <div className="creator-summary-grid">
            <div className="cost-summary">
              <span>{mode === "edit" ? "编辑费用" : "预计费用"}</span>
              <strong>{formatCnyFromCents(estimatedCostCents)}</strong>
            </div>

            <div className="cost-summary library-capacity">
              <span>作品容量</span>
              <strong>
                {savedWorkCount}/{MAX_SAVED_WORKS}
              </strong>
            </div>
          </div>

          {requiresLogin ? (
            <div className="login-later-note">
              <LogIn size={18} aria-hidden="true" />
              <span>{isEditTool ? "可以先上传图片和填写指令；点击编辑时再登录保存作品。" : "可以先把需求填完；点击生成时再登录保存作品。"}</span>
            </div>
          ) : null}

          {workLimitMessage ? <p className="form-message error">{workLimitMessage}</p> : null}

          <button className="primary-button large" type="submit" disabled={submitDisabled}>
            {isBusy || isLoadingEditSource || isCompressing ? (
              <Loader2 className="spin" size={18} aria-hidden="true" />
            ) : mode === "edit" ? (
              <Wand2 size={18} aria-hidden="true" />
            ) : (
              <Sparkles size={18} aria-hidden="true" />
            )}
            {isLoadingEditSource
              ? "加载图片"
              : isCompressing
                ? "压缩图片"
                : isBusy
                  ? "处理中"
                  : requiresLogin
                    ? isGenerateTool
                      ? "登录后开始绘制"
                      : isEditTool
                        ? "登录后开始编辑"
                        : "登录后生成"
                    : mode === "edit"
                      ? "开始编辑"
                      : isGenerateTool
                        ? "开始绘制"
                        : "开始生成"}
          </button>
          {error ? (
            <div className="form-message-block">
              <p className="form-message error">{error}</p>
              {requiresLogin ? (
                <Link className="secondary-button compact-button" href="/login">
                  <LogIn size={16} aria-hidden="true" />
                  登录继续
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      </form>

      <aside className={isToolLayout ? "result-panel ux-result-panel generator-results-panel" : "result-panel ux-result-panel"} aria-label="生成结果">
        {isToolLayout ? (
          <>
            <div className="generator-results-header">
              <div>
                <p className="eyebrow">生成结果</p>
                <h2>生成结果</h2>
                <p>{isEditTool ? "您的图片编辑结果会立即出现在这里" : "您的AI创作会立即出现在这里"}</p>
              </div>
              <Link className="generator-tutorial-link" href="/templates">
                新手视频教程
              </Link>
            </div>
            {resultFeedJobs.length > 0 ? (
              <div className="generator-result-feed">
                {resultFeedJobs.map((feedJob) => (
                  <div className={feedJob.id === job?.id ? "generator-feed-item active" : "generator-feed-item"} key={feedJob.id}>
                    <div className="generator-feed-meta">
                      <strong>AuraArt AI</strong>
                      <span>{feedJob.status === "succeeded" ? "输出" : feedJob.status}</span>
                    </div>
                    <GenerationCard job={feedJob} />
                    {feedJob.id === job?.id ? (
                      <>
                        <div className="result-action-grid" aria-label="结果操作">
                          {primaryResultAsset?.signed_url ? (
                            <>
                              <Link className="icon-button compact-button" href={resultEditHref}>
                                <Wand2 size={16} aria-hidden="true" />
                                继续编辑
                              </Link>
                              <a className="icon-button compact-button" href={primaryResultAsset.signed_url} download>
                                <Download size={16} aria-hidden="true" />
                                下载
                              </a>
                            </>
                          ) : null}
                          <button className="icon-button compact-button" type="button" onClick={copyCurrentPrompt}>
                            <Copy size={16} aria-hidden="true" />
                            复制提示词
                          </button>
                        </div>
                        {copyMessage ? <p className="form-message">{copyMessage}</p> : null}
                      </>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="result-placeholder ux-result-placeholder">
                {isEditTool ? <Wand2 size={28} aria-hidden="true" /> : <Sparkles size={28} aria-hidden="true" />}
                <p>{isEditTool ? "上传目标图片并填写编辑指令后，结果会出现在这里，并自动保存到作品库。" : "输入文字描述并点击开始绘制后，结果会出现在这里，并自动保存到作品库。"}</p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="section-heading">
              <p className="eyebrow">结果</p>
              <h2>生成结果</h2>
              <p>输出后优先处理下一步动作，不用在案例流里寻找入口。</p>
            </div>
            {job ? (
          <>
            <GenerationCard key={job.id} job={job} />
            <div className="result-action-grid" aria-label="结果操作">
              {primaryResultAsset?.signed_url ? (
                <>
                  <Link className="icon-button compact-button" href={resultEditHref}>
                    <Wand2 size={16} aria-hidden="true" />
                    继续改图
                  </Link>
                  <a className="icon-button compact-button" href={primaryResultAsset.signed_url} download>
                    <Download size={16} aria-hidden="true" />
                    下载
                  </a>
                </>
              ) : null}
              <button className="icon-button compact-button" type="button" onClick={copyCurrentPrompt}>
                <Copy size={16} aria-hidden="true" />
                复制提示词
              </button>
              <Link className="icon-button compact-button" href="/templates">
                <Sparkles size={16} aria-hidden="true" />
                应用案例
              </Link>
              <Link className="icon-button compact-button" href="/wallet">
                <Download size={16} aria-hidden="true" />
                高清导出
              </Link>
            </div>
            {copyMessage ? <p className="form-message">{copyMessage}</p> : null}
          </>
        ) : (
          <div className="result-placeholder ux-result-placeholder">
            <Sparkles size={28} aria-hidden="true" />
            <p>完成第 1 步和第 2 步后，点击生成。结果会出现在这里，并自动保存到作品库。</p>
          </div>
        )}
          </>
        )}
      </aside>
    </section>
  );
}
