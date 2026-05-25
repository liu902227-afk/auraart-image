export const EDIT_IMAGE_UPLOAD_TARGET_BYTES = 600 * 1024;

const MAX_IMAGE_EDGE = 2048;
const MIN_IMAGE_EDGE = 384;
const QUALITY_STEPS = [0.86, 0.74, 0.62, 0.5, 0.4, 0.32];
const COMPRESSED_IMAGE_TYPE = "image/jpeg";

type LoadedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
};

export type EditImageCompressionResult = {
  file: File;
  originalSize: number;
  compressed: boolean;
  width: number;
  height: number;
  targetBytes: number;
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function shouldCompressEditImage(file: Pick<File, "size"> & { type?: string }, targetBytes = EDIT_IMAGE_UPLOAD_TARGET_BYTES): boolean {
  return file.size > targetBytes || file.type === "image/webp";
}

export function getScaledDimensions(width: number, height: number, scale: number) {
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

export function getCompressedImageName(fileName: string, mimeType: string): string {
  const extension = mimeType.includes("jpeg") ? "jpg" : mimeType.includes("png") ? "png" : "webp";
  const baseName = fileName.replace(/\.[^.]+$/, "") || "image";

  return `${baseName}.compressed.${extension}`;
}

async function loadImage(file: File): Promise<LoadedImage> {
  if ("createImageBitmap" in globalThis) {
    const bitmap = await createImageBitmap(file);

    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close()
    };
  }

  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => undefined
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("图片读取失败，请更换图片后重试。"));
    };
    image.src = url;
  });
}

async function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, COMPRESSED_IMAGE_TYPE, quality));

  if (blob) {
    return blob;
  }

  throw new Error("当前浏览器无法压缩图片，请更换浏览器或图片后重试。");
}

function initialScale(width: number, height: number, sourceBytes: number, targetBytes: number): number {
  const edgeScale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
  const sizeScale = Math.min(1, Math.sqrt(targetBytes / sourceBytes) * 1.15);

  return Math.max(0.1, Math.min(edgeScale, sizeScale));
}

export async function compressEditImage(file: File, targetBytes = EDIT_IMAGE_UPLOAD_TARGET_BYTES): Promise<EditImageCompressionResult> {
  if (!shouldCompressEditImage(file, targetBytes)) {
    const image = await loadImage(file);

    try {
      return {
        file,
        originalSize: file.size,
        compressed: false,
        width: image.width,
        height: image.height,
        targetBytes
      };
    } finally {
      image.close();
    }
  }

  const image = await loadImage(file);

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("当前浏览器无法压缩图片，请更换浏览器或图片后重试。");
    }

    let bestBlob: Blob | null = null;
    let bestWidth = image.width;
    let bestHeight = image.height;
    let scale = initialScale(image.width, image.height, file.size, targetBytes);

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const dimensions = getScaledDimensions(image.width, image.height, scale);
      canvas.width = dimensions.width;
      canvas.height = dimensions.height;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, dimensions.width, dimensions.height);
      context.drawImage(image.source, 0, 0, dimensions.width, dimensions.height);

      for (const quality of QUALITY_STEPS) {
        const blob = await canvasToBlob(canvas, quality);

        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
          bestWidth = dimensions.width;
          bestHeight = dimensions.height;
        }

        if (blob.size <= targetBytes) {
          return {
            file: new File([blob], getCompressedImageName(file.name, blob.type), { type: blob.type, lastModified: Date.now() }),
            originalSize: file.size,
            compressed: true,
            width: dimensions.width,
            height: dimensions.height,
            targetBytes
          };
        }
      }

      if (Math.max(dimensions.width, dimensions.height) <= MIN_IMAGE_EDGE) {
        break;
      }

      scale *= 0.72;
    }

    if (!bestBlob || bestBlob.size > targetBytes) {
      throw new Error(`图片压缩后仍超过 ${formatFileSize(targetBytes)}，请换一张更小的图片。`);
    }

    return {
      file: new File([bestBlob], getCompressedImageName(file.name, bestBlob.type), { type: bestBlob.type, lastModified: Date.now() }),
      originalSize: file.size,
      compressed: true,
      width: bestWidth,
      height: bestHeight,
      targetBytes
    };
  } finally {
    image.close();
  }
}
