import { describe, expect, it } from "vitest";
import { runCommand, TIMED_OUT_CODE } from "./runCommand.js";

const node = (script: string, options = {}) => runCommand(process.execPath, ["-e", script], options);

describe("runCommand", () => {
  it("pasa la entrada y devuelve la salida y el código", async () => {
    expect(await node("process.stdin.pipe(process.stdout)", { stdin: "hola" })).toEqual({ code: 0, stdout: "hola", stderr: "" });
    expect((await node("process.exit(3)")).code).toBe(3);
  });

  it("solo le da al comando las variables que recibe", async () => {
    const { stdout } = await node("process.stdout.write(String(process.env.SECRETO))", { env: { PATH: process.env.PATH } });
    expect(stdout).toBe("undefined");
  });

  it("corta al pasar el tiempo límite y no falla si el comando no existe", async () => {
    expect((await node("setTimeout(() => {}, 60000)", { timeoutMs: 200 })).code).toBe(TIMED_OUT_CODE);
    expect((await runCommand("no-existe-este-comando", [])).code).toBe(127);
  });
});
