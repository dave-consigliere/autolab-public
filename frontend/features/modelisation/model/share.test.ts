import { expect, it } from "vitest";
import { fromHash, isShared, toHash } from "./share";
import { TEMPLATES } from "./templates";

it.each(TEMPLATES)("$title : le lien redonne le même schéma", async ({ diagram }) => {
  const hash = await toHash(diagram);
  expect(isShared(hash)).toBe(true);
  expect(hash).toMatch(/^#schema=[\w-]+$/);
  expect(hash.length).toBeLessThan(1500);
  expect(await fromHash(hash)).toEqual(diagram);
});

it("refuse un lien abîmé", async () => {
  expect(await fromHash("#schema=abc")).toBeNull();
  expect(await fromHash("#schema=***")).toBeNull();
});
