import { FilesetResolver, HandLandmarker } from "./vendor/vision_bundle.js";
export async function detector() {
  const files = await FilesetResolver.forVisionTasks("./vendor/wasm");
  return HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "./vendor/hand.task" },
    runningMode: "VIDEO",
    numHands: 1,
    minTrackingConfidence: 0.45,
    minHandDetectionConfidence: 0.45,
  });
}
