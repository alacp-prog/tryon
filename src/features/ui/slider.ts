/** Value of a horizontal slider for a touch at `x` on a track of `width` pixels. */
export function sliderValueAt(
  x: number,
  width: number,
  min: number,
  max: number,
  step = 1
): number {
  if (width <= 0 || max <= min) return min;
  const ratio = Math.min(Math.max(x / width, 0), 1);
  const raw = min + ratio * (max - min);
  const stepped = Math.round((raw - min) / step) * step + min;
  return Math.min(Math.max(stepped, min), max);
}

/** Position (0..1) of `value` on the track, for drawing the thumb. */
export function sliderRatio(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return Math.min(Math.max((value - min) / (max - min), 0), 1);
}
