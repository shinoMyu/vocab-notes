import fs from "node:fs";

export function parseArgs(argv) {
  const args = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (!token.startsWith("--")) continue;

    const key = token.slice(2);
    const value = argv[i + 1]?.startsWith("--") ? "true" : argv[i + 1];

    args[key] = value ?? "true";

    if (value !== undefined && !value.startsWith("--")) i += 1;
  }

  return args;
}

export function csvCell(value) {
  const text = String(value ?? "");

  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function writeCsv(filePath, header, rows) {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(","));

  fs.writeFileSync(filePath, "\uFEFF" + lines.join("\n") + "\n", "utf8");

  return filePath;
}
