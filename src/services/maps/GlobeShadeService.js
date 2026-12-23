// Lights the globe: a shaded limb, a thin blue edge, a halo and a ring of degree ticks around it.
// It is one full-screen quad drawn with the map's own frame, so it costs no extra repaint.
import {safeMap} from "../../utils/maps/SafeMapUtility.js";

export const GLOBE_SHADE_ID = "globe-shade";
const EARTH_TAU = 2 * Math.PI;

const VERTEX = `#version 300 es
in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 u_center;
uniform float u_radius;
uniform float u_px;
uniform float u_near;
out vec4 o_color;

const vec3 EDGE = vec3(0.46, 0.66, 1.0);
const vec3 HALO = vec3(0.24, 0.46, 1.0);
const float TAU = 6.28318530718;

void main() {
    vec2 p = (gl_FragCoord.xy - u_center) / u_radius;
    float d = length(p);
    float aa = 1.2 * u_px / u_radius;
    vec3 color = vec3(0.0);
    float alpha = 0.0;

    if (d < 1.0) {
        float facing = sqrt(max(0.0, 1.0 - d * d));
        vec3 n = vec3(p, facing);
        float lit = dot(n, normalize(vec3(-0.42, 0.62, 0.66)));
        float limb = pow(1.0 - facing, 2.2) * 0.62;
        float side = smoothstep(0.62, -0.55, lit) * 0.52 * u_near;
        alpha = 1.0 - (1.0 - limb) * (1.0 - side);
        float rim = pow(d, 44.0) * (0.14 + 0.34 * smoothstep(-0.5, 0.75, lit));
        float sheen = pow(max(0.0, lit), 5.0) * 0.05 * u_near;
        color = EDGE * (rim + sheen);
        alpha = min(1.0, alpha + rim * 0.35);
    } else {
        float out_d = d - 1.0;
        vec2 dir = p / d;
        float sun = 0.55 + 0.45 * smoothstep(-0.7, 0.9, dot(dir, normalize(vec2(-0.55, 0.83))));
        float glow = exp(-out_d * 85.0) * 0.5 + exp(-out_d * 13.0) * 0.13;
        color = HALO * glow * sun;
        alpha = glow * sun * 0.4;

        // Degree ring: a tick every 5 degrees, longer every 30.
        float turn = atan(p.x, p.y) / TAU * 72.0;
        float cell = abs(fract(turn + 0.5) - 0.5) / 72.0 * TAU * d;
        float major = step(abs(fract(turn / 6.0 + 0.5) - 0.5), 0.09);
        float len = mix(0.008, 0.017, major);
        float tick = smoothstep(aa, 0.0, cell - 0.35 * aa) * step(1.034, d) * step(d, 1.034 + len);
        float line = smoothstep(aa, 0.0, abs(d - 1.034) - 0.2 * aa);
        float ink = max(tick * mix(0.34, 0.62, major), line * 0.26) * u_near;
        color += EDGE * ink;
        alpha = min(1.0, alpha + ink * 0.5);
    }
    o_color = vec4(color, alpha);
}`;

function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || "shader");
    return shader;
}

// Where the globe's outline sits on screen, in CSS pixels. The camera looks straight down, so the
// outline is a circle around the padded center.
export function globeOutline(map) {
    const t = map.transform;
    const lat = (map.getCenter().lat * Math.PI) / 180;
    const radius = t.worldSize / EARTH_TAU / Math.max(0.05, Math.cos(lat));
    const eye = t.cameraToCenterDistance + radius;
    const outline = (t.cameraToCenterDistance * radius) / Math.sqrt(eye * eye - radius * radius);
    return {x: t.centerPoint.x, y: t.centerPoint.y, radius: outline};
}

function shadeLayer() {
    let program, buffer, vao, uniforms;
    let owner = null;
    return {
        id: GLOBE_SHADE_ID,
        type: "custom",
        renderingMode: "2d",
        onAdd(map, gl) {
            owner = map;
            program = gl.createProgram();
            gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
            gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
            gl.linkProgram(program);
            uniforms = Object.fromEntries(
                ["u_center", "u_radius", "u_px", "u_near"].map((n) => [n, gl.getUniformLocation(program, n)]),
            );
            vao = gl.createVertexArray();
            gl.bindVertexArray(vao);
            buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
            const at = gl.getAttribLocation(program, "a_pos");
            gl.enableVertexAttribArray(at);
            gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
            gl.bindVertexArray(null);
        },
        onRemove(_map, gl) {
            gl.deleteProgram(program);
            gl.deleteBuffer(buffer);
            gl.deleteVertexArray(vao);
        },
        render(gl) {
            const projection = owner?.getProjection?.()?.type;
            if (projection !== "globe") return;
            const {width, height} = owner.transform;
            const ratio = gl.drawingBufferWidth / width;
            const {x, y, radius} = globeOutline(owner);
            // Shading by light direction fades out close in, where only a patch of the globe is in view.
            const near = Math.min(1, Math.max(0, 1.9 - (2 * radius) / Math.hypot(width, height)));
            gl.useProgram(program);
            gl.bindVertexArray(vao);
            gl.disable(gl.DEPTH_TEST);
            gl.disable(gl.STENCIL_TEST);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            gl.uniform2f(uniforms.u_center, x * ratio, (height - y) * ratio);
            gl.uniform1f(uniforms.u_radius, radius * ratio);
            gl.uniform1f(uniforms.u_px, ratio);
            gl.uniform1f(uniforms.u_near, near);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.bindVertexArray(null);
        },
    };
}

export function addGlobeShade(map) {
    safeMap(map, (m) => {
        if (!m.getLayer(GLOBE_SHADE_ID)) m.addLayer(shadeLayer());
    });
}
