// Air-defense cover as see-through domes standing on the globe: a MapLibre custom layer that draws every dome
// in one instanced call. Positions upload only when the set changes, so a still map costs one draw.
const AZIMUTHS = 48;
const RINGS = 9;
const FLOATS = 10; // lng, lat, reach in radians, r, g, b, strength, then which parts of the rim show
// A neighbor joins outlines only when it is close to this dome's size and drawn as clearly; a wide faint one would
// leave the smaller with no edge at all.
const SWALLOW = 1.8;
const AS_CLEAR = 0.45;
const EARTH_KM = 6371;
const EARTH_M = 6371008.8;
const RAD = Math.PI / 180;

// `u_cam` is the camera in earth radii from the earth's center; it lights the dome and hides what is over
// the horizon. On the flat map domes lie flat and are lit from straight above.
const VERTEX = `
in vec2 a_dir;
in vec2 a_place;
in float a_reach;
in vec4 a_color;
in vec3 a_rim;
uniform vec3 u_cam;
uniform float u_lng;
out vec3 v_pos;
out vec3 v_normal;
out vec4 v_color;
out vec2 v_dir;
out float v_rim;
const float TURN = 6.283185307179586;
vec3 onEarth(float lng, float lat) {
    return vec3(cos(lat) * sin(lng), sin(lat), cos(lat) * cos(lng));
}
void main() {
    float az = a_dir.x;
    float up = a_dir.y;
    float reach = a_reach * cos(up);
    float lat0 = a_place.y;
    float lat = asin(clamp(sin(lat0) * cos(reach) + cos(lat0) * sin(reach) * cos(az), -1.0, 1.0));
    float lng = a_place.x + atan(sin(az) * sin(reach) * cos(lat0), cos(reach) - sin(lat0) * sin(lat));
    float height = sin(up) * min(a_reach * 0.8, 0.13);
    float bounded = clamp(lat, -1.4844, 1.4844);
    vec2 merc = vec2(lng / TURN + 0.5, 0.5 - log(tan(TURN / 8.0 + bounded / 2.0)) / TURN);
    vec3 zenith = onEarth(a_place.x, lat0);
    vec3 east = vec3(cos(a_place.x), 0.0, -sin(a_place.x));
    vec3 north = cross(zenith, east);
    v_normal = normalize((east * sin(az) + north * cos(az)) * cos(up) + zenith * sin(up));
    v_pos = onEarth(lng, lat) * (1.0 + height);
    v_color = a_color;
    v_dir = a_dir;
    int part = int(az / TURN * ${AZIMUTHS}.0 + 0.5) % ${AZIMUTHS};
    v_rim = mod(floor(a_rim[part / 16] / exp2(float(part % 16))), 2.0);
#ifdef GLOBE
    gl_Position = projectTileFor3D(merc, height * ${EARTH_M.toFixed(1)});
#else
    merc.x += floor(u_lng - merc.x + 0.5);
    gl_Position = projectTile(merc);
#endif
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_pos;
in vec3 v_normal;
in vec4 v_color;
in vec2 v_dir;
in float v_rim;
uniform vec3 u_cam;
uniform bool u_flat;
out vec4 color;
float line(float x, float step_, float px) {
    float d = abs(fract(x / step_ - 0.5) - 0.5) * step_;
    return 1.0 - smoothstep(0.0, 1.0, d / max(fwidth(x), 1e-6) - px);
}
void main() {
    vec3 up = normalize(v_pos);
    vec3 eye = u_flat ? up : normalize(u_cam - v_pos);
    if (!u_flat) {
        float b = dot(v_pos, eye);
        if (b < 0.0 && dot(v_pos, v_pos) - b * b < 0.9995) discard;
    }
    vec3 n = normalize(v_normal);
    float facing = abs(dot(n, eye));
    // Where a neighbor covers this rim, the two read as one shape.
    float rim = pow(1.0 - facing, 2.4) * mix(0.1, 1.0, v_rim);
    float ribs = max(line(v_dir.x, 0.5235988, 0.2) * step(v_dir.y, 1.2), line(v_dir.y, 0.5235988, 0.2)) * mix(0.25, 1.0, v_rim);
    float foot = (1.0 - smoothstep(1.4, 2.4, v_dir.y / max(fwidth(v_dir.y), 1e-6))) * v_rim;
    vec3 light = normalize(up + vec3(-0.35, 0.75, 0.2));
    float shine = pow(max(dot(reflect(-light, n), eye), 0.0), 18.0) * mix(0.3, 1.0, v_rim);
    float a = (mix(0.05, 0.1, v_rim) + 0.42 * rim + 0.08 * ribs + 0.34 * shine) * v_color.a;
    vec3 c = mix(v_color.rgb, vec3(1.0), 0.18 * ribs + 0.65 * shine + 0.25 * rim);
    a = mix(a, 0.06 + 0.8 * v_color.a, foot);
    color = vec4(c * a, a);
}`;

