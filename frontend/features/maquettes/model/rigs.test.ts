import { describe, expect, it } from "vitest";
import { tune } from "@/shared/lib/engine";
import reference from "./rigs.fixtures.json";
import { initial, pointOfNoReturn, Rig, RIGS, tuningRequest } from "./rigs";
import { BUMP, Command, effort, Machine, road, run, start, timeStep } from "./simulation";

const rigOf = (id: string) => RIGS.find((r) => r.id === id)!;
const order = (rig: Rig, more: Partial<Command> = {}): Command =>
  ({ values: initial(rig), pid: rig.gains, manual: 0, setpoint: rig.setpoint(initial(rig)).value / rig.output.factor, grab: null, ...more });
/** Joue la maquette image par image, comme à l'écran. */
const play = (rig: Rig, c: Command, seconds: number, m: Machine = start(rig, c.values, c.setpoint), each?: (m: Machine) => void) => {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) {
    m = run(rig, m, c, rig.speed / 60);
    each?.(m);
  }
  return m;
};

describe("physique comparée à scipy", () => {
  it.each(reference.map((r, i) => [`${i + 1}. ${r.id}`, r] as const))("%s", (_, r) => {
    const rig = rigOf(r.id);
    const [kp, ki, kd, tf] = r.gains ?? [0, 0, 0, 1];
    const c = order(rig, { pid: r.gains ? { kp, ki, kd, tf } : null, setpoint: r.setpoint });
    let m: Machine = { t: 0, x: r.start, integral: 0, filtered: r.setpoint - r.start[0], push: { until: 1e9, force: r.push }, bump: r.bump };
    const size = Math.max(...r.y.map(Math.abs));
    for (let k = 1; k < r.t.length; k++) {
      m = run(rig, m, c, r.t[k] - r.t[k - 1]);
      expect(Math.abs(rig.y(m.x) - r.y[k]), `t = ${r.t[k]} : ${rig.y(m.x)} au lieu de ${r.y[k]}`).toBeLessThan(2e-3 * size);
    }
  });
});

describe.each(RIGS.map((r) => [r.name, r] as const))("%s", (_, rig) => {
  it("rejoint la consigne de départ avec le réglage proposé", () => {
    const c = order(rig);
    const m = play(rig, c, 12);
    expect(Math.abs(rig.y(m.x) - c.setpoint)).toBeLessThan(0.02 * rig.typical(c.values));
  });

  it("revient après une poussée", () => {
    const c = order(rig);
    const at = { ...play(rig, c, 12) };
    const pushed = { ...at, push: { until: at.t + 0.25 * rig.speed, force: 0.35 * rig.hand(c.values).max } };
    let far = 0;
    const m = play(rig, c, 14, pushed, (x) => (far = Math.max(far, Math.abs(rig.y(x.x) - c.setpoint))));
    expect(far).toBeGreaterThan(0.02 * rig.typical(c.values));
    expect(Math.abs(rig.y(m.x) - c.setpoint)).toBeLessThan(0.03 * rig.typical(c.values));
  });

  it("reste finie pour toutes les grandeurs des curseurs, main comprise", () => {
    for (const end of ["min", "max"] as const) {
      const values = Object.fromEntries([...rig.system.quantities, rig.actuator].map((x) => [x.key, x[end]]));
      const c = order(rig, { values, grab: 1 });
      const m = play(rig, c, 1);
      expect([...m.x, m.integral].every(Number.isFinite)).toBe(true);
      expect(timeStep(rig, c)).toBeGreaterThan(0);
    }
  });

  it("accepte un réglage automatique", () => {
    const found = tune(tuningRequest(rig, initial(rig)));
    expect(found).not.toBeNull();
    const c = order(rig, { pid: found!.pid });
    expect(Math.abs(rig.y(play(rig, c, 20).x) - c.setpoint)).toBeLessThan(0.05 * rig.typical(c.values));
  });
});

describe("comportements attendus", () => {
  it("le pendule tombe au-delà de l’angle où le couple ne suffit plus, et pas en deçà", () => {
    const rig = rigOf("pendule");
    const c = order(rig);
    const limit = pointOfNoReturn(c.values)!;
    const drop = (angle: number) => play(rig, c, 6, { ...start(rig, c.values, 0), x: [angle, 0], filtered: -angle }).x[0];
    expect(Math.abs(drop(limit - 0.05))).toBeLessThan(0.02);
    expect(drop(limit + 0.05)).toBeCloseTo(Math.PI / 2, 2);
    expect(pointOfNoReturn({ ...c.values, umax: 2 })).toBeNull();
  });

  it("sans intégrale, le moteur retenu garde un écart ; avec, il l’annule", () => {
    const rig = rigOf("moteur");
    const held = (ki: number) => {
      const c = order(rig, { pid: { ...rig.gains, ki } });
      return Math.abs(rig.y(play(rig, c, 15, { ...start(rig, c.values, c.setpoint), push: { until: 1e9, force: -0.2 } }).x) - c.setpoint);
    };
    expect(held(0)).toBeCloseTo(0.25, 2);
    expect(held(10)).toBeLessThan(1e-3);
  });

  it("la cuve ne déborde pas et ne se vide pas sous zéro", () => {
    const rig = rigOf("cuve");
    for (const [manual, level] of [[10, 2], [-5, 0]]) expect(rig.y(play(rig, order(rig, { pid: null, manual }), 60).x)).toBeCloseTo(level, 1);
  });

  it("le régulateur absorbe mieux la bosse que la suspension seule", () => {
    const rig = rigOf("suspension");
    const worst = (pid: Command["pid"]) => {
      const c = order(rig, { pid });
      let far = 0;
      play(rig, c, 3, { ...start(rig, c.values, 0), x: [0, 0], filtered: 0, bump: 0.2 }, (m) => (far = Math.max(far, Math.abs(m.x[0]))));
      return far;
    };
    expect(worst(rig.gains)).toBeLessThan(0.6 * worst(null));
  });

  it("la bosse commence et finit au niveau du sol", () => {
    expect(road(0)).toEqual([0, 0]);
    expect(road(BUMP.length / 2)[0]).toBeCloseTo(BUMP.height, 9);
    expect(road(BUMP.length)).toEqual([0, 0]);
  });

  it("la main tire vers le point visé, sans dépasser sa force", () => {
    const rig = rigOf("moteur");
    const m = start(rig, initial(rig), 0);
    expect(effort(rig, m, order(rig, { grab: 100 }))).toBeCloseTo(rig.hand(initial(rig)).max, 9);
    expect(effort(rig, m, order(rig, { grab: -0.1 }))).toBeLessThan(0);
    expect(effort(rig, m, order(rig))).toBe(0);
  });
});
