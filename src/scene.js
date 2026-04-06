import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createControls, moveToView } from "./controls.js";
import { flickerValue } from "./animations.js";
import { centerAndScaleModel } from "./utils/modelAnalysis.js";

const LIGHT_NAME_HINTS = {
  brake: [
    "taillight",
    "tailight",
    "tail_light",
    "light_emissive_red",
    "body_turnsig_r",
    "taillightr",
    "taillightl",
    "red_glass",
  ],
  headlight: [
    "hdl_emissive",
    "lens",
    "ext_glass",
    "headlights_045",
    "headlights_42",
    "headlights_44",
    "light_glass",
    "nevera:light_geo",
    "lighta_material",
  ],
};

const EXACT_HEADLIGHT_HINTS = [
  "headlights_045_hdl_emissive",
  "headlights_44_ext_glass",
  "nevera:light_geo_loda",
  "window_material_light_glass",
];

function mapMaterials(material, mapper) {
  if (Array.isArray(material)) {
    return material.map((entry) => mapper(entry));
  }

  return mapper(material);
}

function configureTexture(texture, maxAnisotropy) {
  if (!texture) {
    return texture;
  }

  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function configureMaterialTextures(material, maxAnisotropy) {
  const textureKeys = [
    "map",
    "alphaMap",
    "aoMap",
    "bumpMap",
    "clearcoatMap",
    "clearcoatNormalMap",
    "clearcoatRoughnessMap",
    "displacementMap",
    "emissiveMap",
    "envMap",
    "lightMap",
    "metalnessMap",
    "normalMap",
    "roughnessMap",
    "specularColorMap",
    "specularIntensityMap",
    "thicknessMap",
    "transmissionMap",
  ];

  textureKeys.forEach((key) => {
    if (material[key]?.isTexture) {
      configureTexture(material[key], maxAnisotropy);
    }
  });

  return material;
}

function createEmissiveMaterial(baseMaterial, emissiveColor) {
  return mapMaterials(baseMaterial, (material) => {
    const nextMaterial = material.clone();
    nextMaterial.emissive = new THREE.Color(emissiveColor);
    nextMaterial.emissiveIntensity = 0;
    nextMaterial.toneMapped = false;
    return nextMaterial;
  });
}

function collectLightMeshes(root, type) {
  const hints = LIGHT_NAME_HINTS[type];
  const matches = [];
  const seen = new Set();

  root.traverse((child) => {
    if (!child.isMesh) {
      return;
    }

    const name = child.name.toLowerCase();
    const material = Array.isArray(child.material) ? child.material[0] : child.material;
    const materialName = material?.name?.toLowerCase?.() || "";
    const combinedName = `${name} ${materialName}`;
    const byName = hints.some((hint) => combinedName.includes(hint));

    if (byName && !seen.has(child.uuid)) {
      seen.add(child.uuid);
      matches.push(child);
    }
  });

  return matches;
}

function collectExactHeadlightMeshes(root) {
  const matches = [];

  root.traverse((child) => {
    if (!child.isMesh) {
      return;
    }

    const name = child.name.toLowerCase();
    if (EXACT_HEADLIGHT_HINTS.some((hint) => name.includes(hint))) {
      matches.push(child);
    }
  });

  return matches;
}

function getMeshCenter(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  return box.getCenter(new THREE.Vector3());
}

function clusterLightCenters(meshes, fallbackCenters) {
  if (meshes.length === 0) {
    return fallbackCenters;
  }

  const centers = meshes.map(getMeshCenter);
  const left = centers.filter((center) => center.x < 0);
  const right = centers.filter((center) => center.x >= 0);

  const average = (group) => {
    if (group.length === 0) {
      return null;
    }

    const total = group.reduce((acc, center) => acc.add(center.clone()), new THREE.Vector3());
    return total.multiplyScalar(1 / group.length);
  };

  return [average(left), average(right)].filter(Boolean);
}

function looksAmbiguousPair(centers, minSpread) {
  if (centers.length !== 2) {
    return true;
  }

  return Math.abs(centers[0].x - centers[1].x) < minSpread;
}

function tuneGlassMaterial(material) {
  const name = `${material.name || ""}`.toLowerCase();
  const looksLikeGlass =
    name.includes("glass") ||
    name.includes("window") ||
    name.includes("windscreen") ||
    name.includes("windshield");

  if (!looksLikeGlass) {
    return material;
  }

  if (material.color) {
    material.color.setRGB(1, 1, 1);
  }

  if (material.emissive) {
    material.emissive.setRGB(0, 0, 0);
  }

  material.envMapIntensity = 0.12;

  if (typeof material.roughness === "number") {
    material.roughness = 0.08;
  }

  if (typeof material.metalness === "number") {
    material.metalness = 0;
  }

  if ("transmission" in material) {
    material.transmission = 0.96;
  }

  if ("thickness" in material) {
    material.thickness = 0.02;
  }

  if ("attenuationColor" in material && material.attenuationColor) {
    material.attenuationColor.setRGB(1, 1, 1);
  }

  if ("attenuationDistance" in material) {
    material.attenuationDistance = 10;
  }

  material.transparent = true;
  material.opacity = 0.3;
  return material;
}

function rebalanceBodyMaterial(material) {
  if (!material?.color) {
    return material;
  }

  const name = `${material.name || ""}`.toLowerCase();
  const skip =
    name.includes("glass") ||
    name.includes("window") ||
    name.includes("lens") ||
    name.includes("light") ||
    name.includes("emissive");

  if (skip) {
    return material;
  }

  const hsl = { h: 0, s: 0, l: 0 };
  material.color.getHSL(hsl);

  if (hsl.s < 0.06) {
    return material;
  }

  const looksCoolTinted = hsl.h > 0.22 && hsl.h < 0.6;
  if (looksCoolTinted) {
    material.color.setHSL(Math.max(0, hsl.h - 0.025), hsl.s * 0.78, Math.min(hsl.l * 1.02, 1));
    material.color.lerp(new THREE.Color("#d8d0c4"), 0.03);
  } else {
    material.color.setHSL(hsl.h, hsl.s * 0.92, hsl.l);
  }

  return material;
}

function applyShadowSetup(root, maxAnisotropy) {
  root.traverse((child) => {
    if (!child.isMesh) {
      return;
    }

    child.castShadow = true;
    child.receiveShadow = true;

    if (child.material) {
      child.material = mapMaterials(child.material, (material) => {
        material.envMapIntensity = 0.52;

        if (typeof material.metalness === "number") {
          material.metalness = Math.min(Math.max(material.metalness, 0.08), 0.72);
        }

        if (typeof material.roughness === "number") {
          material.roughness = Math.max(material.roughness, 0.22);
        }

        return configureMaterialTextures(rebalanceBodyMaterial(tuneGlassMaterial(material)), maxAnisotropy);
      });
    }
  });
}

function createGround(scene, y) {
  const reflector = new Reflector(new THREE.CircleGeometry(15, 96), {
    color: new THREE.Color("#2a2d31"),
    textureWidth: 2048,
    textureHeight: 2048,
    clipBias: 0.003,
  });

  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = y + 0.015;
  scene.add(reflector);

  const shadowPlane = new THREE.Mesh(
    new THREE.CircleGeometry(16, 96),
    new THREE.MeshPhysicalMaterial({
      color: "#111214",
      roughness: 0.42,
      metalness: 0.22,
      transparent: true,
      opacity: 0.92,
      transmission: 0.02,
      clearcoat: 0.28,
      clearcoatRoughness: 0.18,
    }),
  );

  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = y;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  const stageRing = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 7.2, 96),
    new THREE.MeshBasicMaterial({
      color: "#d7b987",
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
    }),
  );
  stageRing.rotation.x = -Math.PI / 2;
  stageRing.position.y = y + 0.018;
  scene.add(stageRing);

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(7.28, 7.42, 96),
    new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.025,
      side: THREE.DoubleSide,
    }),
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = y + 0.019;
  scene.add(outerRing);

  const centerPlate = new THREE.Mesh(
    new THREE.CircleGeometry(5.2, 96),
    new THREE.MeshPhysicalMaterial({
      color: "#202328",
      roughness: 0.28,
      metalness: 0.42,
      transmission: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    }),
  );
  centerPlate.rotation.x = -Math.PI / 2;
  centerPlate.position.y = y + 0.01;
  centerPlate.receiveShadow = true;
  scene.add(centerPlate);
}

