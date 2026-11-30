type Cell = string | number | null;

function csvCell(value: Cell): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);

  // Teks yang diawali =, +, -, atau @ dibaca Excel sebagai rumus. Tanda petik
  // di depan membuatnya tetap dibaca sebagai teks.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Respons unduhan CSV. Diawali BOM supaya Excel membaca huruf dengan benar. */
export function csvResponse(filename: string, rows: Cell[][]): Response {
  const body = `﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
