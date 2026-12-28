import type OlMap from "ol/Map.js";
import type { Point } from "./imageTransform.js";

export interface MapReference {
    pixels: ImageData;
    toWorld(pixel: Point): Point;
}

// Only the already rendered base layer is sampled. Never cache or request tiles here.
export function captureMapReference(map: OlMap): MapReference {
    const view = map.getView();
    if (view.getAnimating() || view.getInteracting()) {
        throw new Error("Wait for the map to stop moving, then try again.");
    }
    const size = map.getSize();
    const canvas = map.getViewport()?.querySelector<HTMLCanvasElement>(".route-base-map canvas");
    if (!canvas?.width || !canvas.height || !size || !size[0] || !size[1]) {
        throw new Error("No base map visible. Wait for the map to load or use Calibrate image.");
    }
    const [w, h] = size as Point;
    const scale = Math.min(1280 / Math.max(w, h), map.getPixelRatio());
    const output = document.createElement("canvas");
    output.width = Math.max(1, Math.round(w * scale));
    output.height = Math.max(1, Math.round(h * scale));
    const context = output.getContext("2d");
    if (!context) throw new Error("Cannot read the map canvas. Use Calibrate image.");
    const matrix = new DOMMatrix(getComputedStyle(canvas).transform);
    context.scale(output.width / w, output.height / h);
    context.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
    let pixels: ImageData;
    try {
        context.drawImage(canvas, 0, 0);
        pixels = context.getImageData(0, 0, output.width, output.height);
    } catch {
        throw new Error("Map pixel access is blocked. Use Calibrate image to pick landmarks manually.");
    }
    // OSM raster tiles are opaque. Missing tiles leave transparent holes that
    // would otherwise introduce strong artificial edges into the reference.
    for (let i = 3; i < pixels.data.length; i += 4) {
        if (pixels.data[i] === 0) {
            throw new Error("Some map tiles are missing. Wait for them to load or use Calibrate image.");
        }
    }

    // Snapshot the coordinate basis too. Panning during a match must not move its result.
    const origin = map.getCoordinateFromPixel([0, 0]) as Point;
    const right = map.getCoordinateFromPixel([w, 0]) as Point;
    const bottom = map.getCoordinateFromPixel([0, h]) as Point;
    if (!origin || !right || !bottom) throw new Error("Wait for the map to finish loading.");
    const world = (axis: 0 | 1, x: number, y: number) => origin[axis]
        + (right[axis] - origin[axis]) * x / output.width
        + (bottom[axis] - origin[axis]) * y / output.height;
    return { pixels, toWorld: ([x, y]) => [world(0, x, y), world(1, x, y)] };
}
