import type { Point } from "./geometry";

export async function openTracker(
  save: boolean,
  predict: (point: Point | null) => void,
  signal: AbortSignal,
) {
  const { default: webgazer } = await import("webgazer");
  signal.throwIfAborted();
  webgazer.params.faceMeshSolutionPath =
    import.meta.env.BASE_URL + "mediapipe/face_mesh";
  webgazer.saveDataAcrossSessions(save);
  if (!save) await webgazer.clearData();
  signal.throwIfAborted();
  webgazer.applyKalmanFilter(true);
  webgazer.showVideo(false);
  webgazer.showFaceOverlay(false);
  webgazer.showFaceFeedbackBox(false);
  webgazer.showPredictionPoints(false);
  const streamFromPreview = () => {
    const video = document.getElementById(
      webgazer.params.videoElementId,
    ) as HTMLVideoElement | null;
    return video?.srcObject as MediaStream | null;
  };

  function close(stream: MediaStream | null) {
    webgazer.clearGazeListener();
    webgazer.removeMouseEventListeners();
    webgazer.pause();
    if (stream) {
      // WebGazer 3.5.3 end() removes the DOM but leaves the stream running.
      stream.getTracks().forEach((track) => track.stop());
      webgazer.end();
    }
  }

  // begin() attaches mouse listeners before its asynchronous first prediction.
  const init = new MutationObserver(() => webgazer.removeMouseEventListeners());
  init.observe(document.body, { childList: true });
  try {
    await webgazer.begin();
    webgazer.removeMouseEventListeners();
    signal.throwIfAborted();
  } catch (error) {
    close(streamFromPreview());
    throw error;
  } finally {
    init.disconnect();
  }

  const stream = streamFromPreview();
  const track = stream?.getVideoTracks()[0];
  webgazer.setGazeListener((point) => {
    // The SDK also returns eye patches. Only coordinates leave this callback.
    if (!signal.aborted)
      predict(
        track?.muted || track?.readyState === "ended" || !point
          ? null
          : { x: point.x, y: point.y },
      );
  });

  const lost = () => predict(null);
  track?.addEventListener("mute", lost, { signal });
  track?.addEventListener("ended", lost, { signal });
  signal.addEventListener("abort", () => close(stream), { once: true });
  return webgazer;
}

export type Tracker = Awaited<ReturnType<typeof openTracker>>;
