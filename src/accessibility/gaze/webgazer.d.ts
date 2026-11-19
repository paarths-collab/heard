declare module "webgazer" {
  interface WebGazer {
    params: { faceMeshSolutionPath: string; videoElementId: string };
    begin(): Promise<unknown>;
    end(): void;
    pause(): void;
    resume(): Promise<unknown>;
    removeMouseEventListeners(): void;
    applyKalmanFilter(value: boolean): void;
    saveDataAcrossSessions(value: boolean): void;
    showVideo(value: boolean): void;
    showFaceOverlay(value: boolean): void;
    showFaceFeedbackBox(value: boolean): void;
    showPredictionPoints(value: boolean): void;
    setGazeListener(
      callback: (point: { x: number; y: number } | null) => void,
    ): void;
    clearGazeListener(): void;
    clearData(): Promise<void>;
    recordScreenPosition(x: number, y: number, type: "click"): void;
  }
  const webgazer: WebGazer;
  export default webgazer;
}
