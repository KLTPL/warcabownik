/** Medium-length date in the UI language, e.g. "29 Nov 2026". */
export function formatDate(iso: string, language: string): string {
  return new Date(iso).toLocaleDateString(language, { dateStyle: "medium" });
}
