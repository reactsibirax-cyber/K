import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

export type StoryCaptureMode = 'photo' | 'video' | 'boomerang';
export type StoryCapturedMedia = { uri: string; type: 'image' | 'video' };

export interface StoryWebCameraHandle {
  takePhoto: () => void;
  startRecording: (mode: Exclude<StoryCaptureMode, 'photo'>) => void;
  stopRecording: () => void;
}

interface StoryWebCameraProps {
  active: boolean;
  facing: 'front' | 'back';
  onReady: () => void;
  onError: (message: string) => void;
  onCapture: (media: StoryCapturedMedia) => void;
  onRecordingChange: (recording: boolean) => void;
}

function chooseVideoMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

async function makeBoomerang(input: Blob): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Este navegador não oferece suporte ao modo Boomerang. Use Vídeo.');
  }

  const sourceUrl = URL.createObjectURL(input);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;
  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Não foi possível preparar o clipe Boomerang.'));
  });

  const fps = 12;
  const duration = Math.min(video.duration || 1.2, 1.3);
  const frameCount = Math.max(8, Math.min(18, Math.floor(duration * fps)));
  const scale = Math.min(1, 540 / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(2, Math.round(video.videoWidth * scale));
  const height = Math.max(2, Math.round(video.videoHeight * scale));
  const captureCanvas = document.createElement('canvas');
  captureCanvas.width = width;
  captureCanvas.height = height;
  const captureContext = captureCanvas.getContext('2d');
  if (!captureContext) throw new Error('Não foi possível processar o clipe Boomerang.');

  const frames: ImageBitmap[] = [];
  try {
    for (let index = 0; index < frameCount; index += 1) {
      const timestamp = Math.min(duration - 0.01, (duration * index) / frameCount);
      if (index > 0) {
        await new Promise<void>((resolve, reject) => {
          video.onseeked = () => resolve();
          video.onerror = () => reject(new Error('Falha ao ler os quadros do clipe.'));
          video.currentTime = timestamp;
        });
      }
      captureContext.drawImage(video, 0, 0, width, height);
      frames.push(await createImageBitmap(captureCanvas));
    }

    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = width;
    outputCanvas.height = height;
    const outputContext = outputCanvas.getContext('2d');
    if (!outputContext) throw new Error('Não foi possível exportar o clipe Boomerang.');
    const stream = outputCanvas.captureStream(fps);
    const mimeType = chooseVideoMimeType();
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.onerror = () => reject(new Error('Não foi possível finalizar o clipe Boomerang.'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'video/mp4' }));
    });
    recorder.start();
    const playbackFrames = [...frames, ...frames.slice(1, -1).reverse()];
    for (const frame of playbackFrames) {
      outputContext.drawImage(frame, 0, 0, width, height);
      await wait(1000 / fps);
    }
    recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
    return await finished;
  } finally {
    frames.forEach((frame) => frame.close());
    URL.revokeObjectURL(sourceUrl);
    video.removeAttribute('src');
    video.load();
  }
}

export const StoryWebCamera = forwardRef<StoryWebCameraHandle, StoryWebCameraProps>(function StoryWebCamera(
  { active, facing, onReady, onError, onCapture, onRecordingChange },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discardCaptureRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return;
    let cancelled = false;
    let video: HTMLVideoElement | null = null;
    const container = containerRef.current;

    const open = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Este navegador não oferece acesso à câmera. Escolha uma mídia da galeria.');
        }
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: { facingMode: { ideal: facing }, width: { ideal: 1080 }, height: { ideal: 1920 } },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: { ideal: facing }, width: { ideal: 1080 }, height: { ideal: 1920 } },
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.srcObject = stream;
        video.style.position = 'absolute';
        video.style.inset = '0';
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'cover';
        container?.appendChild(video);
        videoRef.current = video;
        await video.play();
        onReady();
      } catch {
        onError('Não foi possível abrir a câmera. Verifique a permissão do navegador ou escolha uma mídia da galeria.');
      }
    };

    void open();
    return () => {
      cancelled = true;
      discardCaptureRef.current = true;
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (video && container?.contains(video)) container.removeChild(video);
      videoRef.current = null;
    };
  }, [active, facing, onError, onReady]);

  useImperativeHandle(ref, () => ({
    takePhoto() {
      const video = videoRef.current;
      if (!video?.videoWidth || !video.videoHeight) return;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (blob) onCapture({ uri: URL.createObjectURL(blob), type: 'image' });
      }, 'image/jpeg', 0.92);
    },
    startRecording(mode) {
      const stream = streamRef.current;
      if (!stream || recorderRef.current) return;
      if (typeof MediaRecorder === 'undefined') {
        onError('Este navegador não oferece gravação de vídeo. Escolha um vídeo da galeria.');
        return;
      }
      try {
        const mimeType = chooseVideoMimeType();
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        discardCaptureRef.current = false;
        chunksRef.current = [];
        recorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
        recorder.onstop = () => {
          const captured = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/mp4' });
          recorderRef.current = null;
          onRecordingChange(false);
          if (discardCaptureRef.current) return;
          if (mode === 'boomerang') {
            void makeBoomerang(captured)
              .then((blob) => onCapture({ uri: URL.createObjectURL(blob), type: 'video' }))
              .catch((error: unknown) => onError(error instanceof Error ? error.message : 'Não foi possível criar o Boomerang.'));
          } else {
            onCapture({ uri: URL.createObjectURL(captured), type: 'video' });
          }
        };
        recorder.onerror = () => onError('Não foi possível gravar o vídeo. Tente novamente.');
        recorder.start(100);
        recorderRef.current = recorder;
        onRecordingChange(true);
        if (mode === 'boomerang') stopTimerRef.current = setTimeout(() => recorderRef.current?.stop(), 1300);
      } catch {
        onError('A gravação não é compatível com este navegador. Escolha um vídeo da galeria.');
      }
    },
    stopRecording() {
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    },
  }), [onCapture, onError, onRecordingChange]);

  if (Platform.OS !== 'web') return null;
  return <View ref={containerRef as never} style={styles.preview} pointerEvents="none" />;
});

const styles = StyleSheet.create({ preview: { ...StyleSheet.absoluteFill, overflow: 'hidden' } });
