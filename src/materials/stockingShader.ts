import * as THREE from 'three';
import { StockingPreset } from './presets';
import { getWeaveTextures } from './weaveTextures';

export interface StockingShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uColor: THREE.IUniform<THREE.Color>;
  uSheenColor: THREE.IUniform<THREE.Color>;
  uMap: THREE.IUniform<THREE.Texture>;
  uNormalMap: THREE.IUniform<THREE.Texture>;
  uAlphaMap: THREE.IUniform<THREE.Texture>;
  uUseAlphaMap: THREE.IUniform<number>;
  uRepeat: THREE.IUniform<THREE.Vector2>;
  uDenier: THREE.IUniform<number>;
  uSheenIntensity: THREE.IUniform<number>;
  uSideLight: THREE.IUniform<number>;
  uKeyDir: THREE.IUniform<THREE.Vector3>;
  uRimDir: THREE.IUniform<THREE.Vector3>;
  uSideDir: THREE.IUniform<THREE.Vector3>;
  uLightPhase: THREE.IUniform<number>;
}

const VERTEX_SHADER = /* glsl */ `
  attribute float aStrain;
  attribute float aTear;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vStrain;
  varying float vTear;

  void main() {
    vUv = uv;
    vStrain = aStrain;
    vTear = aTear;

    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uSheenColor;
  uniform sampler2D uMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uAlphaMap;
  uniform float uUseAlphaMap;
  uniform vec2 uRepeat;
  uniform float uDenier;
  uniform float uSheenIntensity;
  uniform float uSideLight;
  uniform vec3 uKeyDir;
  uniform vec3 uRimDir;
  uniform vec3 uSideDir;
  uniform float uLightPhase;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vStrain;
  varying float vTear;

  void main() {
    // Discard torn openings cleanly
    if (vTear > 0.65) {
      discard;
    }

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Subtle UV stretch distortion under local strain
    vec2 stretchedUv = vUv * uRepeat;
    stretchedUv.x += sin(vUv.y * 40.0) * vStrain * 0.08;

    vec3 texColor = texture2D(uMap, stretchedUv).rgb;
    vec3 mapN = texture2D(uNormalMap, stretchedUv).xyz * 2.0 - 1.0;

    // Approximate tangent frame along cylindrical leg
    vec3 upAxis = vec3(0.0, 1.0, 0.0);
    vec3 T = normalize(cross(upAxis, N));
    if (length(T) < 0.001) T = vec3(1.0, 0.0, 0.0);
    vec3 B = normalize(cross(N, T));
    float normalStrength = mix(0.28, 0.72, uSideLight);
    vec3 microN = normalize(N + (T * mapN.x + B * mapN.y) * normalStrength);

    // Physical Fresnel grazing-angle density (silky photographic sheer nylon optics)
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - NdotV, 1.65);

    // Denier maps 10D (ultra-sheer) -> 120D (nearly opaque)
    float denierNorm = clamp((uDenier - 10.0) / 110.0, 0.0, 1.0);
    float baseOpacity = mix(0.21, 0.94, pow(denierNorm, 0.82));
    // Pulling/stretching thins the yarn slightly
    baseOpacity *= (1.0 - clamp(vStrain * 0.42, 0.0, 0.38));

    float opacity = clamp(baseOpacity + fresnel * (1.0 - baseOpacity) * 0.68, 0.0, 0.96);

    if (uUseAlphaMap > 0.5) {
      float patternAlpha = texture2D(uAlphaMap, stretchedUv).r;
      // Open weave (mesh / lace): yarns are dense, apertures are transparent
      opacity = mix(patternAlpha * 0.14 * (0.4 + fresnel), clamp(0.75 + denierNorm * 0.25, 0.0, 0.98), smoothstep(0.2, 0.6, patternAlpha));
    }

    // Frayed darker rim around tear edges
    float tearRim = smoothstep(0.25, 0.65, vTear);

    // Studio lighting: cool-neutral key + warm subtle fill + rim + optional side raking light
    vec3 keyDir = normalize(uKeyDir);
    vec3 rimDir = normalize(uRimDir);
    vec3 sideDir = normalize(uSideDir);

    float diffKey = max(dot(microN, keyDir), 0.0);
    float diffRim = max(dot(microN, rimDir), 0.0);
    float diffSide = max(dot(microN, sideDir), 0.0);

    vec3 Hkey = normalize(keyDir + V);
    vec3 Hside = normalize(sideDir + V);

    // Soft anisotropic-like satin sheen along the leg + fine shimmer
    // Longer reflections along the vertically knitted yarn.
    float across = dot(T, Hkey);
    float along = dot(B, Hkey);
    float specBroad = exp(-24.0 * across * across - 3.5 * along * along)
                     * max(dot(microN, Hkey), 0.0) * uSheenIntensity;
    float specTight = pow(max(dot(microN, Hkey), 0.0), 64.0) * (uSheenIntensity * 0.55);
    float specSide = pow(max(dot(microN, Hside), 0.0), 28.0) * uSideLight * 0.65;

    // Gentle light breathing for silk sheen
    float shimmer = 0.95 + 0.05 * sin(uLightPhase + vWorldPos.y * 5.0);

    vec3 albedo = mix(uColor, texColor, 0.65);
    // Grazing edges slightly deepen saturation
    albedo *= mix(1.0, 0.72, fresnel * (1.0 - uUseAlphaMap * 0.5));
    albedo *= (1.0 - tearRim * 0.35);

    vec3 ambient = albedo * vec3(0.36, 0.40, 0.43);
    vec3 keyContrib = albedo * diffKey * vec3(0.95, 0.97, 1.0) * 0.85;
    vec3 rimContrib = uSheenColor * pow(1.0 - NdotV, 3.0) * (0.045 + diffRim * 0.15);
    vec3 sideContrib = (albedo * diffSide * 0.55 + uSheenColor * specSide) * uSideLight;
    vec3 sheenContrib = uSheenColor * (specBroad + specTight) * shimmer;

    vec3 finalColor = ambient + keyContrib + rimContrib + sideContrib + sheenContrib;

    gl_FragColor = vec4(finalColor, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createStockingMaterial(preset: StockingPreset): {
  material: THREE.ShaderMaterial;
  uniforms: StockingShaderUniforms;
} {
  const texSet = getWeaveTextures(preset.pattern, preset.color, '#ffffff', 1, 1);

  const uniforms: StockingShaderUniforms = {
    uColor: { value: new THREE.Color(preset.color) },
    uSheenColor: { value: new THREE.Color(preset.sheenColor) },
    uMap: { value: texSet.map },
    uNormalMap: { value: texSet.normalMap },
    uAlphaMap: { value: texSet.alphaMap ?? texSet.map },
    uUseAlphaMap: { value: preset.isOpenWeave ? 1 : 0 },
    uRepeat: { value: new THREE.Vector2(preset.repeat[0], preset.repeat[1]) },
    uDenier: { value: preset.defaultDenier },
    uSheenIntensity: { value: preset.sheenIntensity },
    uSideLight: { value: 0 },
    uKeyDir: { value: new THREE.Vector3(0.45, 0.75, 0.85).normalize() },
    uRimDir: { value: new THREE.Vector3(-0.7, 0.4, -0.6).normalize() },
    uSideDir: { value: new THREE.Vector3(0.96, 0.15, 0.22).normalize() },
    uLightPhase: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  return { material, uniforms };
}

export function applyStockingPreset(
  uniforms: StockingShaderUniforms,
  preset: StockingPreset,
): void {
  const texSet = getWeaveTextures(preset.pattern, preset.color, '#ffffff', 1, 1);
  uniforms.uColor.value.set(preset.color);
  uniforms.uSheenColor.value.set(preset.sheenColor);
  uniforms.uMap.value = texSet.map;
  uniforms.uNormalMap.value = texSet.normalMap;
  uniforms.uAlphaMap.value = texSet.alphaMap ?? texSet.map;
  uniforms.uUseAlphaMap.value = preset.isOpenWeave ? 1 : 0;
  uniforms.uRepeat.value.set(preset.repeat[0], preset.repeat[1]);
  uniforms.uSheenIntensity.value = preset.sheenIntensity;
}
