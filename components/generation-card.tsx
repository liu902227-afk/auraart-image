"use client";

import Link from "next/link";
import { Download, Loader2, Maximize2, Trash2, Wand2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { buildGenerationEditHref } from "@/lib/generation-edit-link";
import type { MediaType } from "@/lib/schema";

type Asset = {
  id: string;
  signed_url?: string | null;
  thumbnail_url?: string | null;
  prompt?: string;
  mime_type?: string | null;
  media_type?: MediaType;
};

type Job = {
  id: string;
  prompt: string;
  model_id: string;
  media_type?: MediaType;
  status: string;
  error_message?: string | null;
  created_at: string;
  generation_assets?: Asset[];
};

function isImageAsset(asset?: Asset | null) {
  return asset?.media_type === "image" || asset?.mime_type?.startsWith("image/");
}

function extensionFromMimeType(mimeType?: string | null) {
  if (mimeType?.includes("jpeg") || mimeType?.includes("jpg")) {
    return "jpg";
  }

  if (mimeType?.includes("webp")) {
    return "webp";
  }

  return "png";
}

function downloadName(job: Job, asset: Asset) {
  return `auraart-${job.id}-${asset.id}.${extensionFromMimeType(asset.mime_type)}`;
}

function previewUrl(asset: Asset) {
  return asset.thumbnail_url ?? asset.signed_url ?? "";
}

export function GenerationCard({ job, allowDelete = false }: { job: Job; allowDelete?: boolean }) {
  const router = useRouter();
  const assets = (job.generation_assets ?? []).filter((asset) => Boolean(asset.signed_url) && isImageAsset(asset));
  const [selectedAssetIndex, setSelectedAssetIndex] = useState(0);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const selectedAsset = assets[selectedAssetIndex] ?? assets[0];
  const canDelete = allowDelete && job.status !== "queued" && job.status !== "running";
  const canEdit = job.status === "succeeded" && Boolean(selectedAsset?.signed_url);
  const editHref = selectedAsset ? buildGenerationEditHref({ jobId: job.id, assetId: selectedAsset.id }) : "/edit";

  useEffect(() => {
    if (!isPreviewOpen) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsPreviewOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPreviewOpen]);

  async function deleteJob() {
    if (!canDelete || isDeleting) {
      return;
    }

    const confirmed = window.confirm("确定删除这件作品及关联资源？此操作不可撤销。");

    if (!confirmed) {
      return;
    }

    setDeleteError("");
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/generations/${job.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "删除失败。");
      }

      setIsPreviewOpen(false);
      router.refresh();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "删除失败。");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <article className="generation-card">
        <div className={assets.length > 1 ? "generation-preview generation-preview-gallery" : "generation-preview"}>
          {assets.length > 0 ? (
            <>
              {assets.map((asset, index) => (
                <button
                  key={asset.id}
                  className="image-preview-button"
                  type="button"
                  onClick={() => {
                    setSelectedAssetIndex(index);
                    setIsPreviewOpen(true);
                  }}
                  aria-label={`预览第 ${index + 1} 个作品资源`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl(asset)} alt={asset.prompt || job.prompt} loading="lazy" />
                </button>
              ))}
              <span className="preview-zoom-badge">
                <Maximize2 size={16} aria-hidden="true" />
              </span>
              {assets.length > 1 ? <span className="asset-count-badge">{assets.length}</span> : null}
            </>
          ) : (
            <div className="preview-placeholder" aria-label="暂无图片资源">
              {job.status}
            </div>
          )}
        </div>
        <div className="generation-meta">
          <div className="status-row">
            <div className="status-info">
              <span className={`status-pill ${job.status}`}>{job.status}</span>
              <span>{job.model_id}</span>
              <span>image</span>
              {assets.length > 1 ? <span>{assets.length} assets</span> : null}
            </div>
            {allowDelete ? (
              <button
                className="icon-button compact-button danger-button generation-delete-button"
                type="button"
                onClick={deleteJob}
                disabled={!canDelete || isDeleting}
                aria-label="删除作品"
                title={canDelete ? "删除作品" : "生成中暂不能删除"}
              >
                {isDeleting ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
              </button>
            ) : null}
          </div>
          <p>{job.prompt}</p>
          {job.error_message ? <p className="form-message error">{job.error_message}</p> : null}
          {deleteError ? <p className="form-message error">{deleteError}</p> : null}
        </div>
      </article>

      {isPreviewOpen && selectedAsset?.signed_url ? (
        <div className="image-lightbox" role="dialog" aria-modal="true" aria-label="作品预览" onMouseDown={() => setIsPreviewOpen(false)}>
          <div className="image-lightbox-panel image-lightbox-panel-detail" onMouseDown={(event) => event.stopPropagation()}>
            <div className="image-lightbox-preview">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="image-lightbox-img" src={selectedAsset.signed_url} alt={selectedAsset.prompt || job.prompt} />
              {assets.length > 1 ? (
                <div className="lightbox-asset-strip" aria-label="本次生成资源">
                  {assets.map((asset, index) => (
                    <button
                      key={asset.id}
                      className={asset.id === selectedAsset.id ? "active" : ""}
                      type="button"
                      onClick={() => setSelectedAssetIndex(index)}
                      aria-label={`切换到第 ${index + 1} 个作品资源`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={previewUrl(asset)} alt="" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <aside className="image-lightbox-details" aria-label="作品生成信息">
              <div className="image-lightbox-toolbar">
                <div className="status-info">
                  <span className={`status-pill ${job.status}`}>{job.status}</span>
                  <span>{job.model_id}</span>
                  <span>image</span>
                  {assets.length > 1 ? <span>{selectedAssetIndex + 1}/{assets.length}</span> : null}
                </div>
                <button className="icon-button compact-button" type="button" onClick={() => setIsPreviewOpen(false)} aria-label="关闭预览">
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="lightbox-prompt">
                <span>提示词</span>
                <p>{selectedAsset.prompt || job.prompt}</p>
              </div>
              <div className="inline-controls image-lightbox-actions">
                <a className="icon-button compact-button" href={selectedAsset.signed_url} download={downloadName(job, selectedAsset)}>
                  <Download size={16} aria-hidden="true" />
                  下载
                </a>
                {canEdit ? (
                  <Link className="icon-button compact-button" href={editHref} onClick={() => setIsPreviewOpen(false)}>
                    <Wand2 size={16} aria-hidden="true" />
                    编辑
                  </Link>
                ) : null}
                {allowDelete ? (
                  <button className="icon-button compact-button danger-button" type="button" onClick={deleteJob} disabled={!canDelete || isDeleting}>
                    {isDeleting ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                    删除
                  </button>
                ) : null}
              </div>
            </aside>
          </div>
        </div>
      ) : null}
    </>
  );
}
