export interface AxisScale {
  min: number;
  max: number;
  ticks: number[];
}

/**
 * Axis with round tick values (0, 250, 500 …) that always includes zero, so bar and line
 * heights can be compared honestly and no axis shows a negative revenue.
 */
export function niceScale(values: readonly number[], targetTicks = 5): AxisScale {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const rawStep = (high - low || 1) / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rawStep)!;

  const first = Math.floor(low / step);
  const last = Math.max(Math.ceil(high / step), first + 1); // Flat data still needs height.
  const ticks = Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toPrecision(12)),
  );
  return { min: ticks[0], max: ticks[ticks.length - 1], ticks };
}
