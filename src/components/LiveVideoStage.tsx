import { useEffect } from 'react';
import type { LiveVideoStageProps } from './LiveVideoStage.types';

/**
 * Versão para celular nativo. O vídeo ao vivo usa o LiveKit no navegador (veja
 * LiveVideoStage.web.tsx). No app nativo é preciso um build próprio com
 * @livekit/react-native, então por enquanto avisamos que não há suporte.
 */
export function LiveVideoStage({ onStatus }: LiveVideoStageProps) {
  useEffect(() => {
    onStatus('unsupported', 'O vídeo da live funciona no navegador. No app nativo ele chega numa próxima etapa.');
  }, [onStatus]);
  return null;
}
