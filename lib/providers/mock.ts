import type { EditImageInput, GenerateImageInput } from "@/lib/schema";
import type { GenerateImageResult, ImageProvider } from "@/lib/providers/types";

const MOCK_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAEnSURBVHhe7dIxDgJBDENRDkFBucfihFxz0RR0H2lJ4hGSXbzG0k4Sa2/3x3E6SwEUOkkBFDpJARQ6SQEUOkkBFDpJARQ6SQEUOkkBFDpJARQ62VrA83VeRt8rbCmADryK3pskL4CO+hW9O0VaAB1TRe9PkBVAR3TRnC5JAbT8FJrXMV4ALT2N5lalAAqraFkVml+RAiisokVVaH5FCqCwihZVofkVYwXQkkq0Q0X+AAqraFEVml+RAiisokVVaH5FCqCwg5adRnOrUgCFXbT0FJrXISlgoeW7aE6XrICFjqii9ydIC1jomF/Ru1PkBSx01FX03qQtBXzQgd/Q9wpbC/hHKYBCJymAQicpgEInKYBCJymAQicpgEInKYBCJymAQifmBRznG5bkuSvFSRFpAAAAAElFTkSuQmCC";

export class MockImageProvider implements ImageProvider {
  async generate(input: GenerateImageInput): Promise<GenerateImageResult> {
    return {
      providerJobId: `mock-${input.jobId}`,
      description: `Mock image for ${input.model}`,
      images: Array.from({ length: input.n }, () => ({
        b64Json: MOCK_PNG,
        mimeType: "image/png",
        width: 1024,
        height: 1024
      }))
    };
  }

  async edit(input: EditImageInput): Promise<GenerateImageResult> {
    return {
      providerJobId: `mock-edit-${input.jobId}`,
      description: `Mock edited image for ${input.model}`,
      images: Array.from({ length: input.n }, () => ({
        b64Json: MOCK_PNG,
        mimeType: "image/png",
        width: 1024,
        height: 1024
      }))
    };
  }
}
