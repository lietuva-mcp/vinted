/** A Markdown answer's table rows, each as its cells, without the header and its rule. */
export function tableRows(text: string): string[][] {
  return text
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .slice(2)
    .map((line) =>
      line
        .slice(2, -2)
        .split(/(?<!\\) \| /)
        .map((cell) => cell.trim()),
    )
}

/** The value of a record's `**Label:** value` line, or undefined where it has none. */
export function fieldOf(text: string, label: string): string | undefined {
  const prefix = `**${label}:** `
  return text
    .split('\n')
    .find((line) => line.startsWith(prefix))
    ?.slice(prefix.length)
}

/** text with its source line's date as DATE, so an answer can be compared on any day. */
export function withoutDate(text: string): string {
  return text.replace(/read \d{4}-\d{2}-\d{2}\._$/, 'read DATE._')
}
