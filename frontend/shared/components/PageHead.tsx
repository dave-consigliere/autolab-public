import { clsx } from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { FOCUS } from "./ui";

/** En-tête commun : le titre, une phrase, et à droite les actions de la page. */
export function PageHead({ title, text, back, children }: { title: string; text: string; back?: { href: string; name: string }; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-5">
      <div className="min-w-0">
        {back && <Link href={back.href} className={clsx("mb-1.5 inline-block rounded text-sm font-medium text-ink-2 hover:text-accent", FOCUS)}>← {back.name}</Link>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed break-words text-ink-2">{text}</p>
      </div>
      {children}
    </div>
  );
}
