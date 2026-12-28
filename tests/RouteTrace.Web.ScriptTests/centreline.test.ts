import { test } from "node:test";
import assert from "node:assert/strict";
import { extract, order } from "../../src/RouteTrace.Web/Scripts/Map/centreline.ts";

function trace(rows: string[], gap = 2) {
    return extract(Uint8Array.from(rows.join(""), c => Number(c === "#")), rows[0]!.length, rows.length, gap);
}

test("open stroke thins, drops isolated pixels, simplifies and reverses", () => {
    const t = trace(["..........","##########","##########","##########","..........","....#....."]);
    assert.equal(t.loop, false);
    assert.ok(t.points.length >= 6);
    assert.ok(t.points.every(p => p[1] === 2.5));
    const forward = order(t,0,false,1);
    assert.equal(forward.length, 2);
    assert.deepEqual(order(t,0,true,1), forward.reverse());
});

test("loop preserves chosen start and closes in both directions", () => {
    const t = trace(["######","#....#","#....#","#....#","######"]);
    assert.ok(t.loop);
    for (const reverse of [false,true]) {
        const path = order(t,3,reverse,0);
        assert.deepEqual(path[0],t.points[3]);
        assert.deepEqual(path.at(-1),path[0]);
        assert.ok(path.length >= 5);
    }
    assert.deepEqual(order(t,3,false,0).reverse(),order(t,3,true,0));
});

test("only bridge small facing gaps up to the configured size", () => {
    const rows = ["####..####"];
    assert.ok(trace(rows,1).issue);
    assert.deepEqual(order(trace(rows),0,false,1),[[.5,.5],[9.5,.5]]);
    assert.ok(trace(["####...####"]).issue);
    assert.ok(trace(["####","....","####"]).issue);
});

test("forks and crossings have markers and cannot return ordered paths", () => {
    for (const rows of [["#####","..#..","..#.."],["#...#",".#.#.","..#..",".#.#.","#...#"]]) {
        const t = trace(rows);
        assert.match(t.issue!,/Branch or crossing/);
        assert.ok(t.markers!.length);
        assert.deepEqual(order(t,0,false,1),[]);
    }
});

test("empty and disconnected loops never produce partial routes", () => {
    assert.ok(trace(["...."]).issue);
    assert.ok(trace(["###...###","#.#...#.#","###...###"]).issue);
});
