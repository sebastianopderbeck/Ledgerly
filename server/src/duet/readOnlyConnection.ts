import mongoose from "mongoose";

const DB_NAME = "ledgerly";

export const READ_ONLY_OPTIONS = { autoIndex: false, autoCreate: false, maxPoolSize: 2 } as const;

export async function connectReadOnly(url: string): Promise<void> {
  await mongoose.connect(url, { ...READ_ONLY_OPTIONS, dbName: DB_NAME });
}
