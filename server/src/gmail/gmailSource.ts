import type { MailClient } from "../mail/mailClient.js";
import type { MailSourceSetup } from "../mail/mailSourceSetup.js";
import { createGmailClient, type GmailClient, type GmailPdfPart } from "./gmailClient.js";
import { mailScheduleFor } from "../mail/mailSchedule.js";
import { missingGmailVars, readGmailConfig } from "./gmailConfig.js";

export function gmailMailClient(client: GmailClient, query: string): MailClient<GmailPdfPart> {
  return {
    listMessageIds: (limit) => client.listMessageIds(query, limit),
    getMessage: async (id) => ({ ...(await client.getMessage(id)), imageParts: [] }),
    downloadPart: (messageId, part) => client.downloadPart(messageId, part),
    close: async () => undefined,
  };
}

export function gmailSourceSetup(env: NodeJS.ProcessEnv): MailSourceSetup {
  const config = readGmailConfig(env);
  if (!config) {
    return { source: "gmail", missing: missingGmailVars(env), scope: null, schedule: null, openClient: null };
  }
  const { credentials, query } = config;
  return {
    source: "gmail",
    missing: [],
    scope: query,
    schedule: mailScheduleFor("gmail", env),
    openClient: async () => gmailMailClient(createGmailClient(credentials), query),
  };
}
