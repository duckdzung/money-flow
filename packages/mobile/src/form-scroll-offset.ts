export function focusScrollOffset({
  top,
  height,
  viewportHeight,
  offset,
}: {
  top: number;
  height: number;
  viewportHeight: number;
  offset: number;
}): number {
  const margin = 10;
  const start = Math.max(0, top - margin);
  const end = top + height + margin;
  if (offset > start || height + 2 * margin > viewportHeight) return start;
  return Math.max(offset, end - viewportHeight);
}
