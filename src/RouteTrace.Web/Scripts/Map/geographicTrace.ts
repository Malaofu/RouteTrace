import { toLonLat } from "ol/proj.js";
import { getDistance } from "ol/sphere.js";
import { projectImage, type ImageTransform, type Point } from "./imageTransform.js";

export interface GeographicPoint { latitude: number; longitude: number }

function geographic(world: Point): GeographicPoint {
    const [longitude, latitude] = toLonLat(world) as Point;
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(world[1]) > Math.PI * 6378137) {
        throw new Error("Trace outside the map. Check image calibration.");
    }
    return { latitude, longitude };
}

// The centreline is already simplified in image space. Retain every bend and
// densify straight map segments before matching. Cap extra samples on wide views.
export function geographicTrace(pixels: Point[], transform: ImageTransform) {
    const world = pixels.map(p => projectImage(p, transform));
    const vertices = world.map(geographic);
    const lengths = vertices.slice(1).map((b, i) => {
        const a = vertices[i]!;
        return getDistance([a.longitude, a.latitude], [b.longitude, b.latitude]);
    });
    const metres = lengths.reduce((sum, length) => sum + length, 0);
    const spacing = Math.max(10, metres / 4096);
    const samples: GeographicPoint[] = vertices.slice(0, 1);
    lengths.forEach((length, i) => {
        const count = Math.ceil(length / spacing);
        const [x,y] = world[i]!, [u,v] = world[i+1]!;
        for (let j = 1; j < count; j++) {
            samples.push(geographic([x + (u-x)*j/count, y + (v-y)*j/count]));
        }
        samples.push(vertices[i+1]!);
    });
    return { world, samples, metres };
}
