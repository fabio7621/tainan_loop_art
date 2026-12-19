import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const AO_SCALE = 0.5
const GRAIN_TILE_SIZE = 512
const GRAIN_FRAMES_PER_SECOND = 14
const CLOUD_TILE_SIZE = 256
const CLOUD_CONTRAST = 0.19
/** 雲霧飄動的快慢：1 是原速，0 是靜止。 */
const MIST_SPEED = 1

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

/** 只靠深度圖估算環境遮蔽，不必把場景再畫一次。 */
const OCCLUSION_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform mat4 uProjection;
  uniform mat4 uProjectionInverse;
  uniform vec2 uTexel;
  uniform float uRadius;

  const int SAMPLE_COUNT = 12;

  /* 對齊深度圖的像素中心，否則斜面會因取樣偏移出現橫條紋 */
  vec3 readViewPosition(vec2 screenUv) {
    vec2 depthSize = vec2(textureSize(tDepth, 0));
    vec2 uv = (floor(screenUv * depthSize) + 0.5) / depthSize;
    vec4 clip = uProjectionInverse * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return clip.xyz / clip.w;
  }

  vec3 pickFlatterSlope(vec3 forward, vec3 backward) {
    return abs(forward.z) < abs(backward.z) ? forward : backward;
  }

  void main() {
    if (texture2D(tDepth, vUv).r >= 1.0) {
      gl_FragColor = vec4(1.0);
      return;
    }
    vec3 position = readViewPosition(vUv);
    vec2 stepX = vec2(uTexel.x, 0.0);
    vec2 stepY = vec2(0.0, uTexel.y);
    vec3 slopeX = pickFlatterSlope(readViewPosition(vUv + stepX) - position, position - readViewPosition(vUv - stepX));
    vec3 slopeY = pickFlatterSlope(readViewPosition(vUv + stepY) - position, position - readViewPosition(vUv - stepY));
    vec3 normal = normalize(cross(slopeX, slopeY));

    vec2 screenRadius = uRadius * vec2(uProjection[0][0], uProjection[1][1]) * 0.5 / -position.z;
    float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
    float occlusion = 0.0;
    for (int i = 0; i < SAMPLE_COUNT; i++) {
      float reach = (float(i) + 0.5) / float(SAMPLE_COUNT);
      float angle = spin + float(i) * 2.3999632;
      vec2 sampleUv = vUv + vec2(cos(angle), sin(angle)) * reach * screenRadius;
      if (any(lessThan(sampleUv, vec2(0.0))) || any(greaterThan(sampleUv, vec2(1.0)))) continue;
      vec3 toSample = readViewPosition(sampleUv) - position;
      float distanceToSample = length(toSample) + 1e-4;
      float facing = max(dot(toSample / distanceToSample, normal) - 0.1, 0.0);
      occlusion += facing * smoothstep(uRadius * 1.6, uRadius * 0.2, distanceToSample);
    }
    float visibility = clamp(1.0 - occlusion * 2.0 / float(SAMPLE_COUNT), 0.3, 1.0);
    gl_FragColor = vec4(vec3(visibility), 1.0);
  }
`

const OCCLUSION_BLUR_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tOcclusion;
  uniform sampler2D tDepth;
  uniform vec2 uTexel;
  uniform vec2 uClipRange;

  float readLinearDepth(vec2 uv) {
    float depth = texture2D(tDepth, uv).r;
    return uClipRange.x * uClipRange.y / (uClipRange.y - depth * (uClipRange.y - uClipRange.x));
  }

  void main() {
    float centerDepth = readLinearDepth(vUv);
    float total = 0.0;
    float weightSum = 0.0;
    for (int x = 0; x < 4; x++) {
      for (int y = 0; y < 4; y++) {
        vec2 uv = vUv + (vec2(float(x), float(y)) - 1.5) * uTexel;
        float weight = exp(-abs(readLinearDepth(uv) - centerDepth) * 1.2);
        total += texture2D(tOcclusion, uv).r * weight;
        weightSum += weight;
      }
    }
    gl_FragColor = vec4(vec3(total / max(weightSum, 1e-4)), 1.0);
  }
`

