"use client";

import { clsx } from "clsx";
import { Icon, IconName } from "@/shared/components/Icon";
import { Menu, MenuItem } from "@/shared/components/Menu";
import { TOOL, TOOLBAR } from "@/shared/components/ui";
import type { ModelingActions } from "../hooks/useModelingWorkspace";
import { TEMPLATES } from "../model/templates";

const HELP: [string, string][] = [
  ["Poser", "Glissez un bloc sur le canevas, ou cliquez dessus pour l'ajouter à la suite du bloc choisi. Un double-clic dans le vide ouvre aussi la liste."],
  ["Relier", "Tirez depuis le point de sortie d'un bloc et lâchez n'importe où sur le suivant. Dans le vide, la liste des blocs s'ouvre. Vous pouvez aussi cliquer le point, puis le bloc."],
  ["Insérer", "Lâchez un bloc sur une liaison : il s'y place tout seul."],
  ["Boucler", "Ramenez la sortie sur un sommateur : l'entrée « − » est choisie pour vous. Un clic sur un signe le change."],
  ["Supprimer", "Corbeille au-dessus du bloc, croix sur la liaison, ou touche Suppr."],
  ["Revenir", "Ctrl+Z annule, Ctrl+Y rétablit, Ctrl+D duplique, Maj et glisser sélectionne une zone."],
];

export function Toolbar({ actions, canUndo, canRedo, canRemove }: { actions: ModelingActions; canUndo: boolean; canRedo: boolean; canRemove: boolean }) {
  const tool = (icon: IconName, label: string, onClick: () => void, enabled = true, className?: string) => (
    <button type="button" aria-label={label} title={label} disabled={!enabled} onClick={onClick} className={clsx(TOOL, className)}><Icon name={icon} className="h-[18px] w-[18px]" /></button>
  );
  return (
    <div className={clsx(TOOLBAR, "absolute top-3 left-3 z-20 shadow-sm")}>
      <Menu label="Modèles" icon="examples" compact>
        {(close) => (
          <>
            {TEMPLATES.map((t) => (
              <MenuItem key={t.title} title={t.title} text={t.text} onClick={() => {
                actions.open(t.diagram);
                close();
              }} />
            ))}
            <div className="my-1 border-t border-line" />
            <MenuItem title="Schéma vide" onClick={() => {
              actions.open({ nodes: [], edges: [], duration: null });
              close();
            }} />
          </>
        )}
      </Menu>
      {tool("undo", "Annuler (Ctrl+Z)", actions.undo, canUndo)}
      {tool("redo", "Rétablir (Ctrl+Y)", actions.redo, canRedo)}
      {tool("tidy", "Ranger le schéma", actions.tidy)}
      {tool("trash", "Supprimer la sélection (Suppr)", actions.removeSelected, canRemove, "hover:!text-bad")}
      <Menu label="Aide" icon="help" compact width="w-80">
        {() => (
          <dl className="grid gap-2.5 p-2.5 text-sm">
            {HELP.map(([title, text]) => (
              <div key={title}><dt className="font-semibold">{title}</dt><dd className="text-xs leading-relaxed text-ink-2">{text}</dd></div>
            ))}
          </dl>
        )}
      </Menu>
    </div>
  );
}
