import { minutesOf } from "./argentinaClock.js";

export const DEFAULT_PUBLISH_TIME = "11:20";
export const PUBLISH_WINDOW_MINUTES = 10;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const FOLDER_ID_PATTERN = /^[\w-]{10,}$/;

export interface DuetConfig {
  folderId: string;
  atlasUrl: string;
  ownerEmail: string;
  horarios: string[];
}

export class DuetConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuetConfigError";
  }
}

const readText = (env: NodeJS.ProcessEnv, name: string): string => env[name]?.trim() ?? "";

const parseTimes = (value: string): string[] =>
  [...new Set((value === "" ? DEFAULT_PUBLISH_TIME : value).split(",").map((time) => time.trim()))].sort();

export const readDataConfig = (env: NodeJS.ProcessEnv): Pick<DuetConfig, "atlasUrl" | "ownerEmail"> => {
  const atlasUrl = readText(env, "ATLAS_URL");
  const ownerEmail = readText(env, "OWNER_EMAIL");
  if (atlasUrl === "") throw new DuetConfigError("Falta ATLAS_URL en el .env: es la misma que usa bun run backup");
  if (ownerEmail === "") throw new DuetConfigError("Falta OWNER_EMAIL en el .env");
  return { atlasUrl, ownerEmail };
};

export const readDuetConfig = (env: NodeJS.ProcessEnv): DuetConfig => {
  const folderId = readText(env, "DUET_FOLDER_ID");
  if (folderId === "") throw new DuetConfigError("Duet está apagado: falta DUET_FOLDER_ID en el .env");
  if (!FOLDER_ID_PATTERN.test(folderId)) throw new DuetConfigError("DUET_FOLDER_ID tiene que ser el id de la carpeta, no el link");
  const horarios = parseTimes(readText(env, "DUET_HORARIOS"));
  const invalid = horarios.filter((time) => !TIME_PATTERN.test(time));
  if (invalid.length > 0) throw new DuetConfigError(`DUET_HORARIOS inválido: ${invalid.join(", ")} (va HH:MM, separado por comas)`);
  return { folderId, horarios, ...readDataConfig(env) };
};

export const isPublishTime = (horarios: string[], now: string): boolean =>
  horarios.some((time) => {
    const late = minutesOf(now) - minutesOf(time);
    return late >= 0 && late <= PUBLISH_WINDOW_MINUTES;
  });
