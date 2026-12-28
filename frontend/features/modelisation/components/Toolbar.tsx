"use client";

import { clsx } from "clsx";
import { Icon, IconName } from "@/shared/components/Icon";
import { Menu, MenuItem } from "@/shared/components/Menu";
import { TOOL, TOOLBAR } from "@/shared/components/ui";
import type { ModelingActions } from "../hooks/useModelingWorkspace";
import { ADVANCED_TEMPLATES, TEMPLATES } from "../model/templates";

const HELP: [string, string][] = [
  ["Poser", "Glissez un bloc sur le canevas, ou cliquez dessus pour l'ajouter à la suite du bloc choisi. Un double-clic dans le vide ouvre aussi la liste."],
  ["Relier", "Tirez depuis le point de sortie d'un bloc et lâchez n'importe où sur le suivant. Dans le vide, la liste des blocs s'ouvre. Vous pouvez aussi cliquer le point, puis le bloc."],
  ["Insérer", "Lâchez un bloc sur une liaison : il s'y place tout seul."],
  ["Boucler", "Ramenez la sortie sur un sommateur : l'entrée « − » est choisie pour vous. Un clic sur un signe le change."],
  ["Regrouper", "Choisissez plusieurs blocs, puis Regrouper (Ctrl+G) : ils entrent dans un sous-système, déjà relié. Un double-clic l'ouvre."],
  ["Comparer", "« Garder » fige la courbe en pointillés. Changez un réglage : l'ancienne et la nouvelle se superposent."],
  ["Tourner", "Le bouton ↻ du bloc ou la touche R donne un quart de tour. Les quatre flèches des réglages choisissent le sens."],
  ["Supprimer", "Corbeille près du bloc, croix sur la liaison, ou touche Suppr."],
  ["Revenir", "Ctrl+Z annule, Ctrl+Y rétablit, Ctrl+D duplique. Le cadre en pointillés de la barre, ou Maj et glisser, entoure plusieurs blocs."],
];

export function Toolbar({ actions, canUndo, canRedo, canRemove, picking, onPicking, onSave, onOpen, onShare }: {
  actions: ModelingActions;
  canUndo: boolean;
  canRedo: boolean;
  canRemove: boolean;
  picking: boolean;
  onPicking: (on: boolean) => void;
  onSave: () => void;
  onOpen: () => void;
  onShare: () => void;
}) {
  const tool = (icon: IconName, label: string, onClick: () => void, enabled = true, className?: string) => (
    <button type="button" aria-label={label} title={label} disabled={!enabled} onClick={onClick} className={clsx(TOOL, className)}><Icon name={icon} className="h-[18px] w-[18px]" /></button>
  );
  return (
    <div className={clsx(TOOLBAR, "absolute top-3 left-3 z-20 shadow-float")}>
      <Menu label="Fichier" icon="file" compact width="w-64">
        {(close) => ([
          ["Nouveau schéma", "Un canevas vide.", () => actions.open({ nodes: [], edges: [], duration: null })],
          ["Copier le lien", "Le schéma entier tient dans le lien, à envoyer à un camarade.", onShare],
          ["Enregistrer", "Un fichier à garder ou à rendre.", onSave],
          ["Ouvrir un fichier", "Un schéma enregistré plus tôt.", onOpen],
        ] as const).map(([title, text, run]) => (
          <MenuItem key={title} title={title} text={text} onClick={() => {
            run();
            close();
          }} />
        ))}
      </Menu>
      <Menu label="Modèles" icon="examples" compact>
        {(close) => (
          <>
            {([["Boucles linéaires", TEMPLATES], ["Non linéaire, logique, sous-systèmes", ADVANCED_TEMPLATES]] as const).map(([heading, list]) => (
              <div key={heading} role="group" aria-label={heading}>
                <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-ink-2">{heading}</p>
                {list.map((t) => (
                  <MenuItem key={t.title} title={t.title} text={t.text} onClick={() => {
                    actions.open(t.diagram);
                    close();
                  }} />
                ))}
              </div>
            ))}
          </>
        )}
      </Menu>
      {tool("undo", "Annuler (Ctrl+Z)", actions.undo, canUndo)}
      {tool("redo", "Rétablir (Ctrl+Y)", actions.redo, canRedo)}
      {tool("tidy", "Ranger le schéma", actions.tidy)}
      <button type="button" aria-label="Entourer des blocs" title="Entourer des blocs" aria-pressed={picking} onClick={() => onPicking(!picking)}
        className={clsx(TOOL, picking && "bg-accent-soft text-accent")}><Icon name="select" className="h-[18px] w-[18px]" /></button>
      {tool("trash", "Supprimer la sélection (Suppr)", actions.removeSelected, canRemove, "hover:!bg-bad/10 hover:!text-bad")}
      <Menu label="Aide" icon="help" compact width="w-[22rem]">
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
