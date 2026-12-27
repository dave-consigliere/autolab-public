import { readDiagram, SavedDiagram } from "./templates";

const PREFIX = "#schema=";
/** Un schéma de 200 blocs reste bien en dessous ; un lien piégé ne remplit pas la mémoire. */
const MAX_BYTES = 500_000;

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("Schéma trop grand.");
    }
    chunks.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** Le schéma entier tient dans la partie « # » du lien : rien n'est envoyé à un serveur. */
export async function toHash(d: SavedDiagram): Promise<string> {
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream("deflate-raw"));
  const text = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  return PREFIX + btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const isShared = (hash: string) => hash.startsWith(PREFIX);

export async function fromHash(hash: string): Promise<SavedDiagram | null> {
  try {
    const text = atob(hash.slice(PREFIX.length).replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = await pipe(Uint8Array.from(text, (c) => c.charCodeAt(0)), new DecompressionStream("deflate-raw"));
    return readDiagram(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
