import { describe, expect, it, vi } from "vitest";
import type { InvestmentSummary } from "@ledgerly/shared";
import { describeFailure, runDuet, withRetries, type DuetDeps } from "./publishInvestments.js";

const ENV = {
  DUET_FOLDER_ID: "carpeta-de-prueba-123",
  ATLAS_URL: "mongodb+srv://ejemplo.invalid/ledgerly",
  OWNER_EMAIL: "owner@example.com",
};

const SUMMARY: InvestmentSummary = {
  tipo: "inversiones", dia: "2026-12-22", generado: "2026-12-22T11:20:00-03:00", rueda: { hoy: "si", ultima: "2026-12-21" },
  activos: [], sinTicker: [], sinPrecio: [], control: "0123456789ab",
};

const createDeps = (changes: Partial<DuetDeps> = {}) => ({
  env: ENV,
  now: () => new Date("2026-12-22T14:20:00Z"),
  repoDir: "/repo",
  log: vi.fn(),
  load: vi.fn<DuetDeps["load"]>().mockResolvedValue(SUMMARY),
  publish: vi.fn<DuetDeps["publish"]>().mockResolvedValue(undefined),
  install: vi.fn<DuetDeps["install"]>().mockResolvedValue("/casa/plist"),
  uninstall: vi.fn<DuetDeps["uninstall"]>().mockResolvedValue(undefined),
  ...changes,
});

describe("runDuet", () => {
  it("publica el archivo del día en la carpeta configurada", async () => {
    const deps = createDeps();
    await runDuet("--publicar", deps);
    expect(deps.publish).toHaveBeenCalledTimes(1);
    expect(deps.publish).toHaveBeenCalledWith({
      folderId: ENV.DUET_FOLDER_ID, title: "inversiones-2026-12-22.json", content: JSON.stringify(SUMMARY, null, 2),
    });
  });

  it("--ver muestra el archivo sin publicar y no necesita la carpeta", async () => {
    const deps = createDeps({ env: { ...ENV, DUET_FOLDER_ID: "" } });
    await runDuet("--ver", deps);
    expect(deps.log).toHaveBeenCalledWith(JSON.stringify(SUMMARY, null, 2));
    expect(deps.publish).not.toHaveBeenCalled();
  });

  it("sin DUET_FOLDER_ID no lee la base ni publica", async () => {
    const deps = createDeps({ env: { ...ENV, DUET_FOLDER_ID: "" } });
    await expect(runDuet("--publicar", deps)).rejects.toThrow("Duet está apagado");
    await expect(runDuet("--agenda", deps)).rejects.toThrow("Duet está apagado");
    await expect(runDuet("--instalar", deps)).rejects.toThrow("Duet está apagado");
    expect(deps.load).not.toHaveBeenCalled();
    expect(deps.install).not.toHaveBeenCalled();
  });

  it("la corrida automática no publica si la Mac se despertó tarde", async () => {
    const puntual = createDeps();
    await runDuet("--agenda", puntual);
    expect(puntual.publish).toHaveBeenCalledTimes(1);
    const tarde = createDeps({ now: () => new Date("2026-12-22T14:31:00Z") });
    await runDuet("--agenda", tarde);
    expect(tarde.load).not.toHaveBeenCalled();
    expect(tarde.publish).not.toHaveBeenCalled();
  });

  it("instala con los horarios configurados y desinstala", async () => {
    const deps = createDeps({ env: { ...ENV, DUET_HORARIOS: "11:20,17:15" } });
    await runDuet("--instalar", deps);
    expect(deps.install).toHaveBeenCalledWith({ repoDir: "/repo", horarios: ["11:20", "17:15"] });
    await runDuet("--desinstalar", deps);
    expect(deps.uninstall).toHaveBeenCalledTimes(1);
  });

  it("rechaza una opción desconocida", async () => {
    await expect(runDuet("--otra", createDeps())).rejects.toThrow("Opción desconocida: --otra");
  });
});

describe("withRetries", () => {
  it("reintenta hasta que sale o se acaban los intentos", async () => {
    const pause = vi.fn().mockResolvedValue(undefined);
    const task = vi.fn().mockRejectedValueOnce(new Error("sin red")).mockResolvedValue("ok");
    expect(await withRetries(task, 3, pause)).toBe("ok");
    expect(pause).toHaveBeenCalledTimes(1);
    await expect(withRetries(() => Promise.reject(new Error("sin red")), 2, pause)).rejects.toThrow("sin red");
  });
});

describe("describeFailure", () => {
  it("nunca muestra la URL de la base", () => {
    expect(describeFailure(new Error(`falló ${ENV.ATLAS_URL}`), ENV)).toBe("falló ATLAS_URL");
  });
});
