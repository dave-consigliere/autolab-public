import { expect, it } from "vitest";
import { SYSTEMS } from "./systems";
import { sparks } from "./sparks";
import { TPS } from "./tps";

it("chaque TP et chaque système a sa courbe", () => {
  const all = sparks();
  for (const { id } of [...TPS, ...SYSTEMS]) expect(all[id], id).toMatch(/^M0\.0 [\d.]+(L[\d.]+ [\d.]+){20,}$/);
});
