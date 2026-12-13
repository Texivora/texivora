/**
 * The number a number input holds, or undefined while it is half-typed or
 * outside the input's own min and max.
 */
export function inputNumber(input: HTMLInputElement) {
  const value = input.valueAsNumber;
  const min = input.min === '' ? -Infinity : Number(input.min);
  const max = input.max === '' ? Infinity : Number(input.max);

  return Number.isFinite(value) && value >= min && value <= max
    ? value
    : undefined;
}
