import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv.js";

describe("parseCsv", () => {
  it("ignora el BOM, acepta CRLF y respeta las comas entre comillas", () => {
    expect(parseCsv('﻿a,b\r\n1,"x, y"\r\n')).toEqual([
      ["a", "b"],
      ["1", "x, y"],
    ]);
  });

  it("desescapa las comillas dobles", () => {
    expect(parseCsv('a\n"di ""hola"""')).toEqual([["a"], ['di "hola"']]);
  });

  it("deja un salto de línea entre comillas dentro de la celda", () => {
    expect(parseCsv('a,b\n1,"linea 1\nlinea 2"\n')).toEqual([
      ["a", "b"],
      ["1", "linea 1\nlinea 2"],
    ]);
  });

  it("no genera fila por una línea vacía al final", () => {
    expect(parseCsv("a,b\n1,2\n\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("lee la última fila sin salto de línea final", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});
