export interface DedupableStatement {
  issuer: string;
  closingDate: string | null;
  uploadedAt: string;
}

export function dedupeStatements<T extends DedupableStatement>(statements: T[]): T[] {
  const byKey = new Map<string, T>();
  statements.forEach((statement, index) => {
    const key = statement.closingDate ? `${statement.issuer}|${statement.closingDate}` : `sin-cierre|${index}`;
    const current = byKey.get(key);
    if (!current || statement.uploadedAt > current.uploadedAt) byKey.set(key, statement);
  });
  return [...byKey.values()];
}
