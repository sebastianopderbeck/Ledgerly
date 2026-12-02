import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE } from "@ledgerly/shared";
import { renderWithProviders } from "../testing/renderWithProviders.js";
import { emulateMobile } from "../testing/viewport.js";
import { FileDropzone } from "./FileDropzone.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const REJECTED = /sólo se aceptan pdf, imágenes \(png, jpg, heic\), csv o zip/i;
const dropzone = () => screen.getByText(/arrastrá el pdf, la captura del crédito o el export del exchange/i).parentElement!;
const drop = (...files: File[]) => fireEvent.drop(dropzone(), { dataTransfer: { files } });
const fileInput = () => document.querySelector('input[type="file"]') as HTMLInputElement;
const pdf = () => new File(["x"], "resumen.pdf", { type: "application/pdf" });
const png = () => new File(["x"], "cuota.png", { type: "image/png" });
const heicWithoutType = () => new File(["x"], "IMG_0001.HEIC", { type: "" });
const txt = () => new File(["x"], "notas.txt", { type: "text/plain" });

describe("FileDropzone", () => {
  it("el selector de archivos no pide HEIC, así el iPhone convierte las fotos a JPG", () => {
    renderWithProviders(<FileDropzone onFiles={vi.fn()} />);
    const accepted = fileInput().accept.split(",");
    expect(accepted).toEqual(expect.arrayContaining(["application/pdf", "image/png", "image/jpeg"]));
    expect(accepted).not.toContain("image/heic");
  });

  it("avisa sin subir un archivo de más de 4 MB y deja pasar uno de exactamente 4 MB", () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    drop(new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], "grande.pdf", { type: "application/pdf" }));
    expect(screen.getByText(UPLOAD_TOO_LARGE)).toBeInTheDocument();
    expect(onFiles).not.toHaveBeenCalled();
    const exact = new File([new Uint8Array(MAX_UPLOAD_BYTES)], "justo.pdf", { type: "application/pdf" });
    drop(exact);
    expect(onFiles).toHaveBeenCalledWith([exact]);
    expect(screen.queryByText(UPLOAD_TOO_LARGE)).not.toBeInTheDocument();
  });

  it("vuelve a aceptar el mismo archivo elegido dos veces seguidas", async () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    const file = pdf();
    await userEvent.upload(fileInput(), file);
    await userEvent.upload(fileInput(), file);
    expect(onFiles).toHaveBeenCalledTimes(2);
  });

  it("acepta un PDF soltado", () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    drop(pdf());
    expect(onFiles).toHaveBeenCalledTimes(1);
  });

  it("acepta una captura PNG soltada", () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    drop(png());
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(onFiles.mock.calls[0][0][0].name).toBe("cuota.png");
  });

  it("acepta una captura HEIC aunque el navegador no informe el tipo", () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    drop(heicWithoutType());
    expect(onFiles).toHaveBeenCalledTimes(1);
  });

  it("ignora un archivo que no es PDF ni imagen", () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    drop(txt());
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("avisa al usuario cuando el archivo soltado no es PDF ni imagen", () => {
    renderWithProviders(<FileDropzone onFiles={vi.fn()} />);
    drop(txt());
    expect(screen.getByText(REJECTED)).toBeInTheDocument();
  });

  it("limpia el aviso cuando después se suelta un archivo válido", () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    drop(txt());
    drop(png());
    expect(screen.queryByText(REJECTED)).not.toBeInTheDocument();
    expect(onFiles).toHaveBeenCalledTimes(1);
  });

  it("elegir tres CSV llama a onFiles una vez con los tres", async () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    const files = ["a.csv", "b.csv", "c.csv"].map((name) => new File(["x"], name, { type: "text/csv" }));
    expect(fileInput().multiple).toBe(true);
    await userEvent.upload(fileInput(), files);
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(onFiles).toHaveBeenCalledWith(files);
  });

  it("soltar tres CSV los pasa todos juntos, y dos PDF se rechazan", () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    const files = ["a.csv", "b.csv", "c.csv"].map((name) => new File(["x"], name, { type: "text/csv" }));
    drop(...files);
    expect(onFiles).toHaveBeenCalledWith(files);
    drop(pdf(), pdf());
    expect(screen.getByText("Los PDF y las imágenes se suben de a uno")).toBeInTheDocument();
    expect(onFiles).toHaveBeenCalledTimes(1);
  });

  it("sigue aceptando PDFs elegidos por el input", async () => {
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    await userEvent.upload(fileInput(), pdf());
    expect(onFiles).toHaveBeenCalledTimes(1);
  });
});

describe("FileDropzone en mobile", () => {
  beforeEach(() => emulateMobile());

  it("no habla de arrastrar y ofrece «Elegir archivo»", () => {
    renderWithProviders(<FileDropzone onFiles={vi.fn()} />);
    expect(screen.queryByText(/arrastrá/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Elegir archivo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Elegir PDF" })).not.toBeInTheDocument();
  });

  it("«Elegir archivo» abre el selector de archivos", async () => {
    renderWithProviders(<FileDropzone onFiles={vi.fn()} />);
    const opened = vi.fn();
    fileInput().addEventListener("click", opened);
    await userEvent.click(screen.getByRole("button", { name: "Elegir archivo" }));
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("acepta la captura elegida y avisa si lo elegido no es PDF ni imagen", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const onFiles = vi.fn();
    renderWithProviders(<FileDropzone onFiles={onFiles} />);
    await user.upload(fileInput(), txt());
    expect(screen.getByText(REJECTED)).toBeInTheDocument();
    expect(onFiles).not.toHaveBeenCalled();
    await user.upload(fileInput(), png());
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(REJECTED)).not.toBeInTheDocument();
  });
});
