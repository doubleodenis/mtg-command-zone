/** Short format names for badges and stat rows ("FFA", not "Free For All") */
const FORMAT_SHORT: Record<string, string> = {
  "1v1": "1v1",
  "2v2": "2v2",
  "3v3": "3v3",
  "2hd": "2HD",
  ffa: "FFA",
  pentagram: "Pentagram",
};

export function formatShort(slug: string, name: string): string {
  return FORMAT_SHORT[slug] ?? name;
}
