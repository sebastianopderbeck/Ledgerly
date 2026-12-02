import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { expandUploads } from "./zipFiles.js";

const zipOf = (entries: Record<string, string>): Buffer =>
  Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([name, text]) => [name, strToU8(text)]))));

describe("expandUploads", () => {
  it("se queda con los CSV del zip y descarta lo de macOS", () => {
    const data = zipOf({
      "Transaction_History_x/Fund_Account.csv": "a,b",
      "__MACOSX/Transaction_History_x/._Fund_Account.csv": "basura",
      ".DS_Store": "basura",
      "Transaction_History_x/notas.txt": "texto",
    });
    const result = expandUploads([{ name: "export.zip", data }]);
    expect(result.map((file) => file.name)).toEqual(["Fund_Account.csv"]);
    expect(result[0].data.toString()).toBe("a,b");
  });

  it("deja pasar un CSV suelto", () => {
    const data = Buffer.from("a,b");
    expect(expandUploads([{ name: "Fund_Account.csv", data }])).toEqual([{ name: "Fund_Account.csv", data }]);
  });
});
