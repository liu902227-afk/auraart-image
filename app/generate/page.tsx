import { CreationWorkspace } from "@/components/creation-workspace";

export const dynamic = "force-dynamic";

type GeneratePageProps = {
  searchParams?: Promise<{
    templateId?: string | string[];
    applicationExampleId?: string | string[];
    prompt?: string | string[];
    intent?: string | string[];
  }>;
};

export default function GeneratePage({ searchParams }: GeneratePageProps) {
  return <CreationWorkspace mode="generate" searchParams={searchParams} />;
}
