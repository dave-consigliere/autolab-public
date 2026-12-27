import { expect, it } from "vitest";
import { polesStability, routh } from "./index";
import { mul } from "./poly";

it("compte les mêmes pôles instables que le calcul des racines", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let unstable = 0;
  for (let k = 0; k < 300; k++) {
    let den = [1];
    for (let i = 0; i < 1 + Math.floor(rnd() * 4); i++) {
      den = mul(den, rnd() < 0.5 ? [1, rnd() * 4 - 1.2] : [1, rnd() * 4 - 1, 1 + rnd() * 9]);
    }
    const table = routh(den);
    if (!table) continue;
    expect(table.changes, den.join(" ")).toBe(polesStability(den).unstable);
    unstable += table.changes;
  }
  expect(unstable).toBeGreaterThan(50);
});

it("rend null quand un pivot est nul", () => {
  expect(routh([1, 0, 4])).toBeNull();
  expect(routh([1, 6, 8, 48])).toBeNull();
});