/** 顯影：色調、紙色背景、環境遮蔽、白霧，最後撒上底片顆粒。 */
const DEVELOP_FRAGMENT = /* glsl */ `
  #include <tonemapping_pars_fragment>
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tOcclusion;
  uniform sampler2D tGrain;
  uniform sampler2D tCloud;
  uniform vec3 uPaper;
  uniform vec3 uBackdrop;
  uniform vec3 uHazeColor;
  uniform float uMistSeconds;
  uniform float uAspect;
  uniform float uOpenness;
  uniform float uColumnHaze;
  uniform float uClosingHaze;
  uniform float uFinaleTextTop;
  uniform float uWhiteout;
  uniform float uIsPortrait;
  uniform vec2 uGrainOffset;
  uniform float uGrainScale;
  uniform float uGrainStrength;

  vec3 gradeColor(vec3 linearColor) {
    vec3 display = sRGBTransferOETF(vec4(NeutralToneMapping(linearColor), 1.0)).rgb;
    float luminance = dot(display, vec3(0.299, 0.587, 0.114));
    vec3 saturated = mix(vec3(luminance), display, 1.04);
    vec3 lifted = saturated * 0.955 + vec3(0.04, 0.034, 0.026);
    return lifted;
  }

  float readCloud(vec2 position) {
    return texture2D(tCloud, position).r;
  }

  /* 和島的自轉同方向，繞著畫面中心轉 */
  vec2 orbitIsland(vec2 position, float radiansPerSecond) {
    float angle = uMistSeconds * radiansPerSecond;
    return mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * position;
  }

  /* 大團的霧和細碎的霧絲以不同速度繞島，再被另一層雲紋推擠，才會捲動變形而不是整片平移。
     縱向壓扁成俯視的橢圓，霧看起來貼著地面流動 */
  float measureMist() {
    vec2 ground = (vUv - 0.5) * vec2(uAspect, 1.7);
    vec2 current = orbitIsland(ground, 0.02) * 0.5;
    vec2 rise = vec2(0.011, -0.007) * uMistSeconds;
    vec2 curl = vec2(readCloud(current + rise), readCloud(current.yx - rise + 0.43)) - 0.5;
    float billow = readCloud(orbitIsland(ground, 0.045) * 0.42 + curl * 0.3);
    float wisp = readCloud(orbitIsland(ground, 0.075) * 0.95 + curl * 0.4 + 0.27);
    return billow * 0.66 + wisp * 0.34;
  }

  /* 手機版的雲霧強度：1 是純白，0 是沒有雲霧 */
  const float PORTRAIT_GLOW_STRENGTH = 0.6;

  /* 遠景時從四個角落湧進來的雲霧，下緣較大。飄到島上的霧會散掉，中央的木環一直看得清楚；
     最靠角落的地方霧不會散開，小字才有地方落腳 */
  float measureCornerGlow(float mist) {
    vec2 reach = mix(vec2(0.54, 0.54), vec2(0.36, 0.4), smoothstep(0.35, 0.65, vUv.y));
    if (uIsPortrait > 0.5) reach = vec2(0.75, 0.3);
    float fromCorner = length(min(vUv, 1.0 - vUv) / reach);
    float fromIsland = length((vUv - 0.5) / vec2(0.34, 0.42));
    float drifting = smoothstep(1.35, 0.2, fromCorner + (0.5 - mist) * 1.9) * smoothstep(0.42, 1.05, fromIsland);
    float settled = smoothstep(1.0, 0.4, fromCorner + (0.5 - mist) * 0.5);
    float glow = max(drifting, settled);
    return uIsPortrait > 0.5 ? glow * PORTRAIT_GLOW_STRENGTH : glow;
  }

  /* 停在一站時，文案那一側的白霧；左緣也留一道給直排索引 */
  float measureColumnHaze(float mist) {
    float along = uIsPortrait > 0.5 ? 1.0 - vUv.y : vUv.x;
    float start = uIsPortrait > 0.5 ? 0.36 : 0.5;
    float column = smoothstep(start, start + 0.16, along + (mist - 0.5) * 0.14) * 0.95;
    float indexEdge = uIsPortrait > 0.5 ? 0.0 : smoothstep(0.1, 0.01, vUv.x) * 0.85;
    return max(column, indexEdge);
  }

  /* 直式收尾的木環特寫，從結語上緣往下漸濃的白霧 */
  float measureClosingHaze(float mist) {
    float below = 1.0 - vUv.y - uFinaleTextTop + (mist - 0.5) * 0.12;
    return smoothstep(-0.17, -0.01, below) * 0.93;
  }

  void main() {
    vec4 scene = texture2D(tScene, vUv);
    vec3 subject = gradeColor(scene.rgb / max(scene.a, 1e-4));
    vec3 color = mix(mix(uPaper, uBackdrop, uOpenness), subject, scene.a);

    float occlusion = texture2D(tOcclusion, vUv).r;
    float occlusionStrength = mix(1.0, scene.a, smoothstep(0.4, 0.5, scene.a));
    color *= mix(vec3(1.0), mix(vec3(0.42, 0.35, 0.3), vec3(1.0), occlusion), occlusionStrength);

    float mist = measureMist();
    float haze = max(measureCornerGlow(mist) * uOpenness, measureColumnHaze(mist) * uColumnHaze);
    haze = max(haze, measureClosingHaze(mist) * uClosingHaze);
    color = mix(color, uHazeColor, max(haze, uWhiteout));

    vec3 grain = texture2D(tGrain, gl_FragCoord.xy / uGrainScale + uGrainOffset).rgb - 0.5;
    float luminance = dot(color, vec3(0.299, 0.587, 0.114));
    float response = mix(1.15, 0.72, smoothstep(0.35, 1.0, luminance));
    color += (grain.r + (grain - grain.r) * 0.32) * uGrainStrength * response;

    gl_FragColor = vec4(color, 1.0);
  }
`

