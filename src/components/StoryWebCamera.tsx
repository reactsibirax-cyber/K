import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

export type StoryCaptureMode = 'photo' | 'video' | 'boomerang';
export type StoryCapturedMedia = { uri: string; type: 'image' | 'video' };

export interface StoryWebCameraHandle {
  takePhoto: () => void;
  startRecording: (mode: Exclude<StoryCaptureMode, 'photo'>) => void;
  stopRecording: () => void;
  setTorch: (enabled: boolean) => Promise<boolean>;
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

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function waitForVideoData(video: HTMLVideoElement) {
  if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('O navegador demorou para preparar o clipe Boomerang.'));
    }, 3500);
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Não foi possível decodificar o clipe Boomerang.'));
    };
    const cleanup = () => {
      clearTimeout(timeout);
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

function seekVideo(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('O navegador demorou para processar o Boomerang.'));
    }, 3500);
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Falha ao ler os quadros do clipe.'));
    };
    const cleanup = () => {
      clearTimeout(timeout);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = time;
  });
}

async function makeBoomerang(input: Blob, isCancelled: () => boolean): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Este navegador não oferece suporte ao modo Boomerang. Use Vídeo.');
  }

  const sourceUrl = URL.createObjectURL(input);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Não foi possível preparar o clipe Boomerang.'));
    });
    await waitForVideoData(video);
    if (isCancelled()) throw new Error('CAPTURE_CANCELLED');
  } catch (error) {
    URL.revokeObjectURL(sourceUrl);
    video.pause();
    video.removeAttribute('src');
    video.load();
    throw error;
  }

  // A few downscaled frames keep iOS Safari memory use low during reverse playback.
  const fps = 10;
  const duration = Math.min(video.duration || 1.2, 1.3);
  const frameCount = Math.max(6, Math.min(12, Math.floor(duration * fps)));
  const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(2, Math.round(video.videoWidth * scale));
  const height = Math.max(2, Math.round(video.videoHeight * scale));
  const captureCanvas = document.createElement('canvas');
  captureCanvas.width = width;
  captureCanvas.height = height;
  const captureContext = captureCanvas.getContext('2d');
  if (!captureContext) throw new Error('Não foi possível processar o clipe Boomerang.');

  const frames: ImageBitmap[] = [];
  let outputStream: MediaStream | null = null;
  try {
    for (let index = 0; index < frameCount; index += 1) {
      if (isCancelled()) throw new Error('CAPTURE_CANCELLED');
      const timestamp = Math.min(duration - 0.01, (duration * index) / frameCount);
      if (index > 0) {
        await seekVideo(video, timestamp);
      }
      captureContext.drawImage(video, 0, 0, width, height);
      frames.push(await createImageBitmap(captureCanvas));
    }

    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = width;
    outputCanvas.height = height;
    const outputContext = outputCanvas.getContext('2d');
    if (!outputContext) throw new Error('Não foi possível exportar o clipe Boomerang.');
    outputStream = outputCanvas.captureStream(fps);
    const mimeType = chooseVideoMimeType();
    const recorder = mimeType ? new MediaRecorder(outputStream, { mimeType }) : new MediaRecorder(outputStream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.onerror = () => reject(new Error('Não foi possível finalizar o clipe Boomerang.'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'video/mp4' }));
    });
    recorder.start();
    const playbackFrames = [...frames, ...frames.slice(1, -1).reverse()];
    for (const frame of playbackFrames) {
      if (isCancelled()) {
        recorder.stop();
        await finished.catch(() => undefined);
        throw new Error('CAPTURE_CANCELLED');
      }
      outputContext.drawImage(frame, 0, 0, width, height);
      await wait(1000 / fps);
    }
    recorder.stop();
    return await finished;
  } finally {
    stopStream(outputStream);
    frames.forEach((frame) => frame.close());
    URL.revokeObjectURL(sourceUrl);
    video.pause();
    video.srcObject = null;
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
  const audioStreamRef = useRef<MediaStream | null>(null);
  const recordingRequestRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureGenerationRef = useRef(0);
  const discardCaptureRef = useRef(false);
  const callbacksRef = useRef({ onReady, onError, onCapture, onRecordingChange });
  callbacksRef.current = { onReady, onError, onCapture, onRecordingChange };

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
        const videoConstraints: MediaTrackConstraints = {
          // A API do navegador só entende 'user' (frontal) e 'environment' (traseira).
          facingMode: { ideal: facing === 'front' ? 'user' : 'environment' },
          width: { ideal: 720 },
          height: { ideal: 1280 },
          frameRate: { ideal: 30, max: 30 },
        };
        // Let the browser release the previous device track before reopening after a camera flip.
        await wait(140);
        if (cancelled) return;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraints,
        });
        if (cancelled) {
          stopStream(stream);
          return;
        }
        streamRef.current = stream;
        video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.srcObject = stream;
        video.setAttribute('aria-label', 'Pré-visualização da câmera');
        video.style.position = 'absolute';
        video.style.inset = '0';
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'cover';
        // Como no Instagram: a prévia da câmera frontal é espelhada (a foto salva não).
        video.style.transform = facing === 'front' ? 'scaleX(-1)' : 'none';
        container?.appendChild(video);
        videoRef.current = video;
        await video.play();
        callbacksRef.current.onReady();
      } catch {
        if (!cancelled) {
          stopStream(streamRef.current);
          streamRef.current = null;
          if (video) {
            video.pause();
            video.srcObject = null;
            if (container?.contains(video)) container.removeChild(video);
            video = null;
            videoRef.current = null;
          }
          callbacksRef.current.onError('Não foi possível abrir a câmera. Verifique a permissão do navegador ou escolha uma mídia da galeria.');
        }
      }
    };

    void open();
    return () => {
      cancelled = true;
      discardCaptureRef.current = true;
      captureGenerationRef.current += 1;
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      recordingRequestRef.current = false;
      callbacksRef.current.onRecordingChange(false);
      stopStream(streamRef.current);
      streamRef.current = null;
      stopStream(audioStreamRef.current);
      audioStreamRef.current = null;
      if (video) {
        video.pause();
        video.srcObject = null;
        if (container?.contains(video)) container.removeChild(video);
      }
      videoRef.current = null;
    };
  }, [active, facing]);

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
        if (blob) callbacksRef.current.onCapture({ uri: URL.createObjectURL(blob), type: 'image' });
      }, 'image/jpeg', 0.92);
    },
    startRecording(mode) {
      const stream = streamRef.current;
      if (!stream || recorderRef.current || recordingRequestRef.current) return;
      if (typeof MediaRecorder === 'undefined') {
        callbacksRef.current.onError('Este navegador não oferece gravação de vídeo. Escolha um vídeo da galeria.');
        return;
      }
      recordingRequestRef.current = true;
      callbacksRef.current.onRecordingChange(true);
      const generation = captureGenerationRef.current;
      void (async () => {
      try {
        let audioStream: MediaStream;
        try {
          audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } catch {
          recordingRequestRef.current = false;
          callbacksRef.current.onRecordingChange(false);
          callbacksRef.current.onError('Permita o acesso ao microfone para gravar um Story com som.');
          return;
        }
        if (!recordingRequestRef.current || generation !== captureGenerationRef.current || streamRef.current !== stream) {
          recordingRequestRef.current = false;
          callbacksRef.current.onRecordingChange(false);
          stopStream(audioStream);
          return;
        }
        audioStreamRef.current = audioStream;
        const recordingStream = new MediaStream([
          ...stream.getVideoTracks(),
          ...audioStream.getAudioTracks(),
        ]);
        const mimeType = chooseVideoMimeType();
        const recorder = mimeType ? new MediaRecorder(recordingStream, { mimeType }) : new MediaRecorder(recordingStream);
        discardCaptureRef.current = false;
        chunksRef.current = [];
        recorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data); };
        recorder.onstop = () => {
          const captured = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/mp4' });
          recorderRef.current = null;
          stopTimerRef.current = null;
          recordingRequestRef.current = false;
          stopStream(audioStreamRef.current);
          audioStreamRef.current = null;
          callbacksRef.current.onRecordingChange(false);
          if (discardCaptureRef.current || generation !== captureGenerationRef.current) return;
          if (captured.size === 0) {
            callbacksRef.current.onError('A câmera não gerou vídeo. Tente novamente ou escolha um arquivo.');
            return;
          }
          if (mode === 'boomerang') {
            void makeBoomerang(captured, () =>
              discardCaptureRef.current || generation !== captureGenerationRef.current,
            )
              .then((blob) => {
                if (!discardCaptureRef.current && generation === captureGenerationRef.current) {
                  callbacksRef.current.onCapture({ uri: URL.createObjectURL(blob), type: 'video' });
                }
              })
              .catch((error: unknown) => {
                if (error instanceof Error && error.message === 'CAPTURE_CANCELLED') return;
                if (!discardCaptureRef.current && generation === captureGenerationRef.current) {
                  callbacksRef.current.onError(error instanceof Error ? error.message : 'Não foi possível criar o Boomerang.');
                }
              });
          } else {
            callbacksRef.current.onCapture({ uri: URL.createObjectURL(captured), type: 'video' });
          }
        };
        recorder.onerror = () => callbacksRef.current.onError('Não foi possível gravar o vídeo. Tente novamente.');
        recorder.start(250);
        recorderRef.current = recorder;
        callbacksRef.current.onRecordingChange(true);
        if (mode === 'boomerang') {
          stopTimerRef.current = setTimeout(() => {
            if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
          }, 1300);
        }
      } catch {
        recordingRequestRef.current = false;
        callbacksRef.current.onRecordingChange(false);
        stopStream(audioStreamRef.current);
        audioStreamRef.current = null;
        callbacksRef.current.onError('A gravação não é compatível com este navegador. Escolha um vídeo da galeria.');
      }
      })();
    },
    stopRecording() {
      recordingRequestRef.current = false;
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      else callbacksRef.current.onRecordingChange(false);
    },
    async setTorch(enabled) {
      const track = streamRef.current?.getVideoTracks()[0];
      if (!track || typeof track.getCapabilities !== 'function') return false;
      const capabilities = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
      if (!capabilities.torch) return false;
      try {
        await track.applyConstraints({ advanced: [{ torch: enabled } as MediaTrackConstraintSet] });
        return true;
      } catch {
        return false;
      }
    },
  }), []);

  if (Platform.OS !== 'web') return null;
  return <View ref={containerRef as never} style={styles.preview} pointerEvents="none" />;
});

const styles = StyleSheet.create({ preview: { ...StyleSheet.absoluteFill, overflow: 'hidden' } });
