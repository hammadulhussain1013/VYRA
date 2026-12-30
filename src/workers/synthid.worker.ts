import { runSynthIdDisruption, type SynthIdPipelineOptions } from '../lib/watermark/fft2d';

export interface WorkerRequest {
  imageData: Uint8ClampedArray;
  width: number;
  height: number;
  options: SynthIdPipelineOptions;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { imageData, width, height, options } = event.data;
  const result = runSynthIdDisruption(imageData, width, height, options);
  self.postMessage(result, { transfer: [result.processedData.buffer] });
};
