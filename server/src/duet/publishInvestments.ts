import { fileURLToPath } from "node:url";
import type { InvestmentSummary } from "@ledgerly/shared";
import { requireOwnerId } from "../auth/owner.js";
import { disconnectMongo } from "../db/connection.js";
import { argentinaTime } from "./argentinaClock.js";
import { isPublishTime, readDataConfig, readDuetConfig, type DuetConfig } from "./duetConfig.js";
import { installAgent, uninstallAgent } from "./launchAgent.js";
import { loadInvestmentSummary, summaryFileName } from "./loadInvestmentSummary.js";
import { publishToDrive, type DriveFile } from "./publishToDrive.js";
import { connectReadOnly } from "./readOnlyConnection.js";

const CONNECT_ATTEMPTS = 3;
const CONNECT_WAIT_MS = 20_000;

export type DuetAction = "--ver" | "--publicar" | "--agenda" | "--instalar" | "--desinstalar";

export interface DuetDeps {
  env: NodeJS.ProcessEnv;
  now: () => Date;
  repoDir: string;
  log: (line: string) => void;
  load: (config: Pick<DuetConfig, "atlasUrl" | "ownerEmail">, at: Date) => Promise<InvestmentSummary>;
  publish: (file: DriveFile) => Promise<void>;
  install: typeof installAgent;
  uninstall: () => Promise<void>;
}

const toContent = (summary: InvestmentSummary): string => JSON.stringify(summary, null, 2);

const publishNow = async ({ now, log, load, publish }: DuetDeps, config: DuetConfig): Promise<void> => {
  const summary = await load(config, now());
  const title = summaryFileName(summary.dia);
  await publish({ folderId: config.folderId, title, content: toContent(summary) });
  log(`Publicado en Drive: ${title}`);
};

const actions: Record<DuetAction, (deps: DuetDeps) => Promise<void>> = {
  "--ver": async ({ env, now, log, load }) => log(toContent(await load(readDataConfig(env), now()))),
  "--publicar": (deps) => publishNow(deps, readDuetConfig(deps.env)),
  "--agenda": async (deps) => {
    const config = readDuetConfig(deps.env);
    if (isPublishTime(config.horarios, argentinaTime(deps.now()))) await publishNow(deps, config);
    else deps.log("Ya pasó la hora de publicar, no hago nada");
  },
  "--instalar": async ({ env, repoDir, log, install }) => {
    const { horarios } = readDuetConfig(env);
    await install({ repoDir, horarios });
    log(`Instalado: publica de lunes a viernes a las ${horarios.join(" y ")}`);
  },
  "--desinstalar": async ({ log, uninstall }) => {
    await uninstall();
    log("Desinstalado: ya no publica nada");
  },
};

const isAction = (value: string): value is DuetAction => Object.hasOwn(actions, value);

export async function runDuet(action: string, deps: DuetDeps): Promise<void> {
  if (!isAction(action)) throw new Error(`Opción desconocida: ${action || "(ninguna)"}. Usá ${Object.keys(actions).join(", ")}`);
  await actions[action](deps);
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const withRetries = async <T>(task: () => Promise<T>, attempts: number, pause: () => Promise<void>): Promise<T> => {
  try {
    return await task();
  } catch (error) {
    if (attempts <= 1) throw error;
    await pause();
    return withRetries(task, attempts - 1, pause);
  }
};

export const loadFromAtlas: DuetDeps["load"] = async ({ atlasUrl, ownerEmail }, at) => {
  await withRetries(() => connectReadOnly(atlasUrl), CONNECT_ATTEMPTS, () => wait(CONNECT_WAIT_MS));
  try {
    return await loadInvestmentSummary(await requireOwnerId({ OWNER_EMAIL: ownerEmail }), at);
  } finally {
    await disconnectMongo();
  }
};

export const describeFailure = (error: unknown, env: NodeJS.ProcessEnv): string => {
  const message = error instanceof Error ? error.message : String(error);
  const secret = env.ATLAS_URL?.trim();
  return secret ? message.replaceAll(secret, "ATLAS_URL") : message;
};

if (process.argv[1]?.endsWith("publishInvestments.ts")) {
  const { env } = process;
  try {
    await runDuet(process.argv[2] ?? "", {
      env,
      now: () => new Date(),
      repoDir: fileURLToPath(new URL("../../../", import.meta.url)),
      log: (line) => console.log(line),
      load: loadFromAtlas,
      publish: (file) => publishToDrive(file, env),
      install: installAgent,
      uninstall: uninstallAgent,
    });
  } catch (error) {
    console.error(`${new Date().toISOString()} [duet] ${describeFailure(error, env)}`);
    process.exitCode = 1;
  }
}