function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
}

function hemisphere() {
    const points = [];
    const at = (i, j) => points.push((i / AZIMUTHS) * Math.PI * 2, (j / RINGS) * (Math.PI / 2));
    for (let j = 0; j < RINGS; j++)
        for (let i = 0; i < AZIMUTHS; i++) {
            at(i, j);
            at(i + 1, j);
            at(i + 1, j + 1);
            at(i, j);
            at(i + 1, j + 1);
            at(i, j + 1);
        }
    return new Float32Array(points);
}

const onEarth = (lng, lat) => [Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng)];

// For each dome, one bit per azimuth in three 16-bit numbers: set where no other dome of the same color covers the rim.
function openRims(domes) {
    const set = domes.map((d) => {
        const reach = d.km / EARTH_KM;
        return {...d, reach, at: onEarth(d.lng * RAD, d.lat * RAD), cos: Math.cos(reach)};
    });
    return set.map((d, i) => {
        const near = set.filter(
            (o, j) =>
                j !== i &&
                o.color === d.color &&
                o.km <= d.km * SWALLOW &&
                o.strength >= d.strength * AS_CLEAR &&
                o.at[0] * d.at[0] + o.at[1] * d.at[1] + o.at[2] * d.at[2] >
                    Math.cos(Math.min(Math.PI, o.reach + d.reach)),
        );
        const bits = [0, 0, 0];
        const lng = d.lng * RAD;
        const lat = d.lat * RAD;
        const east = [Math.cos(lng), 0, -Math.sin(lng)];
        const north = [-Math.sin(lat) * Math.sin(lng), Math.cos(lat), -Math.sin(lat) * Math.cos(lng)];
        for (let k = 0; k < AZIMUTHS; k++) {
            const az = (k / AZIMUTHS) * Math.PI * 2;
            const s = Math.sin(d.reach);
            const e = Math.sin(az) * s;
            const n = Math.cos(az) * s;
            const p = d.at.map((v, axis) => v * d.cos + east[axis] * e + north[axis] * n);
            if (!near.some((o) => p[0] * o.at[0] + p[1] * o.at[1] + p[2] * o.at[2] > o.cos + 1e-7))
                bits[k >> 4] += 2 ** (k & 15);
        }
        return bits;
    });
}

