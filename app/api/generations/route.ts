import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { createGenerationSchema, type GenerateImageInput } from "@/lib/schema";
import { estimatePriceCentsFromMatrix, normalizePricingMatrix } from "@/lib/models";
import { getDatabaseErrorMessage, getEnabledModel, ensureProfileForUser, ensureSavedWorkCapacity } from "@/lib/server-data";
import { attachSignedUrls, deleteStoredGenerationAssets, uploadProviderImages } from "@/lib/storage";
import { getImageProviderForGeneration, selectImageGenerationChannel } from "@/lib/providers";
import { createGenerationJob, deleteGenerationJobForUser, listGenerationJobsByUser, updateGenerationJob } from "@/lib/db/generations";
import { refundBalance, spendBalance } from "@/lib/db/wallet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bulkDeleteGenerationSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(200)
});

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录。" }, { status: 401 });
    }

    const jobs = attachSignedUrls(await listGenerationJobsByUser(user.id, 30, { mediaType: "image" }));

    return NextResponse.json({ jobs });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let jobId: string | undefined;
  let userId: string | undefined;
  let estimatedCostCents = 0;
  let balanceSpent = false;

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录。" }, { status: 401 });
    }

    userId = user.id;
    const parsed = createGenerationSchema.parse(await request.json());
    await ensureProfileForUser(user);
    await ensureSavedWorkCapacity(user.id, parsed.n);
    const enabledModel = await getEnabledModel(parsed.model, "image");

    estimatedCostCents = estimatePriceCentsFromMatrix({
      pricing: normalizePricingMatrix(enabledModel.pricing),
      n: parsed.n,
      quality: parsed.quality,
      resolution: parsed.resolution
    });

    const job = await createGenerationJob({
      userId: user.id,
      input: { ...parsed, operation: "generate" },
      estimatedCostCents
    });

    jobId = job.id;

    await spendBalance({
      userId: user.id,
      amountCents: estimatedCostCents,
      reason: `生成图片扣费：${parsed.model}`,
      jobId: job.id
    });
    balanceSpent = true;

    await updateGenerationJob({ id: job.id, userId: user.id, status: "running" });
    const channel = selectImageGenerationChannel(enabledModel.channels);

    if (!channel) {
      throw new Error("MODEL_NO_CHANNEL");
    }

    const providerInput: GenerateImageInput = {
      jobId: job.id,
      userId: user.id,
      prompt: parsed.prompt,
      model: enabledModel.api_model_name,
      n: parsed.n as 1 | 2 | 3 | 4,
      aspectRatio: parsed.aspectRatio,
      quality: parsed.quality,
      resolution: parsed.resolution,
      outputFormat: parsed.outputFormat
    };

    const providerResult = await getImageProviderForGeneration({ modelId: parsed.model, channel }).generate(providerInput);

    if (providerResult.images.length === 0) {
      throw new Error("PROVIDER_NO_IMAGE");
    }

    const assets = await uploadProviderImages({
      userId: user.id,
      jobId: job.id,
      prompt: parsed.prompt,
      images: providerResult.images
    });

    if (assets.length === 0) {
      throw new Error("PROVIDER_NO_IMAGE");
    }

    const completedJob = await updateGenerationJob({
      id: job.id,
      userId: user.id,
      status: "succeeded",
      providerJobId: providerResult.providerJobId,
      completedAt: new Date()
    });
    const [signedJob] = attachSignedUrls([completedJob]);

    return NextResponse.json({
      job: signedJob,
      assets: assets.map((asset) => ({ ...asset, signed_url: `/api/assets/${asset.id}` }))
    });
  } catch (error) {
    if (jobId && userId) {
      await updateGenerationJob({
        id: jobId,
        userId,
        status: "failed",
        errorMessage: getDatabaseErrorMessage(error),
        completedAt: new Date()
      }).catch(() => null);

      if (balanceSpent && estimatedCostCents > 0) {
        await refundBalance({
          userId,
          amountCents: estimatedCostCents,
          reason: "生成失败自动退款",
          jobId
        }).catch(() => null);
      }
    }

    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录。" }, { status: 401 });
    }

    const parsed = bulkDeleteGenerationSchema.parse(await request.json());
    const deletedIds: string[] = [];

    for (const id of [...new Set(parsed.ids)]) {
      const deletedJob = await deleteGenerationJobForUser(id, user.id);

      if (!deletedJob) {
        throw new Error("JOB_NOT_FOUND");
      }

      deletedIds.push(id);
      await deleteStoredGenerationAssets(deletedJob.generation_assets ?? []).catch((error) => {
        console.error("Failed to delete stored generation assets", error);
      });
    }

    return NextResponse.json({ ok: true, deletedIds });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