/**
 * haze 控制白霧：openness 是遠景的程度（四角雲霧與較深的底色），
 * columnHaze 是文案側的霧，closingHaze 是直式收尾時結語底下的霧，whiteout 是開場的全白。
 */
export function createFilmPipeline(renderer, { colors, haze, grainStrength, isGrainMoving }) {
  const sceneTarget = createSceneTarget()
  const occlusionTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const blurredOcclusionTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const quad = new FullScreenQuad()

  const occlusionMaterial = createScreenMaterial(OCCLUSION_FRAGMENT, {
    tDepth: sceneTarget.depthTexture,
    uProjection: new THREE.Matrix4(),
    uProjectionInverse: new THREE.Matrix4(),
    uTexel: new THREE.Vector2(),
    uRadius: 4.2,
  })
  const blurMaterial = createScreenMaterial(OCCLUSION_BLUR_FRAGMENT, {
    tOcclusion: occlusionTarget.texture,
    tDepth: sceneTarget.depthTexture,
    uTexel: new THREE.Vector2(),
    uClipRange: new THREE.Vector2(),
  })
  const developMaterial = createScreenMaterial(DEVELOP_FRAGMENT, {
    toneMappingExposure: 1,
    tScene: sceneTarget.texture,
    tOcclusion: blurredOcclusionTarget.texture,
    tGrain: createGrainTexture(),
    tCloud: createCloudTexture(),
    uPaper: parseDisplayColor(colors.paper),
    uBackdrop: parseDisplayColor(colors.backdrop),
    uHazeColor: parseDisplayColor(colors.haze),
    uMistSeconds: 0,
    uAspect: 1,
    uOpenness: 1,
    uColumnHaze: 0,
    uClosingHaze: 0,
    uFinaleTextTop: 1,
    uWhiteout: 1,
    uIsPortrait: 0,
    uGrainOffset: new THREE.Vector2(),
    uGrainScale: GRAIN_TILE_SIZE,
    uGrainStrength: grainStrength,
  })

  let grainTick = -1

  function resize(width, height, pixelRatio) {
    const pixelWidth = Math.round(width * pixelRatio)
    const pixelHeight = Math.round(height * pixelRatio)
    const occlusionWidth = Math.ceil(pixelWidth * AO_SCALE)
    const occlusionHeight = Math.ceil(pixelHeight * AO_SCALE)
    sceneTarget.setSize(pixelWidth, pixelHeight)
    occlusionTarget.setSize(occlusionWidth, occlusionHeight)
    blurredOcclusionTarget.setSize(occlusionWidth, occlusionHeight)
    occlusionMaterial.uniforms.uTexel.value.set(1 / occlusionWidth, 1 / occlusionHeight)
    blurMaterial.uniforms.uTexel.value.set(1 / occlusionWidth, 1 / occlusionHeight)
    developMaterial.uniforms.uAspect.value = width / height
    developMaterial.uniforms.uGrainScale.value = GRAIN_TILE_SIZE * Math.max(1, pixelRatio * 0.72)
  }

  function setLayout(isPortrait, finaleTextTop) {
    developMaterial.uniforms.uIsPortrait.value = isPortrait ? 1 : 0
    developMaterial.uniforms.uFinaleTextTop.value = finaleTextTop
  }

  function updateHaze(elapsedSeconds) {
    const { uniforms } = developMaterial
    uniforms.uOpenness.value = haze.openness
    uniforms.uColumnHaze.value = haze.columnHaze
    uniforms.uClosingHaze.value = haze.closingHaze
    uniforms.uWhiteout.value = haze.whiteout
    if (isGrainMoving) uniforms.uMistSeconds.value = elapsedSeconds * MIST_SPEED
  }

  function render(scene, camera, elapsedSeconds) {
    renderer.setRenderTarget(sceneTarget)
    renderer.clear()
    renderer.render(scene, camera)
    renderOcclusion(camera)
    updateHaze(elapsedSeconds)
    if (isGrainDue(elapsedSeconds)) advanceGrain(elapsedSeconds)
    drawQuad(developMaterial, null)
  }

  function renderOcclusion(camera) {
    occlusionMaterial.uniforms.uProjection.value.copy(camera.projectionMatrix)
    occlusionMaterial.uniforms.uProjectionInverse.value.copy(camera.projectionMatrixInverse)
    blurMaterial.uniforms.uClipRange.value.set(camera.near, camera.far)
    drawQuad(occlusionMaterial, occlusionTarget)
    drawQuad(blurMaterial, blurredOcclusionTarget)
  }

  /** 顆粒每秒換 14 次，接近底片放映的節奏，比每格都換安靜。 */
  function advanceGrain(elapsedSeconds) {
    grainTick = toGrainTick(elapsedSeconds)
    developMaterial.uniforms.uGrainOffset.value.set(Math.random(), Math.random())
  }

  function isGrainDue(elapsedSeconds) {
    return isGrainMoving && toGrainTick(elapsedSeconds) !== grainTick
  }

  function drawQuad(material, target) {
    quad.material = material
    renderer.setRenderTarget(target)
    quad.render(renderer)
  }

  return { resize, setLayout, render, isGrainDue }
}

