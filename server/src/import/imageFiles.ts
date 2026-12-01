const IMAGE_EXTENSION_BY_MIME = new Map([["image/png", "png"], ["image/jpeg", "jpg"], ["image/heic", "heic"]]);
const IMAGE_EXTENSION = /\.(png|jpe?g|heic)$/i;

export interface FileDescriptor {
  mimeType: string;
  fileName: string;
}

export const isImageFile = ({ mimeType, fileName }: FileDescriptor): boolean =>
  IMAGE_EXTENSION_BY_MIME.has(mimeType.toLowerCase()) || IMAGE_EXTENSION.test(fileName);

export const imageFileName = (baseName: string, mimeType: string): string => {
  const extension = IMAGE_EXTENSION_BY_MIME.get(mimeType.toLowerCase());
  return extension ? `${baseName}.${extension}` : baseName;
};
