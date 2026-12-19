export type LiveStageStatus = 'connecting' | 'live' | 'error' | 'unsupported';

export interface LiveVideoStageProps {
  liveId: string;
  /** Muda quando a permissão de transmitir muda (ex.: virou convidado), para reconectar com o novo acesso. */
  refreshKey?: number;
  micEnabled: boolean;
  cameraEnabled: boolean;
  /** Câmera usada ao transmitir: frontal ou traseira. */
  facing: 'front' | 'back';
  onStatus: (status: LiveStageStatus, detail?: string, canPublish?: boolean) => void;
}