function toGrainTick(elapsedSeconds) {
  return Math.floor(elapsedSeconds * GRAIN_FRAMES_PER_SECOND)
}

function createSceneTarget() {
  const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  return new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2, depthTexture })
}

function createScreenMaterial(fragmentShader, uniformValues) {
  const uniforms = Object.fromEntries(Object.entries(uniformValues).map(([name, value]) => [name, { value }]))
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
}

/** 紙色直接以螢幕顯示值混合，確保背景和 CSS 的米白完全一致。 */
function parseDisplayColor(hexColor) {
  const value = Number.parseInt(hexColor.slice(1), 16)
  return new THREE.Vector3((value >> 16) & 255, (value >> 8) & 255, value & 255).divideScalar(255)
}

/** 高斯雜訊再輕微柔化，顆粒才會結成團，不像電視雪花。 */
function createGrainTexture() {
  const size = GRAIN_TILE_SIZE
  const rawNoise = Float32Array.from({ length: size * size * 3 }, sampleGaussian)
  const pixels = new Uint8Array(size * size * 4)
  const readNoise = (x, y, channel) => rawNoise[(((y + size) % size) * size + ((x + size) % size)) * 3 + channel]

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pixelIndex = (y * size + x) * 4
      for (let channel = 0; channel < 3; channel++) {
        const neighbors =
          readNoise(x - 1, y, channel) + readNoise(x + 1, y, channel) + readNoise(x, y - 1, channel) + readNoise(x, y + 1, channel)
        const clumped = readNoise(x, y, channel) * 0.72 + neighbors * 0.26
        pixels[pixelIndex + channel] = THREE.MathUtils.clamp(128 + clumped * 46, 0, 255)
      }
      pixels[pixelIndex + 3] = 255
    }
  }

  const texture = new THREE.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function sampleGaussian() {
  return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(Math.PI * 2 * Math.random())
}

/** 可無縫拼接的柔和雲紋。濃淡統一校正過，每次載入的霧量才會差不多。 */
function createCloudTexture() {
  const size = CLOUD_TILE_SIZE
  const octaves = [4, 8, 16, 32].map((cellCount) => createPeriodicNoise(cellCount))
  const densities = Float32Array.from({ length: size * size }, (_, i) => {
    const u = (i % size) / size
    const v = Math.floor(i / size) / size
    return octaves.reduce((density, readOctave, octave) => density + readOctave(u, v) * 0.5 ** octave, 0)
  })
  const average = densities.reduce((sum, density) => sum + density, 0) / densities.length
  const variance = densities.reduce((sum, density) => sum + (density - average) ** 2, 0) / densities.length
  const contrast = CLOUD_CONTRAST / Math.sqrt(variance)
  const pixels = new Uint8ClampedArray(size * size * 4)
  densities.forEach((density, i) => pixels.fill((0.5 + (density - average) * contrast) * 255, i * 4, i * 4 + 4))
  const texture = new THREE.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function createPeriodicNoise(cellCount) {
  const values = Float32Array.from({ length: cellCount * cellCount }, Math.random)
  const readValue = (x, y) => values[(y % cellCount) * cellCount + (x % cellCount)]
  return (u, v) => {
    const x = Math.floor(u * cellCount)
    const y = Math.floor(v * cellCount)
    const blendX = THREE.MathUtils.smoothstep(u * cellCount - x, 0, 1)
    const blendY = THREE.MathUtils.smoothstep(v * cellCount - y, 0, 1)
    const near = THREE.MathUtils.lerp(readValue(x, y), readValue(x + 1, y), blendX)
    const far = THREE.MathUtils.lerp(readValue(x, y + 1), readValue(x + 1, y + 1), blendX)
    return THREE.MathUtils.lerp(near, far, blendY)
  }
}
