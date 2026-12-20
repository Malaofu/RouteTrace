import { align } from "./Map/automaticAlignment.js";

self.onmessage = ({ data }: MessageEvent<{ image: ImageData; reference: ImageData }>) => {
    try {
        const proposal = align(data.image, data.reference, progress => self.postMessage({ progress }));
        self.postMessage({ proposal });
    } catch (error) {
        self.postMessage({ error: (error as Error).message });
    }
};
