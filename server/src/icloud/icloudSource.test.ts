import { describe, it, expect, vi } from "vitest";
import { fakeMailClient } from "../testing/mailFixtures.js";
import { describeIcloudSource, icloudSourceSetup } from "./icloudSource.js";

const USER = "usuario-sintetico@icloud.com";
const SCHEDULE = { fromDay: 25, toDay: 5, hour: 21 };
const NOW = new Date(2026, 9, 5, 12);

const deps = (hasPassword: boolean) => ({
  hasPassword: vi.fn(async () => hasPassword),
  readPassword: vi.fn(async () => "clave-app-sintetica"),
  open: vi.fn(async () => fakeMailClient([])),
  now: () => NOW,
});

describe("icloudSourceSetup", () => {
  it("sin ICLOUD_USER queda deshabilitada sin mirar el Llavero", async () => {
    const d = deps(true);
    expect(await icloudSourceSetup({}, d)).toEqual({
      source: "icloud", missing: ["ICLOUD_USER"], scope: null, schedule: null, openClient: null,
    });
    expect(d.hasPassword).not.toHaveBeenCalled();
  });

  it("sin la contraseña en el Llavero informa qué falta pero igual puede abrir el cliente, leyéndola en cada corrida", async () => {
    const d = deps(false);
    const setup = await icloudSourceSetup({ ICLOUD_USER: USER, MAIL_SYNC_DAYS: "25-5" }, d);
    expect(setup).toMatchObject({
      source: "icloud", missing: ["ICLOUD_APP_PASSWORD (o la contraseña de app en el Llavero)"], scope: "INBOX · últimos 90 días", schedule: SCHEDULE,
    });
    expect(setup.openClient).not.toBeNull();
    expect(d.hasPassword).toHaveBeenCalledWith(USER);
    await setup.openClient?.();
    expect(d.readPassword).toHaveBeenCalledWith(USER);
  });

  it("con ICLOUD_APP_PASSWORD no mira el Llavero y abre con esa contraseña", async () => {
    const d = deps(false);
    const setup = await icloudSourceSetup({ ICLOUD_USER: USER, ICLOUD_APP_PASSWORD: " clave-de-variable " }, d);
    expect(setup.missing).toEqual([]);
    await setup.openClient?.();
    expect(d.hasPassword).not.toHaveBeenCalled();
    expect(d.readPassword).not.toHaveBeenCalled();
    expect(d.open).toHaveBeenCalledWith(expect.objectContaining({ password: "clave-de-variable" }));
  });

  it("habilitada informa alcance y agenda, y lee la contraseña recién al abrir", async () => {
    const d = deps(true);
    const setup = await icloudSourceSetup({ ICLOUD_USER: USER, MAIL_SYNC_DAYS: "25-5" }, d);
    expect(setup).toMatchObject({ source: "icloud", missing: [], scope: "INBOX · últimos 90 días", schedule: SCHEDULE });
    expect(d.readPassword).not.toHaveBeenCalled();
    await setup.openClient?.();
    expect(d.readPassword).toHaveBeenCalledWith(USER);
    expect(d.open).toHaveBeenCalledWith({
      user: USER, password: "clave-app-sintetica", mailboxes: ["INBOX"], since: new Date(NOW.getTime() - 90 * 86_400_000),
      selfAddresses: [USER],
    });
  });
});

describe("icloudSourceSetup (remitentes propios)", () => {
  it("abre el cliente con tu dirección de iCloud y la del owner como remitentes propios", async () => {
    const d = deps(true);
    const setup = await icloudSourceSetup({ ICLOUD_USER: USER, OWNER_EMAIL: "Owner@Example.com" }, d);
    await setup.openClient?.();
    expect(d.open).toHaveBeenCalledWith(expect.objectContaining({ selfAddresses: [USER, "owner@example.com"] }));
  });
});

describe("describeIcloudSource", () => {
  it("con ICLOUD_APP_PASSWORD no avisa que falta la contraseña", async () => {
    const hasPassword = vi.fn(async () => false);
    expect(await describeIcloudSource({ ICLOUD_USER: USER, ICLOUD_APP_PASSWORD: "x" }, hasPassword))
      .toBe("iCloud: habilitado (INBOX · últimos 90 días)");
    expect(hasPassword).not.toHaveBeenCalled();
  });

  it("mira el Llavero solo si hay cuenta", async () => {
    const hasPassword = vi.fn(async () => true);
    expect(await describeIcloudSource({}, hasPassword)).toBe("iCloud: deshabilitado (falta ICLOUD_USER)");
    expect(hasPassword).not.toHaveBeenCalled();
    expect(await describeIcloudSource({ ICLOUD_USER: USER, ICLOUD_SINCE: "2026-09-01" }, hasPassword))
      .toBe("iCloud: habilitado (INBOX · desde el 01/09/2026)");
  });

  it("si la búsqueda automática está encendida y falta la contraseña, lo avisa en lugar de deshabilitar", async () => {
    const hasPassword = vi.fn(async () => false);
    expect(await describeIcloudSource({ ICLOUD_USER: USER }, hasPassword))
      .toBe("iCloud: deshabilitado (falta ICLOUD_APP_PASSWORD (o la contraseña de app en el Llavero))");
    expect(await describeIcloudSource({ ICLOUD_USER: USER, MAIL_SYNC_DAYS: "25-5" }, hasPassword)).toBe(
      "iCloud: habilitado (INBOX · últimos 90 días); falta ICLOUD_APP_PASSWORD (o la contraseña de app en el Llavero), las corridas van a fallar hasta que la cargues",
    );
  });
});
