/** What a value the source leaves out reads as. */
export const MISSING = '—'

/** An answer's heading, naming what was asked, on one line. */
export function heading(text: string): string {
  return `## ${oneLine(text)}`
}

/**
 * A Markdown table: the header, its rule, then a row per entry. A cell's pipe or line break would end its row early;
 * an empty cell is a value the source left out.
 */
export function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n')
}

/** One record: a `**Label:** value` line for each of its values, a missing one a dash. */
export function fields(pairs: [string, string][]): string {
  return pairs.map(([label, value]) => `**${label}:** ${orMissing(oneLine(value))}`).join('\n')
}

/** Text someone wrote, quoted line by line: theirs to read, never the answer's own headings or lines. */
export function quoted(text: string): string {
  if (text.trim() === '') return MISSING
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => (line.trim() === '' ? '>' : `> ${line}`))
    .join('\n')
}

/** A link to url, its parentheses and spaces encoded so they cannot end it early. */
export function link(url: string): string {
  return `[open](${url.replaceAll(' ', '%20').replaceAll('(', '%28').replaceAll(')', '%29')})`
}

/** An answer's last line: whose data it is, under what terms, and the day it was read. */
export function sourceLine(source: string, read: Date): string {
  return `_Source: ${source}, read ${read.toISOString().slice(0, 10)}._`
}

function cell(text: string): string {
  return orMissing(oneLine(text)).replaceAll('|', '\\|')
}

function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ').trim()
}

function orMissing(text: string): string {
  return text === '' ? MISSING : text
}
