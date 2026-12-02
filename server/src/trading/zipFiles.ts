import { unzipSync } from "fflate";

export type UploadedFile = { name: string; data: Buffer };

const MACOS_FOLDER = "__MACOSX";

const baseName = (path: string): string => path.split("/").pop() ?? path;

const isZip = (name: string): boolean => /\.zip$/i.test(name);

const isExportCsv = (path: string): boolean => {
  const segments = path.split("/");
  return (
    /\.csv$/i.test(path) &&
    !segments.includes(MACOS_FOLDER) &&
    !segments.some((segment) => segment.startsWith("."))
  );
};

const unzipCsvs = (data: Buffer): UploadedFile[] =>
  Object.entries(unzipSync(new Uint8Array(data)))
    .filter(([path]) => isExportCsv(path))
    .map(([path, content]) => ({ name: baseName(path), data: Buffer.from(content) }));

export const expandUploads = (files: UploadedFile[]): UploadedFile[] =>
  files.flatMap((file) => (isZip(file.name) ? unzipCsvs(file.data) : [file]));
