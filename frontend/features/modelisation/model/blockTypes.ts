export type BlockKind =
  | 'step-input'
  | 'first-order'
  | 'second-order'
  | 'pid'
  | 'sum'
  | 'disturbance'
  | 'scope';

export type BlockPortDirection = 'in' | 'out';

export type BlockParamsByKind = {
  'step-input': {
    amplitude: number;
  };
  'first-order': {
    K: number;
    tau: number;
    duration: number;
  };
  'second-order': {
    K: number;
    zeta: number;
    omega_n: number;
    duration: number;
  };
  pid: {
    Kp: number;
    Ki: number;
    Kd: number;
    duration: number;
  };
  sum: Record<string, never>;
  disturbance: {
    amplitude: number;
    time: number;
  };
  scope: Record<string, never>;
};

export type BlockParams<K extends BlockKind = BlockKind> = BlockParamsByKind[K];

export type BlockDefinition<K extends BlockKind = BlockKind> = {
  kind: K;
  label: string;
  description: string;
  badge?: string;
  inputs: number;
  outputs: number;
  defaultParams: BlockParams<K>;
};

export type ModelingNodeData = {
  kind: BlockKind;
  label: string;
  description: string;
  badge?: string;
  params: BlockParams;
};

