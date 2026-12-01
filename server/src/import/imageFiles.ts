const IMAGE_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/heic"]);
const IMAGE_EXTENSION = /\.(png|jpe?g|heic)$/i;

export interface FileDescriptor {
  mimeType: string;
  fileName: string;
}

export const isImageFile = ({ mimeType, fileName }: FileDescriptor): boolean =>
  IMAGE_MIME_TYPES.has(mimeType.toLowerCase()) || IMAGE_EXTENSION.test(fileName);
