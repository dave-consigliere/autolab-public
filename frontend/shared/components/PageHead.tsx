import { clsx } from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { FOCUS } from "./ui";

/** En-tête commun : le titre, une phrase, et à droite les actions de la page. */
export function PageHead({ title, text, back, children }: { title: string; text: string; back?: { href: string; name: string }; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-6">
      <div className="min-w-0">
        {back && <Link href={back.href} className={clsx("tap mb-2 inline-flex items-center gap-1.5 rounded text-sm font-medium text-ink-2 hover:text-accent", FOCUS)}><Icon name="back" className="h-4 w-4" />{back.name}</Link>}
        <h1 className="title text-[1.85rem] leading-[1.1] lg:text-[2.5rem]">{title}</h1>
        <p className="mt-1.5 max-w-3xl text-[15px] leading-relaxed break-words text-ink-2">{text}</p>
      </div>
      {children}
    </div>
  );
}
