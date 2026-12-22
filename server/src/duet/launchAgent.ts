import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { runCommand, type RunCommand } from "./runCommand.js";

export const AGENT_LABEL = "com.ledgerly.duet";

const LAUNCHCTL = "/bin/launchctl";
const WEEKDAYS = [1, 2, 3, 4, 5];
const SYSTEM_PATH = ["/usr/bin", "/bin"];

export interface AgentParams {
  nodePath: string;
  claudePath: string;
  repoDir: string;
  home: string;
  horarios: string[];
}

export interface AgentDeps {
  run?: RunCommand;
  home?: string;
  uid?: number;
}

const escapeXml = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const xmlString = (value: string): string => `<string>${escapeXml(value)}</string>`;

const interval = (weekday: number, time: string): string => {
  const [hour, minute] = time.split(":").map(Number);
  return `    <dict>
      <key>Weekday</key>
      <integer>${weekday}</integer>
      <key>Hour</key>
      <integer>${hour}</integer>
      <key>Minute</key>
      <integer>${minute}</integer>
    </dict>`;
};

export const logPathIn = (home: string): string => join(home, "Library", "Logs", "ledgerly-duet.log");

const plistPathIn = (home: string): string => join(home, "Library", "LaunchAgents", `${AGENT_LABEL}.plist`);

export const buildPlist = ({ nodePath, claudePath, repoDir, home, horarios }: AgentParams): string => {
  const program = [
    nodePath, "--conditions=source", "--env-file=.env", "--import", "tsx", "server/src/duet/publishInvestments.ts", "--agenda",
  ];
  const path = [...new Set([dirname(claudePath), dirname(nodePath), ...SYSTEM_PATH])].join(":");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  ${xmlString(AGENT_LABEL)}
  <key>ProgramArguments</key>
  <array>
    ${program.map(xmlString).join("\n    ")}
  </array>
  <key>WorkingDirectory</key>
  ${xmlString(repoDir)}
  <key>StartCalendarInterval</key>
  <array>
${WEEKDAYS.flatMap((weekday) => horarios.map((time) => interval(weekday, time))).join("\n")}
  </array>
  <key>StandardOutPath</key>
  ${xmlString(logPathIn(home))}
  <key>StandardErrorPath</key>
  ${xmlString(logPathIn(home))}
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    ${xmlString(path)}
    <key>HOME</key>
    ${xmlString(home)}
  </dict>
</dict>
</plist>
`;
};

const findClaude = async (run: RunCommand): Promise<string> => {
  const { code, stdout } = await run("/bin/sh", ["-c", "command -v claude"]);
  const path = stdout.trim();
  if (code !== 0 || !path.startsWith("/")) throw new Error('No encontré "claude" en el PATH de esta terminal');
  return path;
};

const guiDomain = (uid: number): string => `gui/${uid}`;

const currentUid = (): number => process.getuid?.() ?? 501;

export async function installAgent(
  { repoDir, horarios }: Pick<AgentParams, "repoDir" | "horarios">,
  { run = runCommand, home = homedir(), uid = currentUid() }: AgentDeps = {},
): Promise<string> {
  const claudePath = await findClaude(run);
  const plistPath = plistPathIn(home);
  await mkdir(dirname(plistPath), { recursive: true });
  await mkdir(dirname(logPathIn(home)), { recursive: true });
  await writeFile(plistPath, buildPlist({ nodePath: process.execPath, claudePath, repoDir, home, horarios }));
  await run(LAUNCHCTL, ["bootout", `${guiDomain(uid)}/${AGENT_LABEL}`]);
  const { code, stderr } = await run(LAUNCHCTL, ["bootstrap", guiDomain(uid), plistPath]);
  if (code !== 0) throw new Error(`Falló launchctl bootstrap: ${stderr.trim()}`);
  return plistPath;
}

export async function uninstallAgent({ run = runCommand, home = homedir(), uid = currentUid() }: AgentDeps = {}): Promise<void> {
  await run(LAUNCHCTL, ["bootout", `${guiDomain(uid)}/${AGENT_LABEL}`]);
  await rm(plistPathIn(home), { force: true });
}
