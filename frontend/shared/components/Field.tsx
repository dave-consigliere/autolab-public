"use client";

import { NumberInput, NumberInputProps } from "./NumberInput";

interface Props extends NumberInputProps {
  min: number;
  max: number;
  step: number;
  slider?: boolean;
}

/** Saisie libre, doublée d'un curseur entre min et max. */
export default function Field({ min, max, step, slider = true, ...input }: Props) {
  const { label, value, onChange } = input;
  return (
    <div>
      <NumberInput {...input} />
      {slider && (
        <input
          type="range" aria-label={label} min={Math.min(min, value)} max={Math.max(max, value)} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="mt-1 h-5 w-full cursor-pointer accent-accent"
        />
      )}
    </div>
  );
}
