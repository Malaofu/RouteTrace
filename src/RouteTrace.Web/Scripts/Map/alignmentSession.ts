import type { Proposal } from "./automaticAlignment.js";
import type { Calibration } from "./imageCalibration.js";
import type { ImageMapBridge } from "./imageMapBridge.js";

// One disposable worker per attempt. Cancel drops both rasters and all intermediate data.
export function alignmentSession(host: HTMLElement, map: ImageMapBridge, image: HTMLImageElement,
    signal: AbortSignal, review: (draft: Calibration, support: number) => void) {
    const panel = host.querySelector<HTMLElement>("[data-align-panel]")!;
    const message = panel.querySelector<HTMLElement>("[role=status]")!;
    const run = panel.querySelector<HTMLButtonElement>("[data-match]")!;
    const details = host.querySelector("details")!;
    const manual = host.querySelector<HTMLButtonElement>("[data-open-calibration]")!;
    let worker: Worker | null = null;
    let timer: number | undefined;

    function stop(): void {
        worker?.terminate();
        worker = null;
        clearTimeout(timer);
        run.disabled = false;
    }

    function close(): void {
        stop();
        panel.hidden = true;
        host.classList.remove("choosing-area");
    }

    function failed(reason: string): void {
        stop();
        message.textContent = reason;
    }

    host.querySelector("[data-align]")!.addEventListener("click", () => {
        details.open = false;
        host.classList.add("choosing-area");
        panel.hidden = false;
        message.textContent = "Pan and zoom until the visible map covers the image area at a similar scale. Matching runs on this device.";
    }, { signal });
    panel.querySelector("[data-stop]")!.addEventListener("click", () => {
        close();
        details.open = true;
    }, { signal });
    panel.querySelector("[data-manual]")!.addEventListener("click", () => {
        close();
        manual.click();
    }, { signal });
    run.addEventListener("click", () => {
        if (worker) return;
        try {
            const reference = map.captureReference();
            const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            const context = canvas.getContext("2d");
            if (!context || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
                throw new Error("Automatic matching is unavailable in this browser. Use manual calibration.");
            }
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const input = context.getImageData(0, 0, canvas.width, canvas.height);
            const job = new Worker(new URL("./alignWorker.js", import.meta.url));
            worker = job;
            run.disabled = true;
            message.textContent = "Finding image landmarks…";
            timer = window.setTimeout(() => failed("Matching took too long. Try a closer view or manual calibration."), 15000);
            job.onerror = () => {
                if (worker === job) failed("Could not run the matcher. Try manual calibration.");
            };
            job.onmessage = ({ data }: MessageEvent<{progress?: string; error?: string; proposal?: Proposal}>) => {
                if (worker !== job) return;
                if (data.progress) { message.textContent = data.progress; return; }
                if (!data.proposal) { failed(data.error ?? "Matching failed. Try manual calibration."); return; }
                const { model, matches } = data.proposal;
                const draft: Calibration = { model, pairs: matches.map(m => ({
                    enabled: true, map: reference.toWorld(m.reference),
                    image: [m.image[0] * image.naturalWidth / canvas.width, m.image[1] * image.naturalHeight / canvas.height],
                })) };
                close();
                review(draft, data.proposal.support);
            };
            job.postMessage({ image: input, reference: reference.pixels }, [input.data.buffer, reference.pixels.data.buffer]);
        } catch (error) { failed((error as Error).message); }
    }, { signal });
    signal.addEventListener("abort", close, { once: true });
    return close;
}
