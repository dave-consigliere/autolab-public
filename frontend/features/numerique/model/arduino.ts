import type { Pid, Sampling, Saturation } from "@/shared/lib/engine";

/** Un nombre écrit pour le C++, toujours avec un point décimal. */
function literal(v: number): string {
  const text = String(Number(v.toPrecision(7)));
  return /[.e]/.test(text) ? text : `${text}.0`;
}

const METHOD = { tustin: "Tustin", backward: "Euler arriere", forward: "Euler avant" };

/** Programme Arduino complet du PID réglé. Seules la mesure et la sortie sont à adapter à la carte. */
export function arduinoCode({ kp, ki, kd, tf }: Pid, { period, method, late }: Sampling, saturation: Saturation | null): string {
  const lo = saturation?.min ?? 0;
  const hi = saturation?.max ?? 5;
  const micros = Math.round(period * 1e6);
  const both = lo < 0;
  const integral = {
    tustin: "KI * TE * (erreur + erreurAvant) / 2",
    backward: "KI * TE * erreur",
    forward: "KI * TE * erreurAvant",
  }[method];
  const derivative = {
    tustin: "((2 * TF - TE) * derivee + 2 * KD * (erreur - erreurAvant)) / (2 * TF + TE)",
    backward: "(TF * derivee + KD * (erreur - erreurAvant)) / (TF + TE)",
    forward: "(1 - TE / TF) * derivee + KD / TF * (erreur - erreurAvant)",
  }[method];
  const guarded = ki !== 0 && (saturation?.antiWindup ?? true);
  // Une ligne au plus toutes les 20 ms, pour ne pas ralentir la boucle.
  const every = Math.max(1, Math.ceil(0.02 / period - 1e-9));
  const sum = (i: string) => ["KP * erreur", ...(ki !== 0 ? [i] : []), ...(kd !== 0 ? ["derivee"] : [])].join(" + ");
  const lines = [
    "// PID numerique prepare avec AutoLab Pro",
    `// Methode : ${METHOD[method]}`,
    "",
    `const float KP = ${literal(kp)};`,
    ...(ki !== 0 ? [`const float KI = ${literal(ki)};`] : []),
    ...(kd !== 0 ? [`const float KD = ${literal(kd)};`, `const float TF = ${literal(tf)};  // filtre de la derivee, en secondes`] : []),
    `const unsigned long TE_US = ${micros};  // periode, en microsecondes`,
    ...(ki !== 0 || kd !== 0 ? ["const float TE = TE_US / 1000000.0;"] : []),
    `const float U_MIN = ${literal(lo)};${saturation ? "" : "  // limites de la commande : a adapter"}`,
    `const float U_MAX = ${literal(hi)};`,
    "",
    "// A adapter a votre carte.",
    "const int BROCHE_MESURE = A0;",
    "const int BROCHE_COMMANDE = 9;",
    ...(both ? ["const int BROCHE_SENS = 8;"] : []),
    "",
    "float consigne = 1.0;",
    "float commande = 0;",
    ...(ki !== 0 ? ["float integrale = 0;"] : []),
    ...(kd !== 0 ? ["float derivee = 0;"] : []),
    ...(kd !== 0 || (ki !== 0 && method !== "backward") ? ["float erreurAvant = 0;"] : []),
    "unsigned long prochaine;",
    ...(every > 1 ? ["int tour = 0;"] : []),
    "",
    "// Rend la mesure dans l'unite de la consigne.",
    "float mesurer() {",
    "  return analogRead(BROCHE_MESURE) * 5.0 / 1023.0;",
    "}",
    "",
    "// Envoie la commande a l'actionneur.",
    "void appliquer(float u) {",
    ...(both
      ? ["  digitalWrite(BROCHE_SENS, u >= 0 ? HIGH : LOW);", "  analogWrite(BROCHE_COMMANDE, (int)(255 * fabs(u) / max(U_MAX, -U_MIN)));"]
      : ["  analogWrite(BROCHE_COMMANDE, (int)(255 * u / U_MAX));"]),
    "}",
    "",
    "float calculer(float mesure) {",
    "  float erreur = consigne - mesure;",
    ...(kd !== 0 ? [`  derivee = ${derivative};`] : []),
    ...(ki !== 0 ? [`  float integraleNouvelle = integrale + ${integral};`] : []),
    `  float u = ${sum("integraleNouvelle")};`,
    ...(guarded
      ? [
        "  // L'integrale s'arrete quand la commande est deja au maximum.",
        "  bool bloquee = (u > U_MAX && KI * erreur > 0) || (u < U_MIN && KI * erreur < 0);",
        "  if (!bloquee) integrale = integraleNouvelle;",
        `  u = ${sum("integrale")};`,
      ]
      : ki !== 0 ? ["  integrale = integraleNouvelle;"] : []),
    ...(kd !== 0 || (ki !== 0 && method !== "backward") ? ["  erreurAvant = erreur;"] : []),
    "  return constrain(u, U_MIN, U_MAX);",
    "}",
    "",
    "void setup() {",
    "  pinMode(BROCHE_COMMANDE, OUTPUT);",
    ...(both ? ["  pinMode(BROCHE_SENS, OUTPUT);"] : []),
    "  Serial.begin(115200);",
    "  Serial.println(\"Temps (ms);Commande;Mesure\");",
    "  prochaine = micros();",
    "}",
    "",
    "void loop() {",
    "  if ((long)(micros() - prochaine) < 0) return;",
    "  prochaine += TE_US;",
    "",
    ...(late ? ["  appliquer(commande);  // calculee a la mesure precedente"] : []),
    "  float mesure = mesurer();",
    "  commande = calculer(mesure);",
    ...(late ? [] : ["  appliquer(commande);"]),
    "",
    "  // Ces lignes se collent dans la page Mesures d'AutoLab Pro.",
    ...(every > 1 ? [`  if (++tour < ${every}) return;`, "  tour = 0;"] : []),
    "  Serial.print(millis());",
    "  Serial.print(';');",
    "  Serial.print(commande, 3);",
    "  Serial.print(';');",
    "  Serial.println(mesure, 3);",
    "}",
  ];
  return lines.join("\n") + "\n";
}
