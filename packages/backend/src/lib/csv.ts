export function csv(rows: (string | number | null | undefined)[][]) {
  return rows.map((row) => row.map((cell) => {
    const value = cell == null ? "" : String(cell);
    const safe = typeof cell === "string" && /^[=+@\t\r-]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(",")).join("\n");
}
