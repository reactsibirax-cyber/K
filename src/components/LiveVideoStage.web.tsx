import { Room, RoomEvent, Track, type RemoteTrack, type RemoteTrackPublication, type Participant } from 'livekit-client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { liveRoomService } from '@/src/services/liveRoomService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';
import type { LiveVideoStageProps } from './LiveVideoStage.types';

/** Vídeo da live no navegador, com LiveKit: o anfitrião e os convidados transmitem, o resto assiste. */
export function LiveVideoStage({ liveId, refreshKey = 0, micEnabled, cameraEnabled, facing, onStatus }: LiveVideoStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const roomRef = useRef<Room | null>(null);
  const canPublishRef = useRef(false);
  const hostIdRef = useRef<string>('');
  const latest = useRef({ micEnabled, cameraEnabled, facing, onStatus });
  latest.current = { micEnabled, cameraEnabled, facing, onStatus };
  const [audioBlocked, setAudioBlocked] = useState(false);

  // Posiciona os vídeos: o anfitrião ocupa a tela toda; convidados ficam em miniaturas à direita.
  const layoutTiles = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    let slot = 0;
    container.querySelectorAll<HTMLElement>('[data-tile]').forEach((tile) => {
      const isHostTile = tile.dataset.identity === hostIdRef.current;
      Object.assign(tile.style, {
        position: 'absolute',
        objectFit: 'cover',
        background: '#000',
      });
      if (isHostTile) {
        Object.assign(tile.style, { inset: '0', width: '100%', height: '100%', borderRadius: '0', zIndex: '0', border: 'none' });
      } else {
        Object.assign(tile.style, {
          inset: 'auto',
          right: '12px',
          top: `${150 + slot * 148}px`,
          width: '96px',
          height: '132px',
          borderRadius: '14px',
          zIndex: '2',
          border: '2px solid #A855F7',
          boxShadow: '0 0 14px rgba(160,32,240,0.55)',
        });
        slot += 1;
      }
    });
  }, []);

  const attachTrack = useCallback((track: Track, participant: Participant) => {
    const container = containerRef.current;
    if (!container) return;
    const element = track.attach();
    if (track.kind === Track.Kind.Video) {
      element.setAttribute('data-tile', 'true');
      element.setAttribute('data-identity', participant.identity);
      element.setAttribute('data-track', track.sid ?? '');
      (element as HTMLVideoElement).playsInline = true;
      if (participant.isLocal && latest.current.facing === 'front') element.style.transform = 'scaleX(-1)';
    } else {
      element.style.display = 'none';
      element.setAttribute('data-audio', participant.identity);
    }
    container.appendChild(element);
    layoutTiles();
  }, [layoutTiles]);

  const detachTrack = useCallback((track: Track) => {
    track.detach().forEach((element) => element.remove());
    layoutTiles();
  }, [layoutTiles]);

  useEffect(() => {
    let cancelled = false;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    latest.current.onStatus('connecting');

    const handleSubscribed = (track: RemoteTrack, _publication: RemoteTrackPublication, participant: Participant) => attachTrack(track, participant);
    room
      .on(RoomEvent.TrackSubscribed, handleSubscribed)
      .on(RoomEvent.TrackUnsubscribed, (track) => detachTrack(track))
      .on(RoomEvent.LocalTrackPublished, (publication, participant) => {
        if (publication.track && publication.track.kind === Track.Kind.Video) attachTrack(publication.track, participant);
      })
      .on(RoomEvent.LocalTrackUnpublished, (publication) => {
        if (publication.track) detachTrack(publication.track);
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => setAudioBlocked(!room.canPlaybackAudio))
      .on(RoomEvent.Disconnected, () => {
        if (!cancelled) latest.current.onStatus('error', 'A conexão com a live foi encerrada.');
      });

    (async () => {
      try {
        const access = await liveRoomService.getAccess(liveId);
        if (cancelled) return;
        canPublishRef.current = access.canPublish;
        hostIdRef.current = access.hostId;
        await room.connect(access.url, access.token);
        if (cancelled) return;
        // Tracks já publicadas por quem estava na sala antes de você entrar.
        room.remoteParticipants.forEach((participant) => {
          participant.trackPublications.forEach((publication) => {
            if (publication.isSubscribed && publication.track) attachTrack(publication.track, participant);
          });
        });
        if (access.canPublish) {
          const { micEnabled: mic, cameraEnabled: cam, facing: face } = latest.current;
          await room.localParticipant.setCameraEnabled(cam, { facingMode: face === 'front' ? 'user' : 'environment' });
          await room.localParticipant.setMicrophoneEnabled(mic);
        }
        setAudioBlocked(!room.canPlaybackAudio);
        latest.current.onStatus('live', undefined, access.canPublish);
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'Não foi possível abrir o vídeo da live.';
        latest.current.onStatus('error', /permission|denied|NotAllowed/i.test(message)
          ? 'O navegador bloqueou a câmera ou o microfone. Libere a permissão no cadeado da barra de endereço.'
          : message);
      }
    })();

    return () => {
      cancelled = true;
      room.removeAllListeners();
      void room.disconnect();
      roomRef.current = null;
      containerRef.current?.querySelectorAll('video,audio').forEach((element) => element.remove());
    };
  }, [liveId, refreshKey, attachTrack, detachTrack]);

  // Microfone e câmera ligam/desligam de verdade para quem transmite.
  useEffect(() => {
    const room = roomRef.current;
    if (!room || room.state !== 'connected' || !canPublishRef.current) return;
    void room.localParticipant.setMicrophoneEnabled(micEnabled).catch(() => undefined);
  }, [micEnabled]);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || room.state !== 'connected' || !canPublishRef.current) return;
    void room.localParticipant.setCameraEnabled(cameraEnabled, { facingMode: facing === 'front' ? 'user' : 'environment' }).catch(() => undefined);
  }, [cameraEnabled]);

  // Virar a câmera: reabre a câmera com o outro lado.
  const firstFacing = useRef(true);
  useEffect(() => {
    if (firstFacing.current) { firstFacing.current = false; return; }
    const room = roomRef.current;
    if (!room || room.state !== 'connected' || !canPublishRef.current || !latest.current.cameraEnabled) return;
    void (async () => {
      try {
        await room.localParticipant.setCameraEnabled(false);
        await room.localParticipant.setCameraEnabled(true, { facingMode: facing === 'front' ? 'user' : 'environment' });
      } catch {
        latest.current.onStatus('error', 'Não foi possível virar a câmera.');
      }
    })();
  }, [facing]);

  const enableAudio = () => { void roomRef.current?.startAudio().then(() => setAudioBlocked(false)); };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} />
      {audioBlocked ? (
        <Pressable onPress={enableAudio} style={styles.audioPill} accessibilityRole="button">
          <Text style={styles.audioText}>Toque para ativar o som</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  audioPill: { position: 'absolute', alignSelf: 'center', top: 120, backgroundColor: colors.accent, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full },
  audioText: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
});
