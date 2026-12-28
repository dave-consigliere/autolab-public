export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Une colonne plus courte que la première, comme une courbe coupée, laisse des cases vides. */
export function downloadCsv(name: string, header: string[], columns: number[][]) {
  const rows = columns[0].map((_, i) => columns.map((c) => (i < c.length ? Number(c[i].toPrecision(10)) : "")).join(","));
  save(new Blob(["\ufeff" + header.map((h) => (/[",]/.test(h) ? `"${h.replaceAll('"', '""')}"` : h)).join(",") + "\n" + rows.join("\n") + "\n"], { type: "text/csv;charset=utf-8" }), name);
}

/** Exporte un graphique SVG en PNG, en figeant les couleurs du thème courant. */
export async function downloadPng(svg: SVGSVGElement, name: string, title: string) {
  const style = getComputedStyle(svg);
  const resolve = (s: string) => s.replace(/var\((--[\w-]+)\)/g, (_, v: string) => style.getPropertyValue(v).trim());
  const { width, height } = svg.getBoundingClientRect();
  const top = 28;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll("[data-cursor]").forEach((n) => n.remove());
  // Une image isolée n'a pas accès aux polices de la page.
  copy.setAttribute("font-family", "system-ui, sans-serif");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  const inner = resolve(new XMLSerializer().serializeToString(copy));
  const image = new Image();
  const url = URL.createObjectURL(new Blob([inner], { type: "image/svg+xml" }));
  image.src = url;
  await image.decode();
  const k = 3;
  const canvas = document.createElement("canvas");
  canvas.width = width * k;
  canvas.height = (height + top) * k;
  const g = canvas.getContext("2d")!;
  g.scale(k, k);
  g.fillStyle = style.getPropertyValue("--surface").trim();
  g.fillRect(0, 0, width, height + top);
  g.drawImage(image, 0, top, width, height);
  g.fillStyle = style.getPropertyValue("--ink").trim();
  g.font = "600 13px system-ui, sans-serif";
  g.fillText(title, 10, 19);
  URL.revokeObjectURL(url);
  canvas.toBlob((blob) => blob && save(blob, name), "image/png");
}
