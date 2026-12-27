import { BaseEdge, EdgeProps, getSmoothStepPath, Position } from "@xyflow/react";
import { clsx } from "clsx";
import { useEditor } from "./EditorContext";

const STUB = 24;
const RADIUS = 12;

/**
 * Tracé d'une liaison et milieu où poser son bouton. Un retour vers un sommateur passe sous (ou sur) les blocs,
 * d'autant plus loin qu'il est long, pour que deux boucles imbriquées ne se confondent pas.
 */
function route(p: EdgeProps): [path: string, x: number, y: number] {
  const { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition } = p;
  const vertical = targetPosition === Position.Top || targetPosition === Position.Bottom;
  if (vertical && sourcePosition === Position.Right && sourceX > targetX) {
    const side = targetPosition === Position.Top ? -1 : 1;
    const outer = side > 0 ? Math.max(sourceY + 40, targetY) : Math.min(sourceY - 40, targetY);
    const y = outer + side * (24 + (sourceX - targetX) * 0.035);
    const [r, h, v] = [RADIUS, sourceX + STUB, side * RADIUS];
    return [
      `M${sourceX} ${sourceY}H${h - r}q${r} 0 ${r} ${v}V${y - v}q0 ${v} ${-r} ${v}H${targetX + r}q${-r} 0 ${-r} ${-v}V${targetY}`,
      (h + targetX) / 2, y,
    ];
  }
  const [path, x, y] = getSmoothStepPath({ ...p, borderRadius: RADIUS, offset: STUB });
  return [path, x, y];
}

export function WireEdge(props: EdgeProps) {
  const { actions, dropEdge, focus } = useEditor();
  const [path, x, y] = route(props);
  return (
    <g className={clsx("wire", props.selected && "wire-selected", dropEdge === props.id && "wire-drop")}>
      <BaseEdge path={path} markerEnd={props.markerEnd} interactionWidth={28} />
      {focus !== null && (props.source === focus || props.target === focus) && <path d={path} className="wire-flow" />}
      <g role="button" aria-label="Supprimer la liaison" className="wire-remove" transform={`translate(${x} ${y})`}
        onClick={(e) => {
          e.stopPropagation();
          actions.removeEdge(props.id);
        }}>
        <title>Supprimer la liaison</title>
        <circle r={11} />
        <path d="M-4-4l8 8M4-4l-8 8" />
      </g>
    </g>
  );
}
