import type { EditImageInput, GenerateImageInput } from "@/lib/schema";

export type ProviderImage = {
  b64Json?: string;
  url?: string;
  mimeType: string;
  width?: number;
  height?: number;
};

export type GenerateImageResult = {
  providerJobId?: string;
  description?: string;
  images: ProviderImage[];
};

export type ImageProvider = {
  generate(input: GenerateImageInput): Promise<GenerateImageResult>;
  edit(input: EditImageInput): Promise<GenerateImageResult>;
};
