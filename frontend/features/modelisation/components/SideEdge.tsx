import { BaseEdge, EdgeProps, getSmoothStepPath, Position } from "@xyflow/react";

const STUB = 22;

/**
 * Liaison vers le bas ou le haut d'un sommateur. Un retour passe sous (ou sur) les blocs,
 * d'autant plus loin qu'il est long, pour que deux boucles imbriquées ne se confondent pas.
 */
export function SideEdge(props: EdgeProps) {
  const { sourceX, sourceY, targetX, targetY, targetPosition, markerEnd, style } = props;
  let path: string;
  if (sourceX > targetX) {
    const side = targetPosition === Position.Top ? -1 : 1;
    const outer = side > 0 ? Math.max(sourceY + 38, targetY) : Math.min(sourceY - 38, targetY);
    const y = outer + side * (18 + (sourceX - targetX) * 0.035);
    const r = 8;
    path = `M${sourceX} ${sourceY}H${sourceX + STUB - r}q${r} 0 ${r} ${side * r}V${y - side * r}q0 ${side * r} ${-r} ${side * r}`
      + `H${targetX + r}q${-r} 0 ${-r} ${-side * r}V${targetY}`;
  } else {
    [path] = getSmoothStepPath(props);
  }
  return <BaseEdge path={path} markerEnd={markerEnd} style={style} />;
}