export function createDomeLayer(id) {
    const programs = new Map(); // projection variant -> program and its locations
    let map = null;
    let mesh = null;
    let instances = null;
    let vertices = 0;
    let count = 0;
    let data = new Float32Array(0);
    let dirty = true;

    const programFor = (gl, shaderData) => {
        const known = programs.get(shaderData.variantName);
        if (known) return known;
        const program = gl.createProgram();
        const source = `#version 300 es\n${shaderData.vertexShaderPrelude}\n${shaderData.define}\n${VERTEX}`;
        gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, source));
        gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
        gl.linkProgram(program);
        const names = [
            "u_projection_matrix",
            "u_projection_tile_mercator_coords",
            "u_projection_clipping_plane",
            "u_projection_transition",
            "u_projection_fallback_matrix",
            "u_cam",
            "u_lng",
            "u_flat",
        ];
        const at = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]));
        for (const n of ["a_dir", "a_place", "a_reach", "a_color", "a_rim"]) at[n] = gl.getAttribLocation(program, n);
        programs.set(shaderData.variantName, {program, at});
        return programs.get(shaderData.variantName);
    };

    return {
        id,
        type: "custom",
        renderingMode: "2d",

        // Each dome is {lng, lat, km, color, strength}: `color` as #rrggbb, `strength` 0..1 how solid it looks.
        setDomes(domes) {
            count = domes.length;
            data = new Float32Array(count * FLOATS);
            const rims = openRims(domes);
            domes.forEach((d, i) => {
                const n = parseInt(d.color.slice(1), 16);
                data.set(
                    [
                        d.lng * RAD,
                        d.lat * RAD,
                        d.km / EARTH_KM,
                        ((n >> 16) & 255) / 255,
                        ((n >> 8) & 255) / 255,
                        (n & 255) / 255,
                        d.strength,
                        ...rims[i],
                    ],
                    i * FLOATS,
                );
            });
            dirty = true;
            map?.triggerRepaint();
        },

        onAdd(m, gl) {
            map = m;
            const points = hemisphere();
            vertices = points.length / 2;
            mesh = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
            gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
            instances = gl.createBuffer();
            dirty = true;
        },

        onRemove(m, gl) {
            for (const {program} of programs.values()) gl.deleteProgram(program);
            programs.clear();
            gl.deleteBuffer(mesh);
            gl.deleteBuffer(instances);
            map = null;
        },

        render(gl, args) {
            if (!count) return;
            const {program, at} = programFor(gl, args.shaderData);
            const p = args.defaultProjectionData;
            const flat = map.getProjection()?.type !== "globe";
            const c = map.getCenter();
            const t = map.transform;
            const radius = t.worldSize / (2 * Math.PI) / Math.cos(c.lat * RAD);
            const far = 1 + t.cameraToCenterDistance / radius;
            gl.useProgram(program);
            gl.uniformMatrix4fv(at.u_projection_matrix, false, p.mainMatrix);
            gl.uniformMatrix4fv(at.u_projection_fallback_matrix, false, p.fallbackMatrix);
            gl.uniform4f(at.u_projection_tile_mercator_coords, ...p.tileMercatorCoords);
            gl.uniform4f(at.u_projection_clipping_plane, ...p.clippingPlane);
            gl.uniform1f(at.u_projection_transition, p.projectionTransition);
            gl.uniform3f(
                at.u_cam,
                far * Math.cos(c.lat * RAD) * Math.sin(c.lng * RAD),
                far * Math.sin(c.lat * RAD),
                far * Math.cos(c.lat * RAD) * Math.cos(c.lng * RAD),
            );
            gl.uniform1f(at.u_lng, c.lng / 360 + 0.5);
            gl.uniform1i(at.u_flat, flat ? 1 : 0);

            gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
            gl.enableVertexAttribArray(at.a_dir);
            gl.vertexAttribPointer(at.a_dir, 2, gl.FLOAT, false, 0, 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, instances);
            if (dirty) {
                gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
                dirty = false;
            }
            const each = [
                [at.a_place, 2, 0],
                [at.a_reach, 1, 2],
                [at.a_color, 4, 3],
                [at.a_rim, 3, 7],
            ];
            for (const [loc, size, offset] of each) {
                gl.enableVertexAttribArray(loc);
                gl.vertexAttribPointer(loc, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
                gl.vertexAttribDivisor(loc, 1);
            }
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.disable(gl.DEPTH_TEST);
            gl.disable(gl.CULL_FACE);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices, count);
            // MapLibre's own attributes are never instanced.
            for (const [loc] of each) gl.vertexAttribDivisor(loc, 0);
        },
    };
}
