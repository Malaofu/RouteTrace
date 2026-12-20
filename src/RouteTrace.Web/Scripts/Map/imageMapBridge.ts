import { captureMapReference, type MapReference } from "./mapReference.js";
import type OlMap from "ol/Map.js";
import { toLonLat } from "ol/proj.js";
import { unByKey } from "ol/Observable.js";
import type { Point } from "./imageTransform.js";

export interface ImageMapBridge {
    target: HTMLElement;
    captureReference(): MapReference;
    toWorld(pixel: Point): Point;
    toPixel(world: Point): Point;
    describe(world: Point): string;
    size(): Point;
    settle(): void;
    subscribe(render: () => void): () => void;
    fit(points: Point[], padding?: [number, number, number, number]): void;
}

export function imageMapBridge(map: OlMap): ImageMapBridge {
    const target = map.getViewport();
    if (!target) throw new Error("Map viewport unavailable.");
    return {
        target,
        captureReference: () => captureMapReference(map),
        toWorld: pixel => map.getCoordinateFromPixel(pixel) as Point,
        toPixel: world => map.getPixelFromCoordinate(world) as Point,
        describe: world => { const [lon, lat] = toLonLat(world); return `${lat!.toFixed(6)}, ${lon!.toFixed(6)}`; },
        size: () => map.getSize() as Point,
        settle: () => { map.getView().cancelAnimations(); map.renderSync(); },
        subscribe: render => { const key = map.on("postrender", render); return () => unByKey(key); },
        fit: (points, padding = [60, 60, 60, 60]) => {
            map.getView().cancelAnimations();
            map.getView().fit([Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])),
                Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))], { padding, maxZoom: 20 });
        },
    };
}
