import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { key } from './keys.js';

/**
 * ProductStage — one WebGL renderer for every isolated-jewellery moment.
 * Loads the real QWEEN GLBs (draco) lazily, gives them materials by the same
 * naming rules QWEEN's own 3D viewer uses (m* metal, d* diamond, everything
 * else a coloured gemstone), and poses each piece from its scene keyframes.
 * Renders only while a product layer is live.
 */

// Gemstone codes found in the Party Girl models → colour + refractive index
// (values from QWEEN's viewer MaterialConstants).
const GEMS = [
  [/^RBR/i, { color: '#c8102e', ior: 1.77 }],          // ruby
  [/^RBPS/i, { color: '#e8287e', ior: 1.77 }],         // pink sapphire (ruby ombré pieces)
  [/^RBBS11/i, { color: '#1d2f9a', ior: 1.77 }],       // blue sapphire (deep)
  [/^RBBS13/i, { color: '#3a64e0', ior: 1.77 }],       // blue sapphire
  [/^RBBS/i, { color: '#4b7fe6', ior: 1.77 }],         // blue sapphire (light)
  [/^E/i, { color: '#047a43', ior: 1.576 }],           // emerald
  [/^A\d/i, { color: '#6a1f8f', ior: 1.55 }],          // amethyst
];
const METALS = {
  rose: '#e7ad97',
  yellow: '#f0c67a',
  white: '#e9e9ec',
};

export class ProductStage {
  constructor(stage, products) {
    this.stage = stage;
    this.products = products;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'product-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    stage.appendChild(this.canvas);

    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.setClearColor(0x000000, 0);
    this.renderer = r;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.9;

    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    this.camera.position.set(0, 0, 7);

    // a key light that travels across the stones, a cool rim and a warm fill
    this.key = new THREE.SpotLight('#fff3e6', 90, 0, 0.5, 0.7, 1.4);
    this.key.position.set(3, 4, 5);
    this.scene.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight('#b48cff', 1.6); // neon-purple rim, from the campaign light
    this.rim.position.set(-4, 2, -3);
    this.fill = new THREE.DirectionalLight('#ffd9b0', 0.5);
    this.fill.position.set(2, -3, 4);
    this.scene.add(this.rim, this.fill);

    const draco = new DRACOLoader();
    draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(draco);

    this.objects = new Map(); // productId → Group (normalised)
    this.loading = new Map();
    this.visible = false;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the piece the same apparent size on portrait screens
    this.camera.fov = w / h < 1 ? 44 : 35;
    this.camera.updateProjectionMatrix();
  }

  /** Start loading a product's model (idempotent). */
  load(id) {
    if (this.objects.has(id) || this.loading.has(id)) return this.loading.get(id);
    const p = this.products[id];
    if (!p) return null;
    if (!p.model && p.image) return this.loadPlane(id, p);
    if (!p.model) return null;
    const job = this.loader.loadAsync(p.model).then((gltf) => {
      const root = gltf.scene;
      this.dress(root, p.metal || 'rose');
      // normalise: centre at origin, largest dimension = 2 units
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      root.position.sub(centre);
      const holder = new THREE.Group();
      const scaler = new THREE.Group();
      scaler.scale.setScalar(2 / Math.max(size.x, size.y, size.z));
      scaler.add(root);
      holder.add(scaler);
      this.scene.add(holder);
      // compile this piece's gold / diamond / gem shaders now, off the critical path,
      // so its first appearance on stage never stalls a frame
      return (this.renderer.compileAsync ? this.renderer.compileAsync(this.scene, this.camera) : Promise.resolve()).then(() => {
        holder.visible = false;
        this.objects.set(id, holder);
        return holder;
      });
    }).catch((err) => { console.warn('[ProductStage] could not load', id, err); });
    this.loading.set(id, job);
    return job;
  }

