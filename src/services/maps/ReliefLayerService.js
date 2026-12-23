// The terrain close in: a MapLibre custom layer that draws the relief picture as stepped tones. The picture is only
// 4096 px across the whole earth, so enlarged it blurs; smoothing it and cutting it into steps at the screen's own
// resolution keeps every slope's edge sharp at any zoom.

const RAD = Math.PI / 180;
const RELIEF_URL = "/assets/relief.webp";
const PIXELS = 4096;
// The picture goes to the graphics card one strip a frame, so no frame waits on all of it.
const STRIPS = 16;
const CELLS = 96;
// How light level ground is in the picture, and how many steps run from black to white.
const FLAT_TONE = "0.882";
const STEPS_PER_TONE = "9.0";
const MIN_ZOOM = 4.8;
const FULL_ZOOM = 5.6;

const VERTEX = `
in vec2 a_at;
uniform float u_lng;
out vec2 v_at;
out vec3 v_pos;
const float HALF_TURN = 3.141592653589793;
void main() {
    v_at = a_at;
    float lng = (a_at.x - 0.5) * 2.0 * HALF_TURN;
    float lat = 2.0 * atan(exp((0.5 - a_at.y) * 2.0 * HALF_TURN)) - HALF_TURN / 2.0;
    v_pos = vec3(cos(lat) * sin(lng), sin(lat), cos(lat) * cos(lng));
    vec2 merc = a_at;
#ifndef GLOBE
    merc.x += floor(u_lng);
#endif
    gl_Position = projectTile(merc);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_at;
in vec3 v_pos;
uniform sampler2D u_relief;
uniform vec3 u_cam;
uniform bool u_flat;
uniform float u_show;
out vec4 color;
const float PX = ${PIXELS}.0;
// A smooth curve through the picture's pixels, in four reads.
float relief(vec2 at) {
    vec2 p = at * PX - 0.5;
    vec2 f = fract(p);
    vec2 i = p - f;
    vec2 g = 1.0 - f;
    vec2 w0 = g * g * g / 6.0;
    vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
    vec2 w3 = f * f * f / 6.0;
    vec2 w2 = 1.0 - w0 - w1 - w3;
    vec2 a = w0 + w1;
    vec2 b = w2 + w3;
    vec2 lo = (i - 0.5 + w1 / a) / PX;
    vec2 hi = (i + 1.5 + w3 / b) / PX;
    return a.y * (a.x * texture(u_relief, lo).r + b.x * texture(u_relief, vec2(hi.x, lo.y)).r) +
        b.y * (a.x * texture(u_relief, vec2(lo.x, hi.y)).r + b.x * texture(u_relief, hi).r);
}
void main() {
    if (!u_flat && dot(v_pos, u_cam) < 1.0) discard;
    float h = (relief(v_at) - ${FLAT_TONE}) * ${STEPS_PER_TONE} + 0.5;
    float edge = floor(h + 0.5);
    float w = max(fwidth(h), 1e-5);
    // Whole steps, with each edge one pixel soft.
    float level = edge - 0.5 + smoothstep(-0.75, 0.75, (h - edge) / w);
    float tone = clamp(0.46 + (level - 0.5) * 0.15, 0.0, 1.0);
    color = vec4(vec3(tone), 1.0) * u_show;
}`;

function attach(gl, program, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
}

function grid() {
    const points = [];
    for (let j = 0; j < CELLS; j++)
        for (let i = 0; i < CELLS; i++)
            for (const [x, y] of [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 0],
                [1, 1],
                [0, 1],
            ])
                points.push((i + x) / CELLS, (j + y) / CELLS);
    return new Float32Array(points);
}

