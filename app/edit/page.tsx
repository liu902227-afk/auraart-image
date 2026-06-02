import { CreationWorkspace } from "@/components/creation-workspace";

export const dynamic = "force-dynamic";

type EditPageProps = {
  searchParams?: Promise<{
    templateId?: string | string[];
    applicationExampleId?: string | string[];
    prompt?: string | string[];
    intent?: string | string[];
    jobId?: string | string[];
    assetId?: string | string[];
  }>;
};

export default function EditPage({ searchParams }: EditPageProps) {
  return <CreationWorkspace mode="edit" searchParams={searchParams} />;
}
