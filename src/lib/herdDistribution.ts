export const heads = new Intl.NumberFormat("pt-BR");
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});

// Entradas já agrupadas pela origem. A geometria usa as frações exatas.
// Para a legenda, distribuir os décimos restantes pelas maiores sobras
// evita que o arredondamento independente resulte em 99,9% ou 100,1%.
export function herdDistribution(
  counts: readonly (readonly [string, number])[],
) {
  const total = counts.reduce((sum, [, count]) => sum + count, 0);
  let offset = 0;
  let remaining = total ? 1000 : 0;
  const segments = counts.map(([name, count]) => {
    const start = total ? (offset / total) * 100 : 0;
    const share = total ? (count / total) * 100 : 0;
    const tenths = total ? Math.floor((count * 1000) / total) : 0;
    const remainder = total ? (count * 1000) % total : 0;
    remaining -= tenths;
    offset += count;
    return { name, count, start, share, tenths, remainder };
  });
  const ranked = [...segments].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < remaining; i++) ranked[i].tenths++;
  return {
    total,
    segments: segments.map(({ name, count, start, share, tenths }) => ({
      name,
      count,
      start,
      share,
      percent: percent.format(tenths / 1000),
    })),
  };
}
export type HerdDistributionData = ReturnType<typeof herdDistribution>;
