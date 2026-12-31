/** Reads rows pasted from Excel / Sheets (tabs) or a CSV file (commas or semicolons, quoted text allowed). */
export function parseTable(text: string): Record<string, string>[] {
  const first = text.split('\n')[0];
  const sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { rows[rows.length - 1].push(cell); cell = ''; }
    else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows[rows.length - 1].push(cell);
  const [head, ...body] = rows;
  const keys = head.map((h) => h.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, '_'));
  return body.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}
const realDate = (s: string) => { const d = new Date(`${s}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(+d) && d.toISOString().startsWith(s); };
export function checkRows(rows: Record<string, string>[]): string[] {
  const out: string[] = [], seen = new Set<string>();
  rows.forEach((r, i) => {
    const at = `Row ${i + 2}: `;
    if (!/^\d+$/.test(r.number ?? '')) out.push(at + 'the tree number is missing.');
    else if (seen.has(r.number)) out.push(at + `tree ${r.number} appears twice.`);
    seen.add(r.number);
    for (const k of ['adopted_on', 'term_ends_on', 'planted_on']) if (r[k] && !realDate(r[k])) out.push(at + `${k} must look like 2026-11-20.`);
    for (const k of ['buyer_email', 'recipient_email']) if (r[k] && !/^\S+@\S+\.\S+$/.test(r[k])) out.push(at + `${k} is not an email.`);
    if (!r.buyer_email && !r.recipient_email) out.push(at + 'no email.');
    if (!r.term_ends_on) out.push(at + 'term_ends_on is missing.');
  });
  return out;
}
