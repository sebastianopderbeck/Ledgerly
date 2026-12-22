import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CommandResult, RunCommand } from "./runCommand.js";
import { AGENT_LABEL, buildPlist, installAgent, uninstallAgent } from "./launchAgent.js";

const OK: CommandResult = { code: 0, stdout: "", stderr: "" };
const CLAUDE: CommandResult = { ...OK, stdout: "/opt/claude/bin/claude\n" };

let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "ledgerly-duet-"));
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const plistPath = () => join(home, "Library", "LaunchAgents", `${AGENT_LABEL}.plist`);

const answering = (answers: Partial<Record<string, CommandResult>>) =>
  vi.fn<RunCommand>(async (file, args) => answers[args[0]] ?? answers[file] ?? OK);

describe("buildPlist", () => {
  const plist = buildPlist({
    nodePath: "/opt/node/bin/node", claudePath: "/opt/claude/bin/claude", repoDir: "/repos/a & b", home: "/casa", horarios: ["11:20", "17:15"],
  });

  it("corre de lunes a viernes en cada horario", () => {
    expect(plist.match(/<key>Weekday<\/key>/g)).toHaveLength(10);
    expect(plist).toContain("<integer>11</integer>\n      <key>Minute</key>\n      <integer>20</integer>");
    expect(plist).not.toMatch(/<key>Weekday<\/key>\s*<integer>[067]<\/integer>/);
  });

  it("encuentra node y claude, escapa las rutas y no lleva claves", () => {
    expect(plist).toContain("<string>/opt/claude/bin:/opt/node/bin:/usr/bin:/bin</string>");
    expect(plist).toContain("<string>/repos/a &amp; b</string>");
    expect(plist).not.toContain("ATLAS_URL");
  });
});

describe("installAgent", () => {
  it("escribe el plist y lo carga de nuevo", async () => {
    const run = answering({ "-c": CLAUDE });
    expect(await installAgent({ repoDir: "/repo", horarios: ["11:20"] }, { run, home, uid: 502 })).toBe(plistPath());
    expect(await readFile(plistPath(), "utf8")).toContain("<string>/repo</string>");
    expect(run.mock.calls.map(([, args]) => args).slice(1)).toEqual([
      ["bootout", `gui/502/${AGENT_LABEL}`],
      ["bootstrap", "gui/502", plistPath()],
    ]);
  });

  it("sin claude no instala nada", async () => {
    const run = answering({ "-c": { ...OK, code: 127 } });
    await expect(installAgent({ repoDir: "/repo", horarios: ["11:20"] }, { run, home, uid: 502 })).rejects.toThrow('"claude"');
    await expect(stat(plistPath())).rejects.toThrow();
  });

  it("avisa si launchctl no lo pudo cargar", async () => {
    const run = answering({ "-c": CLAUDE, bootstrap: { ...OK, code: 5, stderr: "Bootstrap failed" } });
    await expect(installAgent({ repoDir: "/repo", horarios: ["11:20"] }, { run, home, uid: 502 })).rejects.toThrow("Bootstrap failed");
  });
});

describe("uninstallAgent", () => {
  it("lo saca aunque no esté instalado", async () => {
    const run = answering({ "-c": CLAUDE });
    await installAgent({ repoDir: "/repo", horarios: ["11:20"] }, { run, home, uid: 502 });
    await uninstallAgent({ run, home, uid: 502 });
    await expect(stat(plistPath())).rejects.toThrow();
    await expect(uninstallAgent({ run, home, uid: 502 })).resolves.toBeUndefined();
  });
});
