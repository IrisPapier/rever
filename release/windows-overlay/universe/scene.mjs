// SPDX-License-Identifier: AGPL-3.0-only
import * as T from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import GlowMesh from './vendor/globe-atmosphere.js';
import { polar2Cartesian, cartesian2Polar } from './vendor/globe-coordinates.js';
import { continents, domains, domain } from './domains.mjs';
import { canMoveFreeFlight, freeFlightRadius, initialEarthYaw, outsideBodies, overviewRoutes, overviewView, planEarthApproach, planTravel } from './navigation.mjs';
const asset = name => new URL('./assets/' + name, import.meta.url).href;
const TAU = 2 * Math.PI;
const restingFov = 42;
const routeSamples = 336;
const wakeDuration = 600;
const overviewBrightness = 1.10;
const homeShade = { palindrome: .73, poetry: .76, acrostic: .64, lipogram: .69, wordplay: .61, motto: .48, personal: .63 };
const portraitAspect = .86;
const freeKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const vec = (x, y, z) => new T.Vector3(x, y, z);
const turnStep = Math.PI / 16;
const viewSteps = Object.freeze({ left: [-turnStep, 0, 1], right: [turnStep, 0, 1], up: [0, -turnStep, 1], down: [0, turnStep, 1], in: [0, 0, .86], out: [0, 0, 1 / .86] });
function seeded(seed) {
    return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
}
const ease = t => t * t * (3 - 2 * t);
const vertex = `
attribute float size; attribute float strength; varying float power;
uniform float pixels; uniform float fade;
#ifdef STARDUST_TRAIL
attribute float along;
uniform float routeProgress;
uniform float guided;
#endif
void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
gl_PointSize=clamp(size*pixels/max(1.,-p.z),1.,92.);power=strength*fade;
#ifdef STARDUST_TRAIL
float lead=along-routeProgress;
float wake=smoothstep(-.43,-.12,lead);
float lit=1.-smoothstep(.01,.20,lead);
float front=exp(-19.*abs(lead-.14));
power*=mix(1.,wake*(.77+.51*lit+1.10*front),guided);
#endif
}`;
const fragment = `
uniform vec3 hue; varying float power;
void main(){float r=length(gl_PointCoord-.5)*2.; if(r>1.)discard;
float alpha=exp(-5.8*r*r)*power; gl_FragColor=vec4(hue,alpha);}`;
const dustFragment = `
uniform vec3 hue; varying float power;
void main(){
  vec2 p=gl_PointCoord-.5; float r=dot(p,p)*4.;
  float wisps=.59+.23*sin(17.*p.x+4.*sin(8.*p.y))+.18*sin(23.*p.y-9.*p.x);
  float alpha=exp(-3.9*r)*max(0.,1.-r)*power*wisps;
  gl_FragColor=vec4(hue,alpha);
}`;
function particles(xyz, sizes, light, color, scale = 1, gas = false) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('size', new T.Float32BufferAttribute(sizes, 1));
    geo.setAttribute('strength', new T.Float32BufferAttribute(light, 1));
    const mat = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: gas ? dustFragment : fragment, transparent: true, depthWrite: false,
        blending: T.AdditiveBlending, uniforms: { pixels: { value: 500 * scale }, hue: { value: new T.Color(color) }, fade: { value: 1 } } });
    const p = new T.Points(geo, mat);
    p.userData.scale = scale;
    return p;
}
function privateStarPosition(id) {
    let hash = 2166136261;
    for (const character of id)
        hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
    const rand = seeded(hash), angle = rand() * TAU, radius = .48 + rand() * .66;
    return [radius * Math.cos(angle), radius * .74 * Math.sin(angle) + .04, .09 + rand() * .64];
}
function starfield() {
    const rand = seeded(91459), xyz = [], sizes = [], light = [];
    for (let i = 0; i < 5200; i++) {
        const angle = rand() * TAU, cos = 2 * rand() - 1, r = 6 + Math.pow(rand(), .53) * 110, sin = Math.sqrt(1 - cos * cos);
        xyz.push(r * sin * Math.cos(angle), r * cos, r * sin * Math.sin(angle));
        sizes.push(.071 + Math.pow(rand(), 6) * .22);
        light.push(.24 + rand() * .62);
    }
    for (let i = 0; i < 1600; i++) {
        const angle = rand() * TAU, cos = 2 * rand() - 1, r = 64 + rand() * 42, sin = Math.sqrt(1 - cos * cos);
        xyz.push(r * sin * Math.cos(angle), r * cos, r * sin * Math.sin(angle));
        sizes.push(.085 + .045 * rand());
        light.push(.25 + .39 * rand() ** 1.8);
    }
    return particles(xyz, sizes, light, 0xcdd9ee);
}
function distantDust() {
    const rand = seeded(314027), xyz = [], sizes = [], light = [];
    const axis = vec(.43, .83, .18).normalize();
    const along = vec(0, 0, 1).cross(axis).normalize();
    const across = axis.clone().cross(along);
    const point = vec(0, 0, 0);
    for (let i = 0; i < 660; i++) {
        const a = rand() * TAU, r = 56 + rand() * 64;
        const cloud = .58 + .42 * Math.sin(3 * a + .8) ** 2;
        const latitude = .17 * gaussian(rand) + .08 * Math.sin(a * 2 + .4);
        point.copy(along).multiplyScalar(r * Math.cos(a)).addScaledVector(across, r * Math.sin(a))
            .addScaledVector(axis, r * latitude);
        xyz.push(point.x, point.y, point.z);
        const glow = i % 3 !== 0;
        sizes.push(glow ? 3.5 + rand() * 6 : .10 + rand() * .12);
        light.push(glow ? (.027 + rand() * .065) * cloud : (.27 + rand() * .35) * cloud);
    }
    return particles(xyz, sizes, light, 0x8f9fb9);
}
function foregroundDust() {
    const rand = seeded(72204), xyz = [], sizes = [], light = [];
    const { eye, target, fov } = overviewView(false);
    const forward = target.sub(eye).normalize();
    const across = vec(0, 0, 0).crossVectors(forward, vec(0, 1, 0)).normalize();
    const up = vec(0, 0, 0).crossVectors(across, forward);
    const lens = Math.tan(fov * Math.PI / 360);
    const point = vec(0, 0, 0);
    for (let i = 0; i < 124; i++) {
        const t = rand(), distance = 3.6 + rand() * 5;
        const widening = .11 + .13 * t;
        const horizontal = -1.45 + 1.58 * t + .12 * gaussian(rand);
        const height = -.74 + .27 * t + .13 * Math.sin(t * Math.PI) + widening * gaussian(rand);
        point.copy(eye).addScaledVector(forward, distance)
            .addScaledVector(across, distance * lens * horizontal)
            .addScaledVector(up, distance * lens * height);
        xyz.push(point.x, point.y, point.z);
        const glow = i % 4 !== 0;
        sizes.push(glow ? .18 + rand() * .53 : .024 + rand() * .048);
        light.push(glow ? .013 + rand() * .035 : .10 + rand() * .32);
    }
    return particles(xyz, sizes, light, 0xa0acbf, 1, true);
}
function sampleTrail(pointAt, count, seed, strength) {
    const rand = seeded(seed), positions = [], sizes = [], lights = [], phases = [];
    for (let i = 0; i < count; i++) {
        const t = (i + .12 + rand() * .76) / count;
        const point = pointAt(t);
        const glint = i % 7 === 0;
        const ridge = !glint && i % 3 === 0;
        const spread = glint ? .105 : ridge ? .023 : .072;
        positions.push(point.x + spread * gaussian(rand), point.y + spread * gaussian(rand), point.z + spread * gaussian(rand));
        const size = glint ? .045 + rand() * .065 : ridge ? .13 + rand() * .09 : .25 + rand() * .20;
        const light = glint ? .13 + rand() * .22 : ridge ? .061 + rand() * .082 : .023 + rand() * .039;
        sizes.push(size);
        const envelope = Math.sin(Math.PI * t) ** .58;
        const ripple = .7 + .3 * Math.sin(t * Math.PI * 5 + .3) ** 2;
        lights.push(envelope * ripple * strength * light);
        phases.push(t);
    }
    return { positions, sizes, lights, phases };
}
function trailCloud({ positions, sizes, lights, phases }, guided) {
    const cloud = particles(positions, sizes, lights, guided ? 0xc2d1e7 : 0xb4bfd0, 1, true);
    cloud.geometry.setAttribute('along', new T.Float32BufferAttribute(phases, 1));
    cloud.material.defines = { STARDUST_TRAIL: 1 };
    cloud.material.uniforms.routeProgress = { value: 0 };
    cloud.material.uniforms.guided = { value: Number(guided) };
    return cloud;
}
function overviewTrails() {
    const points = { positions: [], sizes: [], lights: [], phases: [] };
    overviewRoutes().forEach(({ curve, count, strength }, index) => {
        const data = sampleTrail(t => curve.getPointAt(t), count, 33451 + index * 921, strength);
        for (const key of Object.keys(points))
            points[key].push(...data[key]);
    });
    return trailCloud(points, false);
}
const galaxyProfiles = {
    palindrome: { star: 0xcfdbef, dust: 0x9faec6, core: 0xe9d3b8, spin: .105, glow: .48 },
    poetry: { star: 0xd2dbea, dust: 0x9aaec8, core: 0xe9d7bd, spin: -.076, glow: .51 },
    acrostic: { star: 0xd5d3cd, dust: 0xa39889, core: 0xe9d6bf, spin: .066, glow: .41 },
    lipogram: { star: 0xc5d9e1, dust: 0x91adb5, core: 0xc8c9ce, spin: -.116, glow: .08 },
    wordplay: { star: 0xd7d8e5, dust: 0xa5a1b4, core: 0xe9dac8, spin: .099, glow: .32 },
    motto: { star: 0xe0d9cb, dust: 0xb2a191, core: 0xf1dbbf, spin: .084, glow: .48 },
    personal: { star: 0xacbdd7, dust: 0x8899b9, core: 0xc5d8e7, spin: -.087, glow: .25 }
};
function gaussian(rand) {
    return rand() + rand() + rand() + rand() - 2;
}
function galaxyCoordinates(spec, rand, i) {
    const id = spec.id, jitter = gaussian(rand), depth = gaussian(rand);
    const d = rand() ** .77, angle = rand() * TAU;
    if (id === 'acrostic') {
        const x = (rand() * 2 - 1) * (1.08 - .4 * rand());
        const thickness = .35 + .13 * Math.max(0, 1 - Math.abs(x));
        const y = jitter * thickness * .87;
        const z = depth * (.045 + .15 * Math.exp(-14 * x * x)) + (i % 2 ? -.019 : .019);
        return [x, y, z];
    }
    if (id === 'motto') {
        const distance = rand() ** 2.3, cos = rand() * 2 - 1, sin = Math.sqrt(1 - cos * cos);
        return [distance * sin * Math.cos(angle), distance * .79 * cos, distance * sin * Math.sin(angle) * .76];
    }
    if (id === 'lipogram') {
        const a = .27 + angle * .84;
        const radius = .73 + jitter * (.08 + .10 * Math.sin(a) ** 2) + .065 * Math.sin(a * 2);
        return [radius * Math.cos(a) - .085, radius * Math.sin(a), depth * .16];
    }
    if (id === 'wordplay') {
        const side = i % 2 ? 1 : -1;
        const a = side * (.24 + 5.5 * d) + jitter * .64;
        const tidal = i % 7 === 0;
        return [side * .38 + d * (tidal ? .81 : .58) * Math.cos(a), side * .105 + d * .65 * Math.sin(a),
            depth * (tidal ? .33 : .14) + side * .13];
    }
    if (id === 'palindrome' && i % 7 < 2)
        return [jitter * .67, depth * .105, gaussian(rand) * .09];
    const openness = id === 'poetry' ? 2.7 : id === 'personal' ? 3.42 : 3.9;
    const radius = id === 'personal' ? .32 + d * .68 : d;
    const a = i % spec.arms * TAU / spec.arms + openness * radius + jitter * (.25 + .52 * d);
    return [radius * Math.cos(a), radius * Math.sin(a), depth * (id === 'poetry' ? .26 : .15) * (1 - .52 * d)];
}
function galaxy(spec, index) {
    const group = new T.Group(), disk = new T.Group();
    group.position.fromArray(spec.xyz);
    group.add(disk);
    disk.rotation.set(spec.tilt, 0, spec.roll, 'ZYX');
    const profile = galaxyProfiles[spec.id], rand = seeded(661 + index * 177), r = spec.radius;
    const layers = [];
    for (const dust of [false, true]) {
        const xyz = [], sizes = [], light = [], count = dust ? 380 : 1600;
        for (let i = 0; i < count; i++) {
            const [x, y, z] = galaxyCoordinates(spec, rand, i);
            xyz.push(r * x, r * y, r * z);
            sizes.push(dust ? .17 + rand() * .32 : .013 + rand() ** 2.5 * .054);
            const knots = .48 + .52 * Math.sin(x * 11 + y * 8) ** 2;
            const taper = spec.id === 'acrostic' ? .50 + .50 * (1 - Math.min(1, Math.abs(x))) : 1;
            light.push((dust ? (.052 + rand() * .12) * knots : .25 + rand() * .59) * taper);
        }
        layers.push(particles(xyz, sizes, light, dust ? profile.dust : profile.star, 1, dust));
    }
    const cores = spec.id === 'wordplay' ? [-.38 * r, -.105 * r, -.13 * r, .38 * r, .105 * r, .13 * r] : [0, 0, 0];
    const glow = particles(cores, cores.length === 6 ? [.38 * r, .37 * r] : [.52 * r], cores.length === 6 ? [profile.glow, profile.glow * .85] : [profile.glow], profile.core);
    disk.add(...layers, glow);
    group.userData = { disk, layers: [...layers, glow], spin: profile.spin, phase: index * 1.17, shade: 1 };
    return group;
}
function galaxyPhoto(spec, photo) {
    const r = spec.radius;
    const art = new T.Mesh(new T.PlaneGeometry(r * 2.35, r * 1.7), new T.ShaderMaterial({
        uniforms: { image: { value: photo }, tone: { value: new T.Color(0xd3d9e6) }, opacity: { value: .40 } },
        transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
        vertexShader: 'varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform sampler2D image;uniform vec3 tone;uniform float opacity;varying vec2 tex;void main(){vec3 s=texture2D(image,tex).rgb;float v=dot(s,vec3(.3,.5,.2));float mask=1.-smoothstep(.28,.51,length(tex-vec2(.5)));gl_FragColor=vec4(mix(tone,s,.20),v*mask*opacity);}'
    }));
    art.rotation.z = .72;
    return art;
}
const nurseries = {
    palindrome: { xyz: [-1.10, .46, .46], angle: -.35, spread: [.78, .30, .26], knots: [[-.28, 0], [.28, 0]], color: 0x9eabc5 },
    poetry: { xyz: [.82, .75, .28], angle: .60, spread: [.64, .49, .32], knots: [[0, 0]], color: 0x9bb1c5, photo: true },
    acrostic: { xyz: [1.14, -.32, .37], angle: 1.22, spread: [.69, .13, .25], knots: [[-.38, 0], [0, 0], [.34, 0]], color: 0xb8aa96 },
    lipogram: { xyz: [-.35, -.81, .31], angle: .22, spread: [.66, .36, .24], knots: [[-.33, .11], [.29, -.11]], color: 0x91b1b6, arc: true },
    wordplay: { xyz: [1.04, .34, .40], angle: -.62, spread: [.60, .38, .36], knots: [[-.3, -.1], [.26, .16], [.02, -.2]], color: 0xa6a2c1 },
    motto: { xyz: [-.91, -.54, .37], angle: .10, spread: [.36, .29, .25], knots: [[0, 0]], color: 0xc7ad92 }
};
function nursery(profile, index) {
    const rand = seeded(5341 + index * 51), p = [], s = [], l = [];
    const [width, height, depth] = profile.spread;
    for (let i = 0; i < 144; i++) {
        const knot = profile.knots[i % profile.knots.length];
        const a = rand() * (profile.arc ? 4.7 : TAU), d = profile.arc ? .75 + .24 * rand() : rand() ** .67;
        const center = profile.arc ? [0, 0] : knot;
        p.push(center[0] + width * d * Math.cos(a), center[1] + height * d * Math.sin(a), depth * gaussian(rand));
        s.push(.08 + rand() * .28);
        l.push(.045 + rand() * .14);
    }
    const n = new T.Group(), glow = new T.Group(), dust = particles(p, s, l, profile.color, 1, true);
    const cores = profile.knots.flatMap(([x, y]) => [x, y, 0]);
    glow.add(dust, particles(cores, profile.knots.map(() => .23), profile.knots.map(() => .78), 0xeaccaa));
    glow.rotation.z = profile.angle;
    n.add(glow);
    n.userData = { glow, dust };
    return n;
}
function createNurseryLayer(image) {
    const layer = new T.Mesh(new T.PlaneGeometry(1.58, 1.24), new T.ShaderMaterial({
        uniforms: { image: { value: image } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
        vertexShader: 'varying vec2 tex;void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `
      uniform sampler2D image; varying vec2 tex;
      void main(){
        vec3 sampleColor=texture2D(image,tex).rgb;
        float luminance=dot(sampleColor,vec3(.29,.55,.16));
        float edge=1.-smoothstep(.22,.50,length((tex-vec2(.50,.52))*vec2(1.,1.03)));
        float warm=smoothstep(-.03,.25,sampleColor.r-sampleColor.b);
        vec3 tone=mix(vec3(.40,.53,.70),vec3(.77,.63,.48),warm);
        gl_FragColor=vec4(mix(tone,sqrt(sampleColor),.25),edge*smoothstep(.02,.57,luminance)*.78);
      }`
    }));
    layer.position.z = -.12;
    return layer;
}
function releaseObject(obj) {
    const resources = new Set();
    obj.traverse(n => {
        if (n.geometry)
            resources.add(n.geometry);
        if (n.material)
            for (const material of [].concat(n.material))
                resources.add(material);
    });
    for (const resource of resources)
        resource.dispose();
}
function mapGeometry(countries, radius) {
    const paths = [], positions = [];
    for (const area of countries) {
        const path = new Path2D(), polys = area.geometry.type === 'Polygon' ? [area.geometry.coordinates] : area.geometry.coordinates;
        for (const poly of polys)
            for (const ring of poly) {
                let prior = null;
                ring.forEach(([lon, lat], i) => {
                    if (!i)
                        path.moveTo(lon, -lat);
                    else
                        path.lineTo(lon, -lat);
                    const p = polar2Cartesian(lat, lon, .002);
                    if (prior)
                        positions.push(prior.x * radius, prior.y * radius, prior.z * radius, p.x * radius, p.y * radius, p.z * radius);
                    prior = p;
                });
                path.closePath();
            }
        paths.push({ path, region: area.region });
    }
    return { paths, positions };
}
export async function createUniverse(host, labels, events, options = {}) {
    const loader = new T.TextureLoader();
    let earthTex, renderer;
    try {
        renderer = new T.WebGLRenderer({ antialias: !options.low, alpha: false, powerPreference: 'low-power' });
        earthTex = await loader.loadAsync(asset('earth.png'));
    }
    catch (error) {
        renderer === null || renderer === void 0 ? void 0 : renderer.dispose();
        renderer === null || renderer === void 0 ? void 0 : renderer.forceContextLoss();
        throw new Error('The Earth surface could not be initialized', { cause: error });
    }
    renderer.setClearColor(0x070b13);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(restingFov, 1, .045, 190);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = .085;
    controls.rotateSpeed = .42;
    controls.zoomSpeed = .65;
    controls.minDistance = 2.8;
    controls.maxDistance = 38;
    earthTex.colorSpace = T.SRGBColorSpace;
    earthTex.anisotropy = 4;
    const physical = new Map(), ray = new T.Raycaster();
    const field = starfield(), haze = distantDust(), foreground = foregroundDust();
    scene.add(field, haze, foreground);
    const starTrails = overviewTrails();
    const route = trailCloud({
        positions: new Float32Array(routeSamples * 3), sizes: new Float32Array(routeSamples),
        lights: new Float32Array(routeSamples), phases: new Float32Array(routeSamples)
    }, true);
    route.visible = false;
    route.frustumCulled = false;
    scene.add(starTrails, route);
    let wakeStart = 0, wakeOpacity = 0, overviewTrailMix = 1;
    function shadeOverviewTrails(mix) {
        overviewTrailMix = mix;
        starTrails.visible = mix > .015;
        starTrails.material.uniforms.fade.value = mix * (low ? .64 : 1) * overviewBrightness;
    }
    function hideRoute() {
        wakeStart = 0;
        route.visible = false;
    }
    function prepareRoute(path, target) {
        hideRoute();
        if (!path)
            return;
        const direction = target.clone().sub(path.getPointAt(0)).normalize();
        const side = vec(0, 0, 0).crossVectors(direction, camera.up).normalize();
        const data = sampleTrail(progress => {
            const docking = ease(T.MathUtils.clamp((progress - .60) / .4, 0, 1));
            const lift = .28 * Math.sin(2 * Math.PI * progress) - .88;
            // The guide runs below the flight path and curves into the destination.
            return path.getPointAt(progress).addScaledVector(camera.up, lift * (1 - docking))
                .addScaledVector(side, .57 * Math.sin(Math.PI * progress)).lerp(target, docking);
        }, routeSamples, 94592, 1.79);
        for (const [attribute, key] of [['position', 'positions'], ['size', 'sizes'], ['strength', 'lights'], ['along', 'phases']]) {
            const buffer = route.geometry.getAttribute(attribute);
            buffer.array.set(data[key]);
            buffer.needsUpdate = true;
        }
        route.material.uniforms.routeProgress.value = 0;
        route.material.uniforms.fade.value = 0;
        route.visible = true;
    }
    function updateRoute(time, position) {
        if (!route.visible)
            return;
        route.material.uniforms.routeProgress.value = position;
        const arrival = ease(T.MathUtils.clamp((time - .66) / .34, 0, 1));
        route.material.uniforms.fade.value = .98 * Math.min(1, time / .15) * (1 - .49 * arrival);
    }
    const earth = new T.Group(), radius = domains[0].radius;
    earth.position.fromArray(domains[0].xyz);
    scene.add(earth);
    physical.set('earth', earth);
    const geometry = new T.SphereGeometry(radius, options.low ? 48 : 80, options.low ? 32 : 48);
    geometry.rotateY(-Math.PI / 2);
    const globe = new T.Mesh(geometry, new T.MeshPhongMaterial({ map: earthTex, specular: 0x293137, shininess: 8 }));
    earth.add(globe);
    const sunlight = vec(-5, 5, 6);
    const atmosphere = new GlowMesh(geometry, { color: 0xa2d1f3, size: .058, coefficient: .5, power: 1.8, hollowRadius: radius,
        lightDirection: sunlight.clone().normalize() });
    earth.add(atmosphere);
    earth.rotation.y = initialEarthYaw;
    const ambient = new T.AmbientLight(0xc1c8df, .75);
    scene.add(ambient);
    const sun = new T.DirectionalLight(0xfff1df, 1.42);
    sun.position.copy(sunlight);
    scene.add(sun);
    const fill = new T.DirectionalLight(0xc0dbff, .38), fillOffset = vec(.28, .34, 0);
    scene.add(fill);
    let cloudMap, cloudShell, cloudRequest, disposed = false;
    function prepareEarthClouds() {
        if (cloudRequest || low)
            return;
        cloudRequest = loader.loadAsync(asset('earth-clouds.jpg')).then(texture => {
            if (disposed) {
                texture.dispose();
                return;
            }
            cloudMap = texture;
            cloudShell = new T.Mesh(geometry, new T.MeshPhongMaterial({ color: 0xe2eaf5, alphaMap: texture, transparent: true,
                opacity: .58, specular: 0x000000, depthWrite: false }));
            cloudShell.scale.setScalar(1.009);
            earth.add(cloudShell);
            schedule();
        }).catch(() => { });
    }
    let countries2D = [], mapState = 'loading', photoState = 'loading', photo;
    const mapDownload = new AbortController();
    const borders = new T.BufferGeometry();
    borders.setAttribute('position', new T.Float32BufferAttribute([], 3));
    const edges = new T.LineSegments(borders, new T.LineBasicMaterial({ color: 0xb5c7ce, transparent: true, opacity: .23 }));
    earth.add(edges);
    edges.visible = false;
    const context = document.createElement('canvas').getContext('2d');
    const galaxies = domains.slice(1);
    for (const [i, spec] of galaxies.entries()) {
        const g = galaxy(spec, i);
        physical.set(spec.id, g);
        scene.add(g);
    }
    function detailsChanged() {
        var _a;
        if (disposed)
            return;
        (_a = events.assetsChanged) === null || _a === void 0 ? void 0 : _a.call(events);
        schedule();
    }
    async function loadMap() {
        const timeout = setTimeout(() => mapDownload.abort(), 7000);
        try {
            const response = await fetch(asset('regions.json'), { signal: mapDownload.signal });
            if (!response.ok)
                throw Error('Map unavailable');
            const countries = await response.json();
            if (disposed)
                return;
            const { paths, positions } = mapGeometry(countries, radius);
            countries2D = paths;
            borders.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
            borders.computeBoundingSphere();
            mapState = paths.length && context ? 'ready' : 'failed';
        }
        catch {
            mapState = 'failed';
        }
        finally {
            clearTimeout(timeout);
            detailsChanged();
        }
    }
    async function loadSkyPhoto() {
        try {
            const texture = await loader.loadAsync(asset('m51.jpg'));
            if (disposed) {
                texture.dispose();
                return;
            }
            photo = texture;
            photo.colorSpace = T.SRGBColorSpace;
            const g = physical.get('poetry');
            g.userData.photo = galaxyPhoto(domain('poetry'), photo);
            g.userData.photo.material.uniforms.opacity.value = .40 * g.userData.shade;
            g.userData.disk.add(g.userData.photo);
            photoState = 'ready';
        }
        catch {
            photoState = 'failed';
        }
        detailsChanged();
    }
    const inside = new T.Group(), nurseriesById = new Map();
    scene.add(inside);
    inside.visible = false;
    for (const [index, [id, profile]] of Object.entries(nurseries).entries()) {
        const cloud = nursery(profile, index);
        cloud.visible = false;
        nurseriesById.set(id, cloud);
        inside.add(cloud);
    }
    let nurseryTexture, nurseryRequest;
    function positionNurseries() {
        const compact = host.clientWidth <= 730;
        for (const [id, cloud] of nurseriesById) {
            const [x, y, z] = nurseries[id].xyz;
            cloud.position.set(x * (compact ? .68 : 1), y * (compact ? .78 : 1), z);
            cloud.scale.setScalar(compact ? .74 : .91);
        }
    }
    function prepareNursery(id) {
        var _a;
        if (!((_a = nurseries[id]) === null || _a === void 0 ? void 0 : _a.photo) || nurseryRequest)
            return;
        nurseryRequest = loader.loadAsync(asset('ngc602.jpg')).then(texture => {
            if (disposed) {
                texture.dispose();
                return;
            }
            nurseryTexture = texture;
            nurseryTexture.colorSpace = T.SRGBColorSpace;
            nurseriesById.get(id).userData.glow.add(createNurseryLayer(texture));
            detailsChanged();
        }).catch(() => { });
    }
    const labelsList = [];
    function addTarget(obj, kind, id, r) {
        let hit;
        if (r) {
            hit = new T.Mesh(new T.SphereGeometry(r, 10, 7), new T.MeshBasicMaterial({ visible: false }));
            obj.add(hit);
            hit.userData = { kind, id };
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.hidden = true;
        b.className = 'celestial-label ' + kind;
        if (kind === 'destination')
            b.dataset.celestialId = id;
        const dot = document.createElement('i'), span = document.createElement('span');
        b.append(dot, span);
        labels.append(b);
        b.addEventListener('click', () => events.select(kind === 'continent' ? 'region' : kind, id));
        labelsList.push({ b, obj, hit, kind, id, r });
    }
    for (const d of domains)
        addTarget(physical.get(d.id), 'destination', d.id, d.radius);
    for (const [id, cloud] of nurseriesById)
        addTarget(cloud, 'nursery', id, .42);
    for (const [name, , lat, lon] of continents) {
        const mark = new T.Object3D(), { x, y, z } = polar2Cartesian(lat, lon);
        mark.position.set(x * radius, y * radius, z * radius);
        earth.add(mark);
        addTarget(mark, 'continent', name);
    }
    let starGroup = new T.Group();
    inside.add(starGroup);
    const scratch = new T.Vector3(), look = new T.Vector3(), normal = new T.Vector3(), previousEye = new T.Vector3();
    let active = 'home', flight = null, paused = false, low = !!options.low, reduced = !!options.reduced, frame = 0, prev = 0, lastDraw = 0;
    let overviewBeforeFlight = null;
    const heldKeys = new Set(), angles = new T.Euler(0, 0, 0, 'YXZ');
    const freeForward = vec(0, 0, 0), freeRight = vec(0, 0, 0), freeNext = vec(0, 0, 0), freeMotion = vec(0, 0, 0);
    let publicTitle = work => work.title;
    let stageLabel = 'en', personalName = '', selectedRegion = '', lastBatch = [], fadeStart = 0, retiring = null, drift = 0, birth = null;
    let publicLabel = value => value;
    const perf = { draws: 0, intervals: [], last: 0 };
    let framing = 0, portrait, skyAge = 0;
    function projection() {
        const w = host.clientWidth, h = host.clientHeight;
        if (!w || !h)
            return;
        const desktop = w > 730;
        camera.setViewOffset(w, h, desktop ? -w * .16 * framing : 0, desktop ? 0 : -h * (.075 + .045 * framing), w, h);
    }
    function resize() {
        const w = host.clientWidth, h = host.clientHeight;
        if (!w || !h)
            return;
        const narrow = w / h < portraitAspect;
        if (portrait !== undefined && portrait !== narrow && active === 'home' && !flight) {
            const before = overviewView(portrait), after = overviewView(narrow);
            const adapt = (eye, target) => {
                const distance = eye.distanceTo(target);
                const offset = eye.clone().sub(target).multiplyScalar(after.eye.distanceTo(after.target) / before.eye.distanceTo(before.target));
                if (distance < 1e-6)
                    return;
                offset.clampLength(controls.minDistance, controls.maxDistance);
                const adjustedTarget = target.clone().add(after.target).sub(before.target);
                const adjustedEye = offset.add(adjustedTarget);
                if (outsideBodies(adjustedEye)) {
                    target.copy(adjustedTarget);
                    eye.copy(adjustedEye);
                }
            };
            if (overviewBeforeFlight)
                adapt(overviewBeforeFlight.eye, overviewBeforeFlight.target);
            else {
                adapt(camera.position, controls.target);
                controls.update();
            }
            camera.fov = after.fov;
        }
        portrait = narrow;
        const pixelBudget = low ? 1550000 : 3200000;
        const ratio = Math.min(devicePixelRatio || 1, low ? 1 : w <= 730 ? 1.7 : 1.5, Math.sqrt(pixelBudget / (w * h)));
        const previousRatio = renderer.getPixelRatio();
        // Lower the ratio before growing the buffer. Raise it once the new dimensions are set.
        if (ratio < previousRatio)
            renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        if (ratio > previousRatio)
            renderer.setPixelRatio(ratio);
        projection();
        positionNurseries();
        scene.traverse(v => { var _a; if (v.isPoints && ((_a = v.material.uniforms) === null || _a === void 0 ? void 0 : _a.pixels))
            v.material.uniforms.pixels.value = h * renderer.getPixelRatio() * 1.17 * v.userData.scale; });
        schedule();
    }
    function view(id) {
        if (id === 'home')
            return overviewView(camera.aspect < portraitAspect);
        const target = physical.get(id).position.clone();
        const mobile = host.clientWidth <= 730;
        const eye = target.clone().add(id === 'earth' ? vec(.7, .6, mobile ? 9.2 : 7.7) : vec(.42, .52, mobile ? 4.65 : 3.75));
        return { target, eye, fov: restingFov };
    }
    function refreshLabels() {
        const zh = stageLabel === 'zh';
        for (const v of labelsList) {
            let text = v.kind === 'destination' ? domain(v.id)[zh ? 'zh' : 'en'] : v.kind === 'nursery' ? (zh ? '创生星云' : 'Stellar Nursery') : v.id;
            if (v.kind === 'destination' && v.id === 'personal' && personalName)
                text = personalName;
            if (v.kind === 'work') {
                const work = lastBatch.find(w => w.id === v.id);
                text = work ? publicTitle(work) : v.id;
            }
            if (v.kind === 'continent') {
                text = continents.find(r => r[0] === v.id)[zh ? 1 : 0];
                v.b.setAttribute('aria-pressed', String(v.id === selectedRegion));
            }
            if (v.kind !== 'work' && (v.id !== 'personal' || !personalName))
                text = publicLabel(text);
            v.width = 0;
            v.b.lastChild.textContent = text;
            v.b.setAttribute('aria-label', text);
            if (v.kind === 'work' || v.kind === 'destination')
                v.b.title = text;
            if (v.kind === 'work')
                v.b.dataset.private = String(active === 'personal');
        }
        schedule();
    }
    function regionAt(point) {
        var _a;
        const p = cartesian2Polar(earth.worldToLocal(point.clone()));
        return (_a = countries2D.find(a => context === null || context === void 0 ? void 0 : context.isPointInPath(a.path, p.lng, -p.lat, 'evenodd'))) === null || _a === void 0 ? void 0 : _a.region;
    }
    let pointedDestination = '', previewedDestination = '', labelTimeout = 0;
    function pointDestination(id = '') {
        clearTimeout(labelTimeout);
        labelTimeout = 0;
        if (pointedDestination === id)
            return;
        pointedDestination = id;
        host.classList.toggle('over-destination', Boolean(id));
        schedule();
    }
    function delayClearDestination() {
        if (pointedDestination && !labelTimeout)
            labelTimeout = setTimeout(() => pointDestination(), 160);
    }
    function previewDestination(id) {
        const next = active === 'home' && !flight && physical.has(id) ? id : '';
        if (next === previewedDestination)
            return;
        previewedDestination = next;
        schedule();
    }
    function rayAtPointer(e) {
        const box = renderer.domElement.getBoundingClientRect();
        ray.setFromCamera({ x: (e.clientX - box.left) / box.width * 2 - 1, y: 1 - (e.clientY - box.top) / box.height * 2 }, camera);
    }
    function pickTarget() {
        var _a;
        return (_a = ray.intersectObjects(labelsList.filter(v => v.hit && allowed(v)).map(v => v.hit), false)[0]) === null || _a === void 0 ? void 0 : _a.object.userData;
    }
    let down = null;
    function clearFreeFlightInput() {
        heldKeys.clear();
        if (down && renderer.domElement.hasPointerCapture(down.id))
            renderer.domElement.releasePointerCapture(down.id);
        down = null;
    }
    function enterFreeFlight() {
        if (overviewBeforeFlight || active !== 'home' || flight || paused)
            return false;
        overviewBeforeFlight = { eye: camera.position.clone(), target: controls.target.clone() };
        pointDestination();
        previewDestination();
        angles.setFromQuaternion(camera.quaternion);
        angles.z = 0;
        controls.enabled = false;
        down = null;
        return true;
    }
    function exitFreeFlight(restore = true) {
        if (!overviewBeforeFlight)
            return;
        const overview = overviewBeforeFlight;
        clearFreeFlightInput();
        overviewBeforeFlight = null;
        if (restore) {
            controls.target.copy(overview.target);
            camera.position.copy(overview.eye);
            controls.enableDamping = false;
            controls.update();
            controls.target.copy(overview.target);
            camera.position.copy(overview.eye);
            camera.lookAt(controls.target);
            controls.enableDamping = true;
            controls.enabled = true;
            schedule();
        }
    }
    function turnFreeFlight(dx, dy) {
        angles.y -= dx;
        angles.x = T.MathUtils.clamp(angles.x - dy, -Math.PI * .47, Math.PI * .47);
        camera.quaternion.setFromEuler(angles);
    }
    function freeFlightKey(code, pressed) {
        if (!overviewBeforeFlight || !freeKeys.has(code))
            return false;
        if (pressed && !paused && !document.hidden) {
            heldKeys.add(code);
            pointDestination();
            previewDestination();
        }
        else
            heldKeys.delete(code);
        schedule();
        return true;
    }
    function updateFreeFlight(dt) {
        const axis = (positive, negative) => Number(heldKeys.has(positive)) - Number(heldKeys.has(negative));
        const turn = axis('ArrowRight', 'ArrowLeft'), tilt = axis('ArrowDown', 'ArrowUp');
        if (turn || tilt)
            turnFreeFlight(turn * dt * 1.25, tilt * dt * 1.25);
        const forward = axis('KeyW', 'KeyS'), right = axis('KeyD', 'KeyA'), rise = axis('KeyE', 'KeyQ');
        if (!forward && !right && !rise)
            return;
        camera.getWorldDirection(freeForward);
        freeRight.crossVectors(freeForward, camera.up).normalize();
        freeMotion.copy(freeForward).multiplyScalar(forward).addScaledVector(freeRight, right).addScaledVector(camera.up, rise);
        freeNext.copy(camera.position).addScaledVector(freeMotion.normalize(), dt * 4).clampLength(0, freeFlightRadius);
        if (canMoveFreeFlight(camera.position, freeNext))
            camera.position.copy(freeNext);
    }
    function pd(e) {
        if (!e.isPrimary || e.button !== 0 || paused)
            return;
        down = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false };
        if (overviewBeforeFlight)
            renderer.domElement.setPointerCapture(e.pointerId);
    }
    function pm(e) {
        if (!down) {
            if (active === 'home' && !flight && !paused && e.pointerType === 'mouse') {
                rayAtPointer(e);
                const hit = pickTarget();
                if (hit)
                    pointDestination(hit.id);
                else
                    delayClearDestination();
            }
            return;
        }
        if (down.id !== e.pointerId)
            return;
        down.moved || (down.moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5);
        if (down.moved)
            pointDestination();
        if (overviewBeforeFlight && down.moved) {
            turnFreeFlight((e.clientX - down.lastX) * .005, (e.clientY - down.lastY) * .005);
            down.lastX = e.clientX;
            down.lastY = e.clientY;
            schedule();
        }
    }
    function pu(e) {
        if ((down === null || down === void 0 ? void 0 : down.id) !== e.pointerId)
            return;
        pm(e);
        const moved = down.moved;
        down = null;
        if (moved || flight)
            return;
        rayAtPointer(e);
        if (active === 'earth') {
            const p = ray.intersectObject(globe, false)[0];
            if (p) {
                const area = regionAt(p.point);
                if (continents.some(r => r[0] === area))
                    events.select('region', area);
            }
            return;
        }
        const found = pickTarget();
        if (found)
            events.select(found.kind, found.id);
    }
    renderer.domElement.addEventListener('pointerdown', pd);
    renderer.domElement.addEventListener('pointermove', pm);
    renderer.domElement.addEventListener('pointerup', pu);
    renderer.domElement.addEventListener('pointercancel', () => down = null);
    renderer.domElement.addEventListener('lostpointercapture', () => down = null);
    renderer.domElement.addEventListener('pointerleave', delayClearDestination);
    function followLabel(e) {
        var _a, _b, _c;
        const id = (_c = (_b = (_a = e.target).closest) === null || _b === void 0 ? void 0 : _b.call(_a, '[data-celestial-id]')) === null || _c === void 0 ? void 0 : _c.dataset.celestialId;
        if (id && active === 'home' && !flight)
            pointDestination(id);
    }
    labels.addEventListener('pointerover', followLabel);
    labels.addEventListener('pointerout', delayClearDestination);
    function allowed(v) {
        if (v.kind === 'continent')
            return active === 'earth' && (!flight || flight.regional);
        if (v.kind === 'nursery' && active !== v.id)
            return false;
        return !flight && (active === 'home' ? v.kind === 'destination' : active !== 'earth' && v.kind !== 'destination');
    }
    function drawLabels(w, h) {
        const visibleContinents = [], visibleCelestial = [];
        const inset = w <= 730 ? 10 : 28;
        for (const v of labelsList) {
            if (!allowed(v) || (active === 'home' && v.id !== (pointedDestination || previewedDestination))) {
                v.b.hidden = true;
                continue;
            }
            v.obj.getWorldPosition(scratch);
            if (v.kind === 'continent') {
                const facing = normal.copy(scratch).sub(earth.position).normalize().dot(look.copy(camera.position).sub(scratch).normalize());
                scratch.project(camera);
                if (facing < .14 || Math.abs(scratch.z) > 1) {
                    v.b.hidden = true;
                    continue;
                }
                visibleContinents.push({ v, facing, x: (scratch.x + 1) * w / 2, y: (1 - scratch.y) * h / 2 });
                continue;
            }
            const dist = camera.position.distanceTo(scratch);
            scratch.project(camera);
            const isEarth = v.kind === 'destination' && v.id === 'earth';
            const dy = isEarth ? h * v.r / (dist * Math.tan(camera.fov * Math.PI / 360)) * 0.49 + 10 :
                v.kind === 'destination' ? 12 : 9;
            const x = (scratch.x + 1) * w / 2, y = (1 - scratch.y) * h / 2 + dy;
            const earthCenter = physical.get('earth').position;
            const occluded = !isEarth && active === 'home' && ray.ray.set(camera.position, look.copy(v.obj.position).sub(camera.position).normalize())
                .distanceSqToPoint(earthCenter) < radius * radius && earthCenter.distanceTo(camera.position) < dist;
            const bottomInset = active === 'home' && !overviewBeforeFlight && w > 730 && x < w - 250 ? 27 : 57;
            v.b.hidden = occluded || scratch.z > 1 || scratch.z < -1 || x < inset || x > w - inset || y < 12 || y > h - bottomInset;
            if (!v.b.hidden)
                visibleCelestial.push({ v, x, y });
        }
        const occupied = [];
        visibleContinents.sort((a, b) => Number(b.v.id === selectedRegion) - Number(a.v.id === selectedRegion) || b.facing - a.facing);
        for (const { v, x, y } of visibleContinents) {
            if (!v.width) {
                v.b.hidden = false;
                v.width = v.b.offsetWidth;
                v.height = v.b.offsetHeight;
            }
            const left = x - v.width / 2, top = y - v.height / 2, right = x + v.width / 2, bottom = y + v.height / 2;
            const overlaps = occupied.some(b => left < b.right + 4 && right > b.left - 4 && top < b.bottom + 4 && bottom > b.top - 4);
            v.b.hidden = overlaps || left < 4 || right > w - 4 || top < 4 || bottom > h - 4;
            if (!v.b.hidden) {
                occupied.push({ left, right, top, bottom });
                v.b.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-50%)';
            }
        }
        const labelsInView = [];
        for (const { v, x, y } of visibleCelestial) {
            if (!v.width) {
                v.width = v.b.offsetWidth;
                v.height = v.b.offsetHeight;
            }
            const left = T.MathUtils.clamp(x - v.width / 2, 5, w - v.width - 5);
            const right = left + v.width;
            const top = [y, y + v.height + 5, y - v.height - 5, y + 2 * v.height + 8].find(candidate => candidate > 5 && candidate + v.height < h - 12 &&
                !labelsInView.some(box => left < box.right + 5 && right > box.left - 5 && candidate < box.bottom + 4 && candidate + v.height > box.top - 4));
            v.b.hidden = top === undefined;
            if (!v.b.hidden) {
                labelsInView.push({ left, right, top, bottom: top + v.height });
                v.b.style.transform = 'translate(' + Math.round(left) + 'px,' + Math.round(top) + 'px)';
            }
        }
    }
    function shadeGalaxies(destination = active, progress = 1, starting = null) {
        for (const spec of galaxies) {
            const galaxy = physical.get(spec.id).userData;
            const { layers, photo } = galaxy;
            const settled = destination === 'home' ? homeShade[spec.id] * overviewBrightness : destination === spec.id ? 1 : destination === 'earth' ? .40 : .25;
            const fade = starting ? T.MathUtils.lerp(starting.get(spec.id), settled, progress) : settled;
            galaxy.shade = fade;
            for (const layer of layers)
                layer.material.uniforms.fade.value = fade;
            if (photo)
                photo.material.uniforms.opacity.value = .40 * fade;
        }
    }
    function configure(id) {
        active = id;
        edges.visible = id === 'earth';
        inside.visible = !['home', 'earth'].includes(id);
        shadeOverviewTrails(Number(id === 'home'));
        for (const [nurseryId, cloud] of nurseriesById)
            cloud.visible = id === nurseryId;
        shadeGalaxies();
        if (inside.visible)
            inside.position.copy(physical.get(id).position);
        controls.minDistance = id === 'earth' ? radius * 1.22 : id === 'home' ? 8 : 2.1;
        controls.maxDistance = id === 'earth' ? 13 : id === 'home' ? 29 : 7.2;
    }
    function animate(t) {
        var _a, _b;
        frame = 0;
        if (paused || document.hidden)
            return;
        if (t - lastDraw < 1000 / (low ? 30 : 60) - 1) {
            schedule();
            return;
        }
        const dt = Math.min(.05, (t - prev) / 1000 || 0);
        prev = t;
        lastDraw = t;
        if (flight) {
            const x = T.MathUtils.clamp((t - flight.start) / flight.ms, 0, 1);
            const s = ease(x) + ((_a = flight.entrySpeed) !== null && _a !== void 0 ? _a : 0) * x * (1 - x) ** 2;
            previousEye.copy(camera.position);
            camera.position.copy(flight.path.getPointAt(s));
            if (dt)
                flight.velocity.copy(camera.position).sub(previousEye).multiplyScalar(1 / dt);
            controls.target.lerpVectors(flight.fromTarget, flight.to.target, s);
            camera.lookAt(flight.regional ? controls.target : flight.to.target);
            if (flight.fromLook && x < .64)
                camera.quaternion.slerp(flight.fromLook, 1 - ease(x / .64));
            updateRoute(x, s);
            framing = T.MathUtils.lerp(flight.fromFraming, flight.toFraming, s);
            camera.fov = T.MathUtils.lerp(flight.fromFov, flight.to.fov, s) + (flight.regional ? 0 : 4 * Math.sin(Math.PI * x) ** 2);
            if (flight.light) {
                shadeGalaxies(flight.id, s, flight.light);
                shadeOverviewTrails(T.MathUtils.lerp(flight.fromOverview, Number(flight.id === 'home'), s));
            }
            projection();
            if (x >= 1)
                finish(true);
        }
        else if (overviewBeforeFlight)
            updateFreeFlight(dt);
        else
            controls.update();
        if (wakeStart) {
            const age = (performance.now() - wakeStart) / wakeDuration;
            if (age >= 1)
                hideRoute();
            else
                route.material.uniforms.fade.value = wakeOpacity * (1 - ease(age));
        }
        const brightness = T.MathUtils.lerp(overviewBrightness, 1, framing);
        ambient.intensity = .75 * brightness;
        field.material.uniforms.fade.value = brightness;
        fill.intensity = .38 + .84 * framing;
        fill.position.copy(camera.position).sub(earth.position).normalize().add(fillOffset);
        const drifting = !reduced && active !== 'earth' && (!low || active !== 'personal');
        if (drifting) {
            if (active === 'home' && !flight) {
                earth.rotation.y += dt * .088;
                if (cloudShell)
                    cloudShell.rotation.y -= dt * .024;
            }
            const spinStep = dt * (low ? .65 : 1);
            skyAge += spinStep;
            for (const spec of galaxies) {
                const body = physical.get(spec.id);
                const { disk, spin, phase } = body.userData;
                disk.rotateZ(spinStep * spin);
                body.rotation.x = .041 * (Math.sin(skyAge * .36 + phase) - Math.sin(phase));
                body.rotation.y = .033 * (Math.sin(skyAge * .28 + phase) - Math.sin(phase));
            }
            const cloud = nurseriesById.get(active);
            if (inside.visible && cloud) {
                drift += dt;
                cloud.userData.glow.rotation.z = nurseries[active].angle + .09 * Math.sin(drift * .48);
                cloud.userData.dust.material.uniforms.fade.value = (nurseries[active].photo && ((_b = nurseryTexture === null || nurseryTexture === void 0 ? void 0 : nurseryTexture.image) === null || _b === void 0 ? void 0 : _b.width) ? .69 : .94) + .06 * Math.sin(drift * 1.1);
            }
        }
        if (fadeStart) {
            const blend = reduced ? 1 : Math.min(1, (t - fadeStart) / 380);
            const stars = starGroup.children.find(child => child.isPoints);
            if (stars)
                stars.material.uniforms.fade.value = blend;
            if (retiring)
                retiring.material.uniforms.fade.value = retiring.userData.fade * (1 - blend);
            if (blend === 1) {
                fadeStart = 0;
                if (retiring) {
                    inside.remove(retiring);
                    releaseObject(retiring);
                    retiring = null;
                }
            }
        }
        if (birth) {
            const age = Math.min(1, (t - birth.start) / 470);
            birth.light.setX(birth.index, ease(age));
            birth.light.needsUpdate = true;
            if (age === 1)
                birth = null;
        }
        if (cloudShell)
            cloudShell.visible = !low && camera.position.distanceToSquared(earth.position) < 31 ** 2;
        renderer.render(scene, camera);
        drawLabels(host.clientWidth, host.clientHeight);
        if (perf.last && t - perf.last < 500)
            perf.intervals.push(t - perf.last);
        if (perf.intervals.length > 300)
            perf.intervals.shift();
        perf.last = t;
        perf.draws++;
        if (flight || wakeStart || fadeStart || birth || drifting || heldKeys.size)
            schedule();
    }
    let suspendedAt = 0;
    function schedule() {
        if (!frame && !paused && !document.hidden)
            frame = requestAnimationFrame(animate);
    }
    function syncAnimation() {
        if (paused || document.hidden) {
            if (overviewBeforeFlight)
                clearFreeFlightInput();
            if (frame)
                cancelAnimationFrame(frame);
            frame = 0;
            suspendedAt || (suspendedAt = performance.now());
        }
        else {
            if (suspendedAt) {
                const now = performance.now();
                if (flight)
                    flight.start += now - Math.max(suspendedAt, flight.start);
                if (fadeStart)
                    fadeStart += now - Math.max(suspendedAt, fadeStart);
                if (birth)
                    birth.start += now - Math.max(suspendedAt, birth.start);
                suspendedAt = 0;
                prev = now;
            }
            schedule();
        }
        perf.last = 0;
    }
    function finish(leaveWake = false) {
        if (!flight)
            return;
        const f = flight;
        flight = null;
        if (leaveWake && route.visible) {
            wakeStart = performance.now();
            wakeOpacity = route.material.uniforms.fade.value;
        }
        else
            hideRoute();
        camera.position.copy(f.to.eye);
        controls.target.copy(f.to.target);
        framing = f.toFraming;
        camera.fov = f.to.fov;
        projection();
        configure(f.id);
        controls.enabled = true;
        controls.enableDamping = false;
        controls.update();
        camera.position.copy(f.to.eye);
        controls.target.copy(f.to.target);
        camera.lookAt(controls.target);
        controls.enableDamping = true;
        if (f.id === 'earth')
            markRegion(f.region);
        if (!f.silent)
            events.arrive(f.id, { centeredRegion: f.region });
        schedule();
    }
    function directionToRegion(name) {
        const continent = continents.find(entry => entry[0] === name);
        if (!continent)
            return null;
        const p = polar2Cartesian(continent[2], continent[3]);
        return vec(p.x, p.y, p.z).applyQuaternion(earth.quaternion);
    }
    function navigate(id, { instant = false, silent = false, region = '' } = {}) {
        var _a, _b, _c, _d;
        if (id !== 'home' && !physical.has(id))
            return;
        prepareNursery(id);
        const fromLook = camera.quaternion.clone();
        exitFreeFlight(false);
        pointDestination();
        previewDestination();
        const to = view(id), from = camera.position.clone(), fromTarget = controls.target.clone();
        const immediate = instant || reduced;
        const direction = id === 'earth' && directionToRegion(region);
        const approach = direction && planEarthApproach(from, to.target, direction, to.eye.distanceTo(to.target), { instant: immediate });
        if (approach)
            to.eye = approach.eye;
        const speed = (_b = (_a = flight === null || flight === void 0 ? void 0 : flight.velocity) === null || _a === void 0 ? void 0 : _a.length()) !== null && _b !== void 0 ? _b : 0;
        const heading = speed > .2 ? flight.velocity.clone().divideScalar(speed) : null;
        const path = immediate ? null : heading ? (_c = planTravel(from, to.eye, heading)) !== null && _c !== void 0 ? _c : approach === null || approach === void 0 ? void 0 : approach.path :
            approach ? approach.path : planTravel(from, to.eye);
        const length = (_d = path === null || path === void 0 ? void 0 : path.getLength()) !== null && _d !== void 0 ? _d : 0;
        const ms = T.MathUtils.clamp(1630 + length * 43, 1760, 2500);
        const aligned = heading && path && path.getPointAt(.004).sub(from).normalize().dot(heading) > .75;
        const entrySpeed = aligned && length > .1 ? Math.min(1.4, speed * ms / 1000 / length) : 0;
        flight = { id, region: approach ? region : '', start: performance.now(), ms, fromTarget, fromLook, to, path, silent, velocity: vec(0, 0, 0),
            entrySpeed, fromFov: camera.fov, fromFraming: framing, toFraming: id === 'home' ? 0 : 1, fromOverview: overviewTrailMix };
        if (!immediate)
            flight.light = new Map(galaxies.map(spec => [spec.id, physical.get(spec.id).userData.shade]));
        prepareRoute(path, to.target);
        controls.enabled = false;
        for (const v of labelsList)
            v.b.hidden = true;
        if (!silent)
            events.depart(id);
        if (path)
            schedule();
        else
            finish();
    }
    function setWorks(items, { transition = true } = {}) {
        lastBatch = items;
        birth = null;
        for (let i = labelsList.length - 1; i >= 0; i--)
            if (labelsList[i].kind === 'work') {
                labelsList.splice(i, 1)[0].b.remove();
            }
        if (retiring) {
            inside.remove(retiring);
            releaseObject(retiring);
            retiring = null;
        }
        const old = starGroup.children.find(c => c.isPoints);
        if (old && transition && !reduced) {
            starGroup.remove(old);
            inside.add(old);
            retiring = old;
            old.userData.fade = old.material.uniforms.fade.value;
        }
        inside.remove(starGroup);
        releaseObject(starGroup);
        starGroup = new T.Group();
        inside.add(starGroup);
        const coords = [], sizes = [], light = [];
        let index = 0;
        for (const w of items) {
            const layout = [[.07, .76, .26], [.97, .45, .05], [.63, -.36, .67], [-.48, -.60, .57], [-.83, .03, .18], [1.35, -.25, -.25]];
            const a = active === 'personal' ? privateStarPosition(w.id) : layout[index % layout.length];
            const anchor = new T.Group();
            anchor.position.fromArray(a);
            starGroup.add(anchor);
            addTarget(anchor, 'work', w.id, .115);
            coords.push(...a);
            sizes.push(.103);
            light.push(1);
            index++;
        }
        fadeStart = transition && !reduced && (items.length || retiring) ? performance.now() : 0;
        if (items.length) {
            const stars = particles(coords, sizes, light, active === 'personal' ? 0xd4e7ff : 0xffe5ad, 1.1);
            starGroup.add(stars);
            stars.material.uniforms.pixels.value = host.clientHeight * renderer.getPixelRatio() * 1.17 * 1.1;
            if (fadeStart)
                stars.material.uniforms.fade.value = 0;
        }
        refreshLabels();
    }
    function lightNewStar(id) {
        var _a;
        if (reduced || active !== 'personal')
            return;
        const index = lastBatch.findIndex(work => work.id === id);
        if (index < 0)
            return;
        const light = (_a = starGroup.children.find(child => child.isPoints)) === null || _a === void 0 ? void 0 : _a.geometry.getAttribute('strength');
        if (!light)
            return;
        birth = { light, index, start: performance.now() };
        light.setX(index, .025);
        light.needsUpdate = true;
        schedule();
    }
    function markRegion(name) {
        selectedRegion = name !== null && name !== void 0 ? name : '';
        for (const v of labelsList)
            if (v.kind === 'continent')
                v.b.setAttribute('aria-pressed', String(v.id === selectedRegion));
    }
    function focusRegion(name) {
        var _a;
        if (active !== 'earth')
            return;
        const direction = directionToRegion(name);
        markRegion(direction ? name : '');
        if (!direction) {
            if (flight === null || flight === void 0 ? void 0 : flight.regional) {
                flight = null;
                controls.enabled = true;
            }
            schedule();
            return;
        }
        const from = camera.position.clone(), target = earth.position.clone(), distance = from.distanceTo(target);
        const options = { around: true, instant: reduced };
        const approach = (_a = planEarthApproach(from, target, direction, distance, options)) !== null && _a !== void 0 ? _a : planEarthApproach(from, target, direction, distance, { instant: true });
        if (!approach)
            return;
        const { eye, path } = approach;
        flight = { id: 'earth', region: name, regional: true, fromTarget: controls.target.clone(), to: { target, eye, fov: restingFov }, start: performance.now(), ms: 760,
            velocity: vec(0, 0, 0),
            path, silent: true, fromFov: camera.fov, fromFraming: framing, toFraming: framing };
        controls.enabled = false;
        if (path)
            schedule();
        else
            finish();
    }
    const viewSpherical = new T.Spherical();
    const viewOffset = new T.Vector3();
    function adjustView(command) {
        if (paused || overviewBeforeFlight || (flight && !flight.regional))
            return;
        if (command === 'reset') {
            navigate(active, { instant: true, silent: true, region: selectedRegion });
            return;
        }
        if (flight === null || flight === void 0 ? void 0 : flight.regional) {
            flight = null;
            controls.enabled = true;
        }
        const [azimuth, polar, zoom] = viewSteps[command];
        viewSpherical.setFromVector3(viewOffset.copy(camera.position).sub(controls.target));
        viewSpherical.theta += azimuth;
        viewSpherical.phi = T.MathUtils.clamp(viewSpherical.phi + polar, .075, Math.PI - .075);
        viewSpherical.radius = T.MathUtils.clamp(viewSpherical.radius * zoom, controls.minDistance, controls.maxDistance);
        camera.position.copy(viewOffset.setFromSpherical(viewSpherical)).add(controls.target);
        controls.update();
        schedule();
    }
    function resetPerf() { perf.draws = 0; perf.intervals = []; perf.last = 0; }
    function applyOptions() {
        field.geometry.setDrawRange(0, low ? 1800 : field.geometry.getAttribute('position').count);
        haze.geometry.setDrawRange(0, low ? 150 : haze.geometry.getAttribute('position').count);
        foreground.geometry.setDrawRange(0, low ? 36 : foreground.geometry.getAttribute('position').count);
        shadeOverviewTrails(overviewTrailMix);
        for (const spec of galaxies) {
            const [stars, dust] = physical.get(spec.id).userData.layers;
            stars.geometry.setDrawRange(0, low ? 650 : 1600);
            dust.geometry.setDrawRange(0, low ? 120 : 380);
        }
        prepareEarthClouds();
        resize();
    }
    host.prepend(renderer.domElement);
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    applyOptions();
    const home = view('home');
    camera.position.copy(home.eye);
    camera.fov = home.fov;
    projection();
    controls.target.copy(home.target);
    configure('home');
    controls.update();
    const lastClearEye = camera.position.clone();
    controls.addEventListener('change', () => {
        if (!flight && !overviewBeforeFlight) {
            if (outsideBodies(camera.position))
                lastClearEye.copy(camera.position);
            else {
                camera.position.copy(lastClearEye);
                camera.lookAt(controls.target);
            }
        }
        schedule();
    });
    const lost = e => { e.preventDefault(); events.lost(); };
    renderer.domElement.addEventListener('webglcontextlost', lost);
    document.addEventListener('visibilitychange', syncAnimation);
    syncAnimation();
    void loadMap();
    void loadSkyPhoto();
    return { navigate, skip: finish, setWorks, lightNewStar, focusRegion, adjustView,
        enterFreeFlight, exitFreeFlight, freeFlightKey, clearFreeFlightInput,
        get freeFlight() { return Boolean(overviewBeforeFlight); },
        previewDestination,
        get landPicking() { return mapState === 'ready'; },
        get mapLoading() { return mapState === 'loading'; },
        get skyImage() { return photoState === 'ready'; },
        get missingDetails() { return mapState === 'failed' || photoState === 'failed'; },
        get nurseryImage() { var _a; return Boolean(((_a = nurseries[active]) === null || _a === void 0 ? void 0 : _a.photo) && nurseryTexture); },
        language(s, name = '', title = publicTitle, label = publicLabel) { stageLabel = s; personalName = name; publicTitle = title; publicLabel = label; refreshLabels(); }, pause(v) { if (v !== paused) {
            paused = v;
            syncAnimation();
        } },
        options(v) { low = v.low; reduced = v.reduced; applyOptions(); if (reduced) {
            finish();
            hideRoute();
        } },
        resetPerf, metrics() {
            var _a, _b;
            return { position: camera.position.toArray(), target: controls.target.toArray(), orientation: camera.quaternion.toArray(), active, flying: !!flight,
                freeFlight: Boolean(overviewBeforeFlight), routeVisible: route.visible && route.material.uniforms.fade.value > .025, overviewTrails: starTrails.visible,
                routeProgress: route.visible ? route.material.uniforms.routeProgress.value : null, flightDurationMs: (_a = flight === null || flight === void 0 ? void 0 : flight.ms) !== null && _a !== void 0 ? _a : null,
                earthRotation: earth.quaternion.toArray(),
                galaxyRotations: Object.fromEntries(galaxies.map(spec => [spec.id, physical.get(spec.id).userData.disk.quaternion.toArray()])),
                fov: camera.fov, newStarLighting: Boolean(birth), entrySpeed: (_b = flight === null || flight === void 0 ? void 0 : flight.entrySpeed) !== null && _b !== void 0 ? _b : 0,
                frames: perf.draws, intervals: [...perf.intervals], calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
                geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, pixelRatio: renderer.getPixelRatio(),
                context: renderer.getContext().getParameter(renderer.getContext().VERSION) };
        },
        dispose() {
            disposed = true;
            clearTimeout(labelTimeout);
            host.classList.remove('over-destination');
            labels.removeEventListener('pointerover', followLabel);
            labels.removeEventListener('pointerout', delayClearDestination);
            if (overviewBeforeFlight)
                clearFreeFlightInput();
            mapDownload.abort();
            cancelAnimationFrame(frame);
            observer.disconnect();
            controls.removeEventListener('change', schedule);
            controls.dispose();
            document.removeEventListener('visibilitychange', syncAnimation);
            renderer.domElement.removeEventListener('webglcontextlost', lost);
            releaseObject(scene);
            photo === null || photo === void 0 ? void 0 : photo.dispose();
            nurseryTexture === null || nurseryTexture === void 0 ? void 0 : nurseryTexture.dispose();
            cloudMap === null || cloudMap === void 0 ? void 0 : cloudMap.dispose();
            earthTex.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            renderer.domElement.remove();
            labels.replaceChildren();
        } };
}
