import { describe, expect, it } from "vitest";
import { isPublishTime, readDataConfig, readDuetConfig } from "./duetConfig.js";

const ENV = {
  DUET_FOLDER_ID: "carpeta-de-prueba-123",
  ATLAS_URL: "mongodb+srv://ejemplo.invalid/ledgerly",
  OWNER_EMAIL: "owner@example.com",
};

describe("readDuetConfig", () => {
  it("lee la configuración y publica a las 11:20 si no se pide otra hora", () => {
    expect(readDuetConfig(ENV)).toEqual({
      folderId: ENV.DUET_FOLDER_ID, atlasUrl: ENV.ATLAS_URL, ownerEmail: ENV.OWNER_EMAIL, horarios: ["11:20"],
    });
  });

  it("acepta varios horarios, sin repetidos y en orden", () => {
    expect(readDuetConfig({ ...ENV, DUET_HORARIOS: "18:45, 17:15,18:45" }).horarios).toEqual(["17:15", "18:45"]);
  });

  it("sin carpeta queda apagado", () => {
    expect(() => readDuetConfig({ ...ENV, DUET_FOLDER_ID: " " })).toThrow("Duet está apagado");
  });

  it("rechaza un link en lugar del id y una hora inválida", () => {
    expect(() => readDuetConfig({ ...ENV, DUET_FOLDER_ID: "https://drive.google.com/drive/folders/abc" })).toThrow("no el link");
    expect(() => readDuetConfig({ ...ENV, DUET_HORARIOS: "18:5" })).toThrow("DUET_HORARIOS inválido: 18:5");
  });

  it("nunca usa MONGO_URL en lugar de ATLAS_URL", () => {
    expect(() => readDataConfig({ MONGO_URL: "mongodb://localhost:27018/ledgerly", OWNER_EMAIL: ENV.OWNER_EMAIL }))
      .toThrow("Falta ATLAS_URL");
  });
});

describe("isPublishTime", () => {
  it("publica desde la hora pedida y hasta 10 minutos después", () => {
    expect(["11:19", "11:20", "11:30", "11:31"].map((now) => isPublishTime(["11:20"], now))).toEqual([false, true, true, false]);
  });
});
