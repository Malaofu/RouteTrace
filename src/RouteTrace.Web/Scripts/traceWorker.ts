import { extract } from "./Map/centreline.js";

self.onmessage = ({ data }: MessageEvent<{ mask: Uint8Array; width: number; height: number; gap: number }>) => {
    self.postMessage(extract(data.mask, data.width, data.height, data.gap));
};
