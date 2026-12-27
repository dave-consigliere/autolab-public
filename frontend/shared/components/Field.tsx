"use client";

import type { CSSProperties } from "react";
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
  const [low, high] = [Math.min(min, value), Math.max(max, value)];
  return (
    <div>
      <NumberInput {...input} />
      {slider && (
        <input
          type="range" aria-label={label} min={low} max={high} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{ "--fill": `${((value - low) / (high - low)) * 100}%` } as CSSProperties}
          className="mt-1 h-5 w-full cursor-pointer"
        />
      )}
    </div>
  );
}
