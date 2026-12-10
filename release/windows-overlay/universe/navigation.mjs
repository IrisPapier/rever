// SPDX-License-Identifier: AGPL-3.0-only
import { CatmullRomCurve3, Line3, Quaternion, Vector3 } from './vendor/three.module.min.js';
import { domain, domains } from './domains.mjs';
const bodies = domains.map(body => ({
    center: new Vector3(...body.xyz), clearance: body.radius + .16
}));
const maxZ = Math.max(...bodies.map(body => body.center.z + body.clearance)) + 1.6;
const earthRadius = domains.find(body => body.id === 'earth').radius;
export const freeFlightRadius = 29;
export const initialEarthYaw = .74;
export function overviewView(narrow) {
    const target = narrow ? new Vector3(.85, .18, 0) : new Vector3(.55, -.12, 0);
    const offset = narrow ? new Vector3(2.25, 2.65, 22.25) : new Vector3(1.97, 2.15, 12.82);
    return { target, eye: target.clone().add(offset), fov: narrow ? 48 : 54 };
}
const overviewConnections = [
    { from: 'palindrome', to: 'wordplay', via: [[-1.6, -3.45, 4.65], [1.65, -2.35, 5.35]], strength: 1.52, samples: 180 },
    { from: 'lipogram', to: 'poetry', via: [[-.5, 2.75, -7.8], [4.3, 4.7, -8.7]], strength: 1.24, samples: 180 },
    { from: 'personal', to: 'palindrome', via: [[-7.07, -.86, -3.37], [-3.75, -1.74, 1.9]], strength: 1.02 },
    { from: 'wordplay', to: 'acrostic', via: [[5.61, -2.53, 3.06], [6.79, -3.14, 2.11]], strength: 1.04 },
    { from: 'acrostic', to: 'earth', via: [[6.84, -1.92, .72], [5.95, -.71, -.07]], strength: 1.06 },
    { from: 'earth', to: 'poetry', via: [[4.58, 1.78, -1.2], [6.3, 2.93, -3.96]], strength: 1.08 },
    { from: 'motto', to: 'lipogram', via: [[1.72, 5.24, -.16], [-.39, 5.74, -3.56]], strength: 1.05 }
];
export function overviewRoutes() {
    return overviewConnections.map(({ from, to, via, strength, samples }) => {
        const curve = new CatmullRomCurve3([domain(from).xyz, ...via, domain(to).xyz].map(xyz => new Vector3(...xyz)));
        const count = samples !== null && samples !== void 0 ? samples : Math.min(150, Math.max(72, Math.round(curve.getLength() * 15)));
        return { from, to, curve, strength, count };
    });
}
const flightSegment = new Line3();
const closest = new Vector3();
export function canMoveFreeFlight(from, to) {
    if (to.lengthSq() > freeFlightRadius ** 2 + 1e-8)
        return false;
    if (from.equals(to))
        return outsideBodies(to);
    flightSegment.set(from, to);
    return bodies.every(body => flightSegment.closestPointToPoint(body.center, true, closest)
        .distanceToSquared(body.center) >= body.clearance ** 2);
}
export function outsideBodies(point) {
    return bodies.every(body => point.distanceToSquared(body.center) >= body.clearance ** 2);
}
function safe(curve) {
    return curve.getPoints(180).every(outsideBodies);
}
// Start with the shortest route. If there is an obstruction, approach by
// varying the height and depth of a waypoint in front of the galaxy field.
export function planTravel(from, to, heading) {
    const mid = from.clone().lerp(to, .5);
    if (heading && from.distanceTo(to) > 1.9) {
        const ahead = from.clone().addScaledVector(heading, Math.min(.85, from.distanceTo(to) * .14));
        for (const height of [.55, 2.1, -2.1, 5]) {
            const midpoint = mid.clone().add(new Vector3(0, height, 0));
            const curve = new CatmullRomCurve3([from, ahead, midpoint, to], false, 'centripetal');
            if (outsideBodies(ahead) && safe(curve))
                return curve;
        }
    }
    const distance = from.distanceTo(to);
    if (distance > 3) {
        const delta = to.clone().sub(from);
        const side = new Vector3(-delta.z, 0, delta.x).normalize().multiplyScalar(Math.min(.6, distance * .065));
        const lift = Math.min(1.6, distance * .15);
        const rise = from.clone().lerp(to, .33).add(side);
        const fall = from.clone().lerp(to, .70).addScaledVector(side, .5);
        rise.y += lift;
        fall.y -= lift * .26;
        const arc = new CatmullRomCurve3([from, rise, fall, to], false, 'centripetal');
        if (safe(arc))
            return arc;
    }
    for (const depth of [mid.z, maxZ, maxZ + 4, maxZ + 9]) {
        for (const height of [.8, 2.65, -2.65, 6.5, -6.5]) {
            const point = mid.clone();
            point.y += height;
            point.z = depth;
            const curve = new CatmullRomCurve3([from, point, to], false, 'centripetal');
            if (safe(curve))
                return curve;
        }
    }
    const nearest = bodies.reduce((a, b) => from.distanceTo(a.center) < from.distanceTo(b.center) ? a : b);
    const away = from.clone().sub(nearest.center).normalize().multiplyScalar(nearest.clearance + 3).add(nearest.center);
    for (const height of [4, -4, 8, -8]) {
        const clear = new Vector3(mid.x, mid.y + height, maxZ + 4);
        const curve = new CatmullRomCurve3([from, away, clear, to], false, 'centripetal');
        if (safe(curve))
            return curve;
    }
    return null;
}
export function planOrbit(from, to, center) {
    const a = from.clone().sub(center);
    const b = to.clone().sub(center);
    const start = a.length(), end = b.length();
    a.normalize();
    b.normalize();
    const arc = new Quaternion().setFromUnitVectors(a, b);
    return {
        getPointAt(progress) {
            return a.clone().applyQuaternion(new Quaternion().slerp(arc, progress))
                .multiplyScalar(start + (end - start) * progress).add(center);
        }
    };
}
export function planEarthApproach(from, center, direction, distance, { around = false, instant = false } = {}) {
    const radii = new Set([0, -1.15, 1.15, -2.3, 2.3].map(delta => Math.max(earthRadius * 1.7, Math.min(13, distance + delta))));
    for (const radius of radii) {
        const eye = center.clone().addScaledVector(direction, radius);
        if (!outsideBodies(eye))
            continue;
        if (instant)
            return { eye, path: null };
        if (around) {
            const orbit = planOrbit(from, eye, center);
            if (Array.from({ length: 181 }, (_, i) => orbit.getPointAt(i / 180)).every(outsideBodies))
                return { eye, path: orbit };
        }
        const path = planTravel(from, eye);
        if (path)
            return { eye, path };
    }
    return null;
}
