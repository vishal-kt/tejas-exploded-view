import * as THREE from 'three';

/**
 * Generates a pure studio softbox HDRI-like environment texture using PMREMGenerator
 * without any external HDR/EXR assets. Produces crisp, clean product-CGI reflections
 * on brushed titanium, composite matte surfaces, and the gold-tinted canopy.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xf4f5f7);

  // Soft studio cyclorama dome gradient (bright upper hemisphere, gentle neutral bounce below)
  const domeGeo = new THREE.SphereGeometry(40, 32, 24);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color(0xffffff) },
      horizonColor: { value: new THREE.Color(0xf3f4f6) },
      bottomColor: { value: new THREE.Color(0xdbe0e8) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(horizonColor, topColor, pow(h, 0.7))
          : mix(horizonColor, bottomColor, pow(-h, 0.65));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Bright studio softboxes for crisp specular highlights on metal & canopy glass
  const addSoftbox = (
    width: number,
    height: number,
    color: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const geo = new THREE.PlaneGeometry(width, height);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
  };

  // Overhead primary softbox (clean bright reflection band across canopy and dorsal spine)
  addSoftbox(22, 10, 0xffffff, 2.4, [-4, 18, -3]);
  // Front-left key softbox
  addSoftbox(14, 12, 0xfffaf2, 2.1, [-16, 10, -14]);
  // Starboard fill strip
  addSoftbox(16, 9, 0xf2f7ff, 1.5, [18, 6, -6]);
  // Rear rim light strip (catches delta wing edges & brushed titanium exhaust)
  addSoftbox(20, 6, 0xffffff, 2.2, [0, 9, 18]);
  // Subtle lower bounce card
  addSoftbox(26, 26, 0xe8ecf2, 0.7, [0, -14, 0]);

  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  domeGeo.dispose();
  domeMat.dispose();

  return renderTarget.texture;
}
