import * as THREE from 'three';

// Object-space detail stays attached during camera orbit and body sway.
export function createSkinMaterial(): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#edb49a',
    roughness: 0.49,
    specularIntensity: 0.62,
    sheen: 0.13,
    sheenRoughness: 0.78,
    sheenColor: new THREE.Color('#ffa38a'),
  });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 skinPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n skinPos = position;'
    );
    shader.fragmentShader = /* glsl */ `
      varying vec3 skinPos;
      float skinHash(vec3 p) {
        p = fract(p * vec3(.1031,.11369,.13787));
        p += dot(p,p.yzx + 19.19);
        return fract((p.x+p.y)*p.z);
      }
      float skinNoise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        vec3 x=vec3(1,0,0), y=x.zxy, z=x.yzx;
        return mix(mix(mix(skinHash(i),skinHash(i+x),f.x),
                       mix(skinHash(i+y),skinHash(i+x+y),f.x),f.y),
                   mix(mix(skinHash(i+z),skinHash(i+x+z),f.x),
                       mix(skinHash(i+y+z),skinHash(i+x+y+z),f.x),f.y),f.z)-0.5;
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      #include <color_fragment>
      float warmth = skinNoise(skinPos*41.0) + 0.55*skinNoise(skinPos*122.0);
      float knee = exp(-pow(abs(skinPos.y-0.47)/0.047,2.0)) * smoothstep(-.02,.05,skinPos.z);
      float grain = skinNoise(skinPos*420.0);
      float detail = 1.0-smoothstep(.0005,.0025,length(fwidth(skinPos)));
      float pores = skinNoise(skinPos*1050.0)*detail;
      diffuseColor.rgb *= 1.0 + warmth*vec3(.047,.086,.098) + .046*grain + .085*pores;
      diffuseColor.rgb *= 1.0 - knee*vec3(.02,.16,.14);
      // Local ambient occlusion where the fitted waistband meets the torso.
      float waist = exp(-abs(skinPos.y-.99)*135.0);
      diffuseColor.rgb *= 1.0 - .23*waist;
    `).replace('#include <roughnessmap_fragment>', /* glsl */ `
      #include <roughnessmap_fragment>
      roughnessFactor += .065*warmth + .09*grain + .14*pores - .04*knee;
    `).replace('#include <opaque_fragment>', /* glsl */ `
      float grazing = 1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
      outgoingLight += diffuseColor.rgb * vec3(.22,.065,.045) * grazing*grazing;
      #include <opaque_fragment>
    `);
  };
  return mat;
}
