import { describe, expect, it, vi } from "vitest";
import type { CommandResult, RunCommand } from "./runCommand.js";
import { claudeEnv, publishToDrive } from "./publishToDrive.js";

const FILE = { folderId: "carpeta-de-prueba", title: "inversiones-2026-12-22.json", content: '{"tipo":"inversiones"}' };

const claudeAnswers = (result: Partial<CommandResult>) =>
  vi.fn<RunCommand>().mockResolvedValue({ code: 0, stdout: "", stderr: "", ...result });

const estado = (value: string) => claudeAnswers({ stdout: JSON.stringify({ structured_output: { estado: value } }) });

describe("publishToDrive", () => {
  it("pide crear un solo archivo en la carpeta, con el contenido tal cual", async () => {
    const run = estado("ok");
    await publishToDrive(FILE, {}, run);
    expect(run).toHaveBeenCalledTimes(1);
    const [file, args, options] = run.mock.calls[0];
    expect(file).toBe("claude");
    expect(args[args.indexOf("--allowedTools") + 1]).toBe("mcp__claude_ai_Google_Drive__create_file");
    expect(args[args.indexOf("--disallowedTools") + 1]).toContain("mcp__claude_ai_Google_Drive__share_file");
    expect(options?.stdin).toContain(`<archivo>\n${FILE.content}\n</archivo>`);
    expect(options?.stdin).toContain('"parentId": "carpeta-de-prueba"');
  });

  it("no le pasa a claude las claves del .env", () => {
    expect(claudeEnv({ PATH: "/bin", HOME: "/casa", ATLAS_URL: "secreto", SESSION_SECRET: "secreto" }))
      .toEqual({ PATH: "/bin", HOME: "/casa" });
  });

  it("explica por qué no pudo publicar", async () => {
    const publish = (run: RunCommand) => publishToDrive(FILE, {}, run);
    await expect(publish(estado("no-autorizado"))).rejects.toThrow("no está conectado");
    await expect(publish(estado("error"))).rejects.toThrow("no confirmó el archivo");
    await expect(publish(claudeAnswers({ stdout: "{}" }))).rejects.toThrow("no confirmó el archivo");
    await expect(publish(claudeAnswers({ stdout: "cualquier cosa" }))).rejects.toThrow("resultado válido");
    await expect(publish(claudeAnswers({ code: 1, stderr: "sin sesión" }))).rejects.toThrow("sin sesión");
    await expect(publish(claudeAnswers({ stdout: JSON.stringify({ is_error: true }) }))).rejects.toThrow("devolvió un error");
  });
});
