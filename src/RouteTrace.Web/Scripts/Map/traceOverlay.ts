import { geographicTrace } from "./geographicTrace.js";
import type { ImageMapBridge } from "./imageMapBridge.js";
import type { ImageTransform, Point } from "./imageTransform.js";
import { fitErrors, type Calibration } from "./imageCalibration.js";

export function traceOverlay(host: HTMLElement, map: ImageMapBridge, signal: AbortSignal) {
    const panel = host.querySelector<HTMLElement>("[data-trace-panel]")!;
    const toggle = panel.querySelector("input")!;
    const status = panel.querySelector("span")!;
    const line = host.querySelector<SVGPolylineElement>("[data-geographic-line]")!;
    let pixels: Point[] = [];
    let last: ImageTransform | undefined;
    let trace: ReturnType<typeof geographicTrace> | undefined;
    let suppressed = false;

    function paint() {
        if (!trace || !toggle.checked || suppressed) {
            line.removeAttribute("points");
            return;
        }
        line.setAttribute("points", trace.world.map(p => map.toPixel(p).join(",")).join(" "));
    }
    toggle.addEventListener("change", paint, { signal });
    return {
        replace(points: Point[]) {
            pixels = points;
            last = trace = undefined;
            panel.hidden = !points.length;
            toggle.checked = true;
            paint();
        },
        render(transform: ImageTransform, calibration: Calibration, picking: boolean) {
            if (!pixels.length) return;
            suppressed = picking;
            if (transform !== last) {
                last = transform;
                trace = undefined;
                const active = calibration.pairs.filter(p => p.enabled);
                const errors = fitErrors({ ...calibration, pairs: active }, transform).filter((v): v is number => v !== null);
                if (!errors.length) {
                    status.textContent = "Apply image calibration to place this path on the map.";
                } else {
                    try {
                        trace = geographicTrace(pixels, transform);
                        const rms = Math.sqrt(errors.reduce((sum, e) => sum + e*e, 0) / errors.length);
                        const start = trace.samples[0]!;
                        status.textContent = (trace.metres/1000).toFixed(2) + " km · " + trace.samples.length +
                            " samples · Start " + start.latitude.toFixed(5) + ", " + start.longitude.toFixed(5) +
                            " · Calibration fit " + rms.toFixed(1) + " px · No road matching applied.";
                    } catch (error) {
                        status.textContent = (error as Error).message;
                    }
                }
                toggle.disabled = !trace;
            }
            paint();
        }
    };
}
