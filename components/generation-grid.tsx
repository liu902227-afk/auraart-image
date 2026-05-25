"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import { GenerationCard } from "@/components/generation-card";
import type { MediaType } from "@/lib/schema";

type GenerationGridJob = {
  id: string;
  prompt: string;
  model_id: string;
  media_type?: MediaType;
  status: string;
  error_message?: string | null;
  created_at: string;
  generation_assets?: Array<{ id: string; signed_url?: string | null; thumbnail_url?: string | null; prompt?: string; mime_type?: string | null; media_type?: MediaType }>;
};

type GenerationGridProps = {
  jobs: GenerationGridJob[];
  allowDelete?: boolean;
};

function isDeletable(job: GenerationGridJob) {
  return job.status !== "queued" && job.status !== "running";
}

export function GenerationGrid({ jobs, allowDelete = false }: GenerationGridProps) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const deletableJobs = useMemo(() => jobs.filter(isDeletable), [jobs]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  if (jobs.length === 0) {
    return <EmptyState title="还没有作品" description="完成一次生成后，作品会出现在这里。" />;
  }

  function toggleSelected(id: string) {
    setBulkError("");
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function selectAll() {
    setBulkError("");
    setSelectedIds(deletableJobs.map((job) => job.id));
  }

  async function deleteSelected() {
    if (selectedIds.length === 0 || isBulkDeleting) {
      return;
    }

    const confirmed = window.confirm(`确定删除选中的 ${selectedIds.length} 件作品及关联图片？此操作不可撤销。`);

    if (!confirmed) {
      return;
    }

    setBulkError("");
    setIsBulkDeleting(true);

    try {
      const response = await fetch("/api/generations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "批量删除失败。");
      }

      setSelectedIds([]);
      router.refresh();
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : "批量删除失败。");
    } finally {
      setIsBulkDeleting(false);
    }
  }

  return (
    <>
      {allowDelete ? (
        <div className="library-bulk-toolbar" aria-label="批量管理作品">
          <div>
            <strong>批量管理</strong>
            <span>
              已选择 {selectedIds.length} 件，可删除 {deletableJobs.length} 件
            </span>
          </div>
          <div className="inline-controls">
            <button className="secondary-button compact-button" type="button" onClick={selectAll} disabled={deletableJobs.length === 0 || isBulkDeleting}>
              全选
            </button>
            <button className="secondary-button compact-button" type="button" onClick={() => setSelectedIds([])} disabled={selectedIds.length === 0 || isBulkDeleting}>
              清空
            </button>
            <button className="icon-button compact-button danger-button" type="button" onClick={deleteSelected} disabled={selectedIds.length === 0 || isBulkDeleting}>
              {isBulkDeleting ? <Loader2 className="spin" size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
              删除选中
            </button>
          </div>
          {bulkError ? <p className="form-message error">{bulkError}</p> : null}
        </div>
      ) : null}

      <div className="generation-grid">
        {jobs.map((job) => {
          const canSelect = allowDelete && isDeletable(job);

          return (
            <div key={job.id} className={selectedIdSet.has(job.id) ? "generation-grid-item selected" : "generation-grid-item"}>
              {allowDelete ? (
                <label className="generation-select-control">
                  <input
                    type="checkbox"
                    checked={selectedIdSet.has(job.id)}
                    disabled={!canSelect || isBulkDeleting}
                    onChange={() => toggleSelected(job.id)}
                    aria-label={`选择作品：${job.prompt}`}
                  />
                  <span>{selectedIdSet.has(job.id) ? "已选" : "选择"}</span>
                </label>
              ) : null}
              <GenerationCard job={job} allowDelete={allowDelete} />
            </div>
          );
        })}
      </div>
    </>
  );
}