function createBackdropLabelTexture(title, subtitle, maxAnisotropy = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d");

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#f4ecdf";
  context.font = '700 96px "Helvetica Neue", Arial, sans-serif';
  context.fillText(title, canvas.width / 2, 198);

  context.fillStyle = "#ddb987";
  context.font = '500 30px "Helvetica Neue", Arial, sans-serif';
  context.fillText(subtitle, canvas.width / 2, 284);

  context.strokeStyle = "rgba(221, 185, 135, 0.24)";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(340, 340);
  context.lineTo(canvas.width - 340, 340);
  context.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createBackdrop(scene, bounds, maxAnisotropy = 1) {
  const size = bounds.getSize(new THREE.Vector3());
  const width = Math.max(size.x * 4.8, 18);
  const height = Math.max(size.y * 2.2, 7.5);
  const backdropZ = bounds.min.z - size.z * 0.9;
  const backdropY = bounds.min.y + height * 0.42;

  const rearPanel = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.16),
    new THREE.MeshPhysicalMaterial({
      color: "#15171b",
      roughness: 0.82,
      metalness: 0.18,
      transmission: 0.02,
      transparent: true,
      opacity: 0.96,
      clearcoat: 0.08,
      clearcoatRoughness: 0.18,
    }),
  );
  rearPanel.position.set(0, backdropY, backdropZ);
  scene.add(rearPanel);

  const titleZone = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.52, height * 0.22, 0.024),
    new THREE.MeshPhysicalMaterial({
      color: "#1d2127",
      roughness: 0.34,
      metalness: 0.08,
      transmission: 0.04,
      transparent: true,
      opacity: 0.92,
      clearcoat: 0.12,
      clearcoatRoughness: 0.14,
    }),
  );
  titleZone.position.set(0, bounds.min.y + height * 0.47, backdropZ + 0.085);
  scene.add(titleZone);

  const titlePanel = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.46, height * 0.18),
    new THREE.MeshBasicMaterial({
      map: createBackdropLabelTexture("RIMAC NEVERA", "ELECTRIC HYPERCAR INTERFACE", maxAnisotropy),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  titlePanel.position.set(0, bounds.min.y + height * 0.47, backdropZ + 0.106);
  scene.add(titlePanel);

  const sideGlowLeft = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, height * 0.62, 0.014),
    new THREE.MeshPhysicalMaterial({
      color: "#d9b07a",
      emissive: new THREE.Color("#d9b07a"),
      emissiveIntensity: 0.08,
      roughness: 0.28,
      metalness: 0.04,
      transparent: true,
      opacity: 0.18,
    }),
  );
  sideGlowLeft.position.set(-width * 0.205, backdropY + height * 0.015, backdropZ + 0.084);
  scene.add(sideGlowLeft);

  const sideGlowRight = sideGlowLeft.clone();
  sideGlowRight.position.x = width * 0.205;
  scene.add(sideGlowRight);

}

