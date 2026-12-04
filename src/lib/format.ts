const nf = new Intl.NumberFormat("en-US");

export function formatChips(n: number): string {
  return nf.format(n);
}

export function formatSigned(n: number): string {
  if (n > 0) return `+${formatChips(n)}`;
  return formatChips(n);
}
