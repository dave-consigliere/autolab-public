import { describe, expect, it } from "vitest";
import { readLabLink, settingOf } from "@/features/simulation-workspace/model/link";
import { fresh, labOf, readRigLink, rigLink } from "./link";
import { initial, RIGS } from "./rigs";

describe("liens des maquettes", () => {
  it.each(RIGS)("$id : le lien relit la même maquette", (rig) => {
    const base = initial(rig);
    const values = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v * 1.5]));
    const gains = { kp: 3, ki: 0.25, kd: 0, tf: 0.05 };
    expect(readRigLink(rigLink(rig, values, gains).split("/maquettes")[1])).toEqual({ rig, values, gains });
    expect(rigLink(rig, base, rig.gains)).toBe(`/maquettes#${rig.id}`);
  });

  it("ignore une valeur impossible et refuse une maquette inconnue", () => {
    expect(readRigLink("#pendule?m=-1&l=abc&tf=0&kp=1e999")).toEqual(fresh(RIGS[0]));
    expect(readRigLink("#grue?kp=1")).toBeNull();
    expect(readRigLink("")).toBeNull();
  });

  it.each(RIGS)("$id : le laboratoire reçoit les mêmes gains", (rig) => {
    const got = readLabLink(settingOf(labOf(fresh(rig))));
    expect(got?.form).toMatchObject({ loop: true, kp: rig.gains.kp, ki: rig.gains.ki, kd: rig.gains.kd });
  });
});