export function createReliefLayer(id) {
    const programs = new Map(); // projection variant -> program and its locations
    let map = null;
    let mesh = null;
    let texture = null;
    let strip = null; // the next strip to send
    let sent = 0;
    let asked = false;

    // Decoded away from the main thread, a strip at a time.
    const ask = async () => {
        asked = true;
        const blob = await (await fetch(RELIEF_URL)).blob();
        const whole = await createImageBitmap(blob);
        const rows = PIXELS / STRIPS;
        for (let i = 0; i < STRIPS && map; i++) {
            const next = await createImageBitmap(whole, 0, i * rows, PIXELS, rows);
            await new Promise((done) => {
                strip = {image: next, done};
                if (map) map.triggerRepaint();
                else done();
            });
            next.close();
        }
        whole.close();
    };

    const sendStrip = (gl) => {
        if (!texture) {
            texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, PIXELS, PIXELS);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        }
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, sent * (PIXELS / STRIPS), gl.RED, gl.UNSIGNED_BYTE, strip.image);
        sent++;
        strip.done();
        strip = null;
        map.triggerRepaint();
    };

    // Null until the driver has built the program, which it does beside the main thread where it can.
    const programFor = (gl, shaderData) => {
        let known = programs.get(shaderData.variantName);
        if (known?.at) return known;
        if (!known) {
            const program = gl.createProgram();
            const source = `#version 300 es\n${shaderData.vertexShaderPrelude}\n${shaderData.define}\n${VERTEX}`;
            attach(gl, program, gl.VERTEX_SHADER, source);
            attach(gl, program, gl.FRAGMENT_SHADER, FRAGMENT);
            gl.linkProgram(program);
            known = {program, at: null};
            programs.set(shaderData.variantName, known);
        }
        const {program} = known;
        const beside = gl.getExtension("KHR_parallel_shader_compile");
        if (beside && !gl.getProgramParameter(program, beside.COMPLETION_STATUS_KHR)) {
            map.triggerRepaint();
            return null;
        }
        // Without it the plain relief below goes on showing.
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
        const names = [
            "u_projection_matrix",
            "u_projection_tile_mercator_coords",
            "u_projection_clipping_plane",
            "u_projection_transition",
            "u_projection_fallback_matrix",
            "u_relief",
            "u_cam",
            "u_lng",
            "u_flat",
            "u_show",
        ];
        const at = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)]));
        at.a_at = gl.getAttribLocation(program, "a_at");
        known.at = at;
        return known;
    };

    return {
        id,
        type: "custom",
        renderingMode: "2d",

        onAdd(m, gl) {
            map = m;
            mesh = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
            gl.bufferData(gl.ARRAY_BUFFER, grid(), gl.STATIC_DRAW);
        },

        onRemove(m, gl) {
            for (const {program} of programs.values()) gl.deleteProgram(program);
            programs.clear();
            gl.deleteBuffer(mesh);
            gl.deleteTexture(texture);
            map = null;
            strip?.done();
        },

        render(gl, args) {
            const zoom = map.getZoom();
            if (zoom < MIN_ZOOM) return;
            // Until the picture is here the plain relief layer below shows.
            if (!asked) ask().catch(() => {});
            if (strip) sendStrip(gl);
            const ready = programFor(gl, args.shaderData);
            if (sent < STRIPS || !ready) return;
            const {program, at} = ready;
            const p = args.defaultProjectionData;
            const c = map.getCenter();
            const t = map.transform;
            const far = 1 + (t.cameraToCenterDistance * 2 * Math.PI * Math.cos(c.lat * RAD)) / t.worldSize;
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
            gl.uniform1i(at.u_flat, map.getProjection()?.type === "globe" ? 0 : 1);
            gl.uniform1f(at.u_show, Math.min(1, (zoom - MIN_ZOOM) / (FULL_ZOOM - MIN_ZOOM)));
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.uniform1i(at.u_relief, 0);
            gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
            gl.enableVertexAttribArray(at.a_at);
            gl.vertexAttribPointer(at.a_at, 2, gl.FLOAT, false, 0, 0);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.disable(gl.DEPTH_TEST);
            gl.disable(gl.CULL_FACE);
            gl.drawArrays(gl.TRIANGLES, 0, CELLS * CELLS * 6);
        },
    };
}