async function loadEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  try {
    const hdr = await new RGBELoader().loadAsync("/studio_small_08_1k.hdr");
    const envMap = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
    return envMap;
  } catch (error) {
    console.warn("HDR environment not found, using generated studio environment instead.", error);
    const envMap = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
    pmrem.dispose();
    return envMap;
  }
}

async function loadVehicleModel(loader, onProgress) {
  const candidateUrls = ["/rimac.glb", "/models/rimac/source/rimac.glb"];
  let lastError = null;

  for (const url of candidateUrls) {
    try {
      return await loader.loadAsync(url, onProgress);
    } catch (error) {
      console.warn(`Failed to load vehicle model from ${url}`, error);
      lastError = error;
    }
  }

  throw new Error(
    `Unable to load vehicle model from any known path (${candidateUrls.join(", ")}): ${lastError?.message || lastError}`,
  );
}

export class VehicleScene {
  constructor(container, loadingElements) {
    this.container = container;
    this.loadingElements = loadingElements;
    this.clock = new THREE.Clock();
    this.maxAnisotropy = 1;
    this.targetStates = { brakeOn: false, headlightOn: false };
    this.currentStates = { brake: 0, headlight: 0 };
    this.headlightMeshes = [];
    this.brakeMeshes = [];
    this.lightSources = {
      brake: [],
      headlight: [],
    };
    this.frameHandlers = new Set();
    this.interactionCallback = null;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2("#211b18", 0.018);

    this.camera = new THREE.PerspectiveCamera(35, container.clientWidth / container.clientHeight, 0.1, 100);
    this.camera.position.set(5.5, 2.1, 7.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.useLegacyLights = false;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    container.appendChild(this.renderer.domElement);

    this.controls = createControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener("start", () => {
      if (this.interactionCallback) {
        this.interactionCallback();
      }
    });

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.18, 0.32, 1.08),
    );
    this.fxaaPass = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaaPass);
    this.updateFxaaResolution();

    this.setupLights();
  }

  updateFxaaResolution() {
    if (!this.fxaaPass) {
      return;
    }

    const pixelRatio = this.renderer.getPixelRatio();
    const { clientWidth, clientHeight } = this.container;
    this.fxaaPass.material.uniforms.resolution.value.set(
      1 / (clientWidth * pixelRatio),
      1 / (clientHeight * pixelRatio),
    );
  }

  setupLights() {
    const ambient = new THREE.AmbientLight("#f6efe6", 0.58);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight("#f4ede3", "#2a211d", 0.48);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight("#fff3e6", 2.05);
    keyLight.position.set(5, 8, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.radius = 4;
    keyLight.shadow.bias = -0.00015;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#ece5db", 0.74);
    fillLight.position.set(-6, 4, -4);
    this.scene.add(fillLight);

    const frontFill = new THREE.DirectionalLight("#fff8f0", 1.05);
    frontFill.position.set(0, 3.2, 7.5);
    this.scene.add(frontFill);

    const accentLight = new THREE.PointLight("#d3ab7d", 0.62, 10, 2);
    accentLight.position.set(0, 2.8, 4.8);
    this.scene.add(accentLight);
  }

  async init() {
    this.scene.environment = await loadEnvironment(this.renderer);
    this.scene.background = null;

    const loader = new GLTFLoader();
    const gltf = await loadVehicleModel(loader, (event) => {
      if (!event.total) {
        return;
      }

      const progress = Math.round((event.loaded / event.total) * 100);
      this.loadingElements.text.textContent = `Streaming model data... ${progress}%`;
      this.loadingElements.progress.style.width = `${progress}%`;
    });

    this.model = gltf.scene;
    this.model.updateMatrixWorld(true);

    console.groupCollapsed("GLB Mesh Names");
    this.model.traverse((child) => {
      if (child.isMesh) {
        console.log(child.name || "(unnamed mesh)");
      }
    });
    console.groupEnd();

    centerAndScaleModel(this.model);
    this.model.position.y += 1.15;
    this.model.updateMatrixWorld(true);

    applyShadowSetup(this.model, this.maxAnisotropy);
    this.model.traverse((child) => {
      if (!child.isMesh || !child.material) {
        return;
      }

      child.material = mapMaterials(child.material, (material) =>
        configureMaterialTextures(material, this.maxAnisotropy),
      );
    });
    this.scene.add(this.model);

    const scaledBox = new THREE.Box3().setFromObject(this.model);
    const scaledSize = scaledBox.getSize(new THREE.Vector3());
    if (
      !Number.isFinite(scaledSize.x) ||
      !Number.isFinite(scaledSize.y) ||
      !Number.isFinite(scaledSize.z) ||
      scaledSize.lengthSq() === 0
    ) {
      throw new Error("Vehicle model bounds are invalid after normalization.");
    }

    createGround(this.scene, scaledBox.min.y - 0.02);
    createBackdrop(this.scene, scaledBox, this.maxAnisotropy);
    this.controls.target.set(0, scaledBox.min.y + (scaledBox.max.y - scaledBox.min.y) * 0.42, 0);
    this.controls.update();

    this.brakeMeshes = collectLightMeshes(this.model, "brake").map((mesh) => {
      mesh.material = createEmissiveMaterial(mesh.material, "#ff3143");
      return mesh;
    });

    const exactHeadlights = collectExactHeadlightMeshes(this.model);
    this.headlightMeshes = (
      exactHeadlights.length > 0 ? exactHeadlights : collectLightMeshes(this.model, "headlight")
    ).map((mesh) => {
      mesh.material = createEmissiveMaterial(mesh.material, "#fff0d7");
      return mesh;
    });

    console.log("Detected brake light meshes:", this.brakeMeshes.map((mesh) => mesh.name));
    console.log("Detected headlight meshes:", this.headlightMeshes.map((mesh) => mesh.name));

    this.createLightSources(scaledBox);

    this.loadingElements.text.textContent = "Render pipeline online.";
    this.loadingElements.progress.style.width = "100%";
    window.setTimeout(() => {
      this.loadingElements.screen.classList.remove("visible");
    }, 400);
  }

  createLightSources(bounds) {
    const size = bounds.getSize(new THREE.Vector3());
    const fallbackHeadlightY = bounds.min.y + size.y * 0.42;
    const fallbackBrakeY = bounds.min.y + size.y * 0.38;

    const fallbackHeadlightCenters = [
      new THREE.Vector3(-size.x * 0.29, fallbackHeadlightY, bounds.max.z - size.z * 0.05),
      new THREE.Vector3(size.x * 0.29, fallbackHeadlightY, bounds.max.z - size.z * 0.05),
    ];

    const fallbackBrakeCenters = [
      new THREE.Vector3(-size.x * 0.25, fallbackBrakeY, bounds.min.z + size.z * 0.04),
      new THREE.Vector3(size.x * 0.25, fallbackBrakeY, bounds.min.z + size.z * 0.04),
    ];

    let headlightCenters = clusterLightCenters(this.headlightMeshes, fallbackHeadlightCenters);
    if (looksAmbiguousPair(headlightCenters, size.x * 0.18)) {
      headlightCenters = fallbackHeadlightCenters;
    }

    let brakeCenters = clusterLightCenters(this.brakeMeshes, fallbackBrakeCenters);
    if (looksAmbiguousPair(brakeCenters, size.x * 0.16)) {
      brakeCenters = fallbackBrakeCenters;
    }

    headlightCenters.forEach((center) => {
      const light = new THREE.SpotLight("#ffeccd", 0, 18, 0.22, 0.55, 1);
      light.position.copy(center);
      light.position.z += 0.08;
      light.position.y += 0.01;
      light.target.position.set(center.x, center.y - 0.02, bounds.max.z + 10);
      light.castShadow = false;
      this.scene.add(light, light.target);
      this.lightSources.headlight.push(light);
    });

    brakeCenters.forEach((center) => {
      const light = new THREE.PointLight("#ff2538", 0, 2.6, 2.1);
      light.position.copy(center);
      light.position.z -= 0.04;
      this.scene.add(light);
      this.lightSources.brake.push(light);
    });
  }

  setLightTargets(nextState) {
    this.targetStates = { ...this.targetStates, ...nextState };
  }

  getModel() {
    return this.model;
  }

  getScene() {
    return this.scene;
  }

  getRenderer() {
    return this.renderer;
  }

  setInteractionCallback(callback) {
    this.interactionCallback = callback;
  }

  addFrameHandler(handler) {
    this.frameHandlers.add(handler);
    return () => this.frameHandlers.delete(handler);
  }

  setAutoRotate(enabled) {
    this.controls.autoRotate = enabled;
  }

  resetCamera() {
    moveToView(this.camera, this.controls, "default");
  }

  setPresetView(name) {
    moveToView(this.camera, this.controls, name);
  }

  rotateVehicle(deltaX) {
    if (!this.model) {
      return;
    }

    this.model.rotation.y += deltaX;
  }

  updateLightGroup(meshes, lights, value, emissiveIntensity, lightIntensity, flicker = 1) {
    meshes.forEach((mesh) => {
      mesh.material = mapMaterials(mesh.material, (material) => {
        if (!material.emissive) {
          return material;
        }

        material.emissiveIntensity = THREE.MathUtils.lerp(material.emissiveIntensity, value * emissiveIntensity, 0.12);
        return material;
      });
    });

    lights.forEach((light) => {
      light.intensity = THREE.MathUtils.lerp(light.intensity, value * lightIntensity * flicker, 0.12);
    });
  }

  resize() {
    const { clientWidth, clientHeight } = this.container;
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(clientWidth, clientHeight);
    this.composer.setSize(clientWidth, clientHeight);
    this.updateFxaaResolution();
  }

  animate = () => {
    requestAnimationFrame(this.animate);

    const delta = this.clock.getDelta();
    this.currentStates.brake = THREE.MathUtils.damp(
      this.currentStates.brake,
      this.targetStates.brakeOn ? 1 : 0,
      5.5,
      delta,
    );
    this.currentStates.headlight = THREE.MathUtils.damp(
      this.currentStates.headlight,
      this.targetStates.headlightOn ? 1 : 0,
      5.5,
      delta,
    );

    this.updateLightGroup(this.brakeMeshes, this.lightSources.brake, this.currentStates.brake, 7.5, 8.5);

    const headlightFlicker =
      this.currentStates.headlight > 0.05 ? flickerValue(this.clock.elapsedTime, 1, 0.015) : 1;
    this.updateLightGroup(
      this.headlightMeshes,
      this.lightSources.headlight,
      this.currentStates.headlight,
      12,
      140,
      headlightFlicker,
    );

    this.frameHandlers.forEach((handler) => {
      handler(delta, this.clock.elapsedTime);
    });

    this.controls.update();
    this.composer.render();
  };
}