  /**
   * A piece with no 3D model yet (the two necklaces): its real transparent
   * product photograph as a plane in the same scene, so it can share the
   * camera, depth and composition with the 3D pieces. Choreography for these
   * keeps rotation small, so the plane never shows its edge.
   */
  loadPlane(id, p) {
    const job = new THREE.TextureLoader().loadAsync(p.image).then((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const a = tex.image.width / tex.image.height;
      const h = 2, w = h * a;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      const holder = new THREE.Group();
      holder.add(plane);
      holder.visible = false;
      holder.userData.plane = true;
      this.scene.add(holder);
      this.objects.set(id, holder);
      return holder;
    }).catch((err) => { console.warn('[ProductStage] could not load image', id, err); });
    this.loading.set(id, job);
    return job;
  }

  dress(root, metal) {
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: METALS[metal] || METALS.rose, metalness: 1, roughness: 0.14, envMapIntensity: 1.25,
    });
    // diamonds: high IOR + dispersion for fire, a touch of iridescence for the coloured flashes
    const diamond = new THREE.MeshPhysicalMaterial({
      color: '#ffffff', metalness: 0.2, roughness: 0, transmission: 0.45, thickness: 0.6, ior: 2.417,
      dispersion: 6, specularIntensity: 1, clearcoat: 1, envMapIntensity: 5.5,
      iridescence: 0.55, iridescenceIOR: 1.8, iridescenceThicknessRange: [180, 520],
    });
    const gemCache = new Map();
    root.traverse((o) => {
      if (!o.isMesh) return;
      const name = (o.material?.name || '').trim();
      if (/^m\d/i.test(name) || /^SS$/i.test(name)) o.material = metalMat; // SS: posts / settings
      else if (/^d\d/i.test(name)) o.material = diamond;
      else {
        if (!gemCache.has(name)) {
          const g = (GEMS.find(([re]) => re.test(name)) || [null, { color: '#c8102e', ior: 1.77 }])[1];
          gemCache.set(name, new THREE.MeshPhysicalMaterial({
            // saturated body colour with a crisp specular — reflections shouldn't bleach the stone
            color: g.color, metalness: 0.05, roughness: 0.06, transmission: 0, ior: g.ior,
            specularIntensity: 0.9, specularColor: new THREE.Color('#ffe8f2'),
            clearcoat: 0.35, clearcoatRoughness: 0.08, envMapIntensity: 1.4, sheen: 0.4, sheenColor: new THREE.Color(g.color),
          }));
        }
        o.material = gemCache.get(name);
      }
    });
  }

  /**
   * Pose and draw. `layers`: live product layers with their local u.
   * Returns projected screen positions per product id (for hotspots / explore).
   */
  update(layers) {
    const live = layers.length > 0;
    if (live !== this.visible) {
      this.visible = live;
      this.canvas.style.opacity = live ? '1' : '0';
      if (!live) { this.renderer.clear(); return {}; }
    }
    if (!live) return {};
    for (const o of this.objects.values()) o.visible = false;

    const shown = {};
    for (const { layer, u } of layers) {
      const cam = layer.camera || {};
      this.camera.position.set(0, 0, key(cam.z, u, 7));
      this.camera.lookAt(0, 0, 0);
      const a = key(layer.light?.angle, u, 0);
      this.key.position.set(Math.sin(a) * 6, 3.5, Math.cos(a) * 6);
      this.rim.position.set(-Math.sin(a) * 5, 2, -Math.cos(a) * 4);
      for (const it of layer.items) {
        const obj = this.objects.get(it.id);
        if (!obj) { this.load(it.id); continue; }
        obj.visible = true;
        // on narrow screens, compositions pull in horizontally so every piece stays in frame
        const squeeze = Math.min(1, (this.camera.aspect / 1.6) * 1.35);
        obj.position.set(key(it.x, u, 0) * squeeze, key(it.y, u, 0), key(it.z, u, 0));
        obj.scale.setScalar(key(it.s, u, 1) * (layer.ensemble ? Math.max(0.62, squeeze) : 1));
        obj.rotation.set(key(it.rx, u, 0), key(it.ry, u, 0), key(it.rz, u, 0));
        shown[it.id] = this.project(obj);
      }
    }
    this.renderer.render(this.scene, this.camera);
    return shown;
  }

  project(obj) {
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    v.project(this.camera);
    const W = this.stage.clientWidth, H = this.stage.clientHeight;
    return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z];
  }
}
