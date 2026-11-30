import type { FaceLandmarker as FaceLandmarkerInstance } from "@mediapipe/tasks-vision";
import type { BlendshapeScores, HeadFrame } from "./gestures";
import { yawFromMatrix } from "./gestures";

/** Self-hosted MediaPipe files (spec A4), so head control works offline. */
const MEDIAPIPE_BASE = `/mediapipe`;
export const WASM_PATH = `${MEDIAPIPE_BASE}/wasm`;
export const MODEL_PATH = `${MEDIAPIPE_BASE}/face_landmarker.task`;
const TARGET_FPS = 20;

export interface HeadTracker {
  /** Stop processing and release the camera. */
  stop(): void;
}

/**
 * Open the webcam and run Face Landmarker locally, calling `onFrame` about
 * 20 times a second. Frames never leave the device.
 */
export async function startHeadTracker(
  onFrame: (frame: HeadFrame) => void,
  /** A visible video element for a camera preview; otherwise a hidden one is used. */
  preview?: HTMLVideoElement,
  signal?: AbortSignal,
): Promise<HeadTracker> {
  signal?.throwIfAborted();
  const { FaceLandmarker, FilesetResolver } =
    await import("@mediapipe/tasks-vision");
  signal?.throwIfAborted();
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: 640, height: 480 },
    audio: false,
  });
  let landmarker: FaceLandmarkerInstance | undefined;
  const video = preview ?? document.createElement("video");
  let frameRequest = 0;
  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    signal?.removeEventListener("abort", stop);
    cancelAnimationFrame(frameRequest);
    for (const track of stream.getTracks()) track.stop();
    if (video.srcObject === stream) video.srcObject = null;
    landmarker?.close();
  };

  signal?.addEventListener("abort", stop, { once: true });
  try {
    signal?.throwIfAborted();
    const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
    signal?.throwIfAborted();
    const options = (delegate: "GPU" | "CPU") => ({
      baseOptions: { modelAssetPath: MODEL_PATH, delegate },
      runningMode: "VIDEO" as const,
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
    const started = await FaceLandmarker.createFromOptions(
      fileset,
      options("GPU"),
    ).catch(() => {
      signal?.throwIfAborted();
      return FaceLandmarker.createFromOptions(fileset, options("CPU"));
    });
    if (signal?.aborted) {
      started.close();
      signal.throwIfAborted();
    }
    landmarker = started;

    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    signal?.throwIfAborted();
  } catch (error) {
    stop();
    throw error;
  }

  for (const track of stream.getVideoTracks())
    track.addEventListener("ended", () =>
      onFrame({ t: performance.now(), yaw: null }),
    );

  let last = 0;
  let lastVideoTime = -1;
  const loop = (now: number) => {
    if (stopped || !landmarker) return;
    frameRequest = requestAnimationFrame(loop);
    if (now - last < 1000 / TARGET_FPS) return;
    last = now;
    if (document.hidden || video.readyState < 2) {
      onFrame({ t: now, yaw: null });
      return;
    }
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    const result = landmarker.detectForVideo(video, now);
    const matrix = result.facialTransformationMatrixes?.[0];
    const yaw = matrix ? yawFromMatrix(matrix.data) : null;
    const scores: BlendshapeScores = {};
    for (const category of result.faceBlendshapes?.[0]?.categories ?? [])
      scores[category.categoryName] = category.score;
    onFrame({ t: now, yaw, scores, points: result.faceLandmarks?.[0] });
  };
  frameRequest = requestAnimationFrame(loop);
  return { stop };
}
