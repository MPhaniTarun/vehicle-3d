import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import {
  centerAndScaleModel,
  collectVehicleLightTargets,
  inferLightAnchors,
  logMeshNames,
} from "./utils/modelAnalysis.js";

const createWallTitleTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext("2d");

  context.fillStyle = "#1d2127";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#3a2f22";
  context.lineWidth = 6;
  context.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  context.fillStyle = "#f4ecdf";
  context.font = "700 96px 'Times New Roman', serif";
  context.textAlign = "center";
  context.fillText("RIMAC NEVERA", canvas.width / 2, 220);

  context.fillStyle = "#ddb987";
  context.font = "500 36px 'Helvetica Neue', Arial, sans-serif";
  context.letterSpacing = "2px";
  context.fillText("ELECTRIC HYPERCAR INTERFACE", canvas.width / 2, 300);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

const createBackdrop = () => {
  const group = new THREE.Group();
  group.renderOrder = 2;
  const rearWall = new THREE.Mesh(
    new THREE.BoxGeometry(22, 8.8, 0.36),
    new THREE.MeshStandardMaterial({
      color: "#1a1d22",
      metalness: 0.24,
      roughness: 0.56,
      emissive: "#0e1014",
      emissiveIntensity: 0.6,
    }),
  );
  rearWall.position.set(0, 4.1, -8.4);
  rearWall.receiveShadow = true;
  rearWall.renderOrder = 2;
  group.add(rearWall);

  const lowerWall = new THREE.Mesh(
    new THREE.BoxGeometry(24, 1.4, 1.4),
    new THREE.MeshStandardMaterial({
      color: "#121419",
      metalness: 0.24,
      roughness: 0.68,
    }),
  );
  lowerWall.position.set(0, 0.7, -8.02);
  lowerWall.receiveShadow = true;
  lowerWall.renderOrder = 2;
  group.add(lowerWall);

  const titlePanel = new THREE.Mesh(
    new THREE.BoxGeometry(7.8, 2.8, 0.12),
    [
      new THREE.MeshStandardMaterial({ color: "#1a1d22", metalness: 0.36, roughness: 0.48 }),
      new THREE.MeshStandardMaterial({ color: "#1a1d22", metalness: 0.36, roughness: 0.48 }),
      new THREE.MeshStandardMaterial({ color: "#1a1d22", metalness: 0.36, roughness: 0.48 }),
      new THREE.MeshStandardMaterial({ color: "#1a1d22", metalness: 0.36, roughness: 0.48 }),
      new THREE.MeshStandardMaterial({
        map: createWallTitleTexture(),
        metalness: 0.14,
        roughness: 0.62,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      new THREE.MeshStandardMaterial({
        map: createWallTitleTexture(),
        metalness: 0.14,
        roughness: 0.62,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ],
  );
  titlePanel.position.set(0, 4.15, -8.02);
  titlePanel.castShadow = false;
  titlePanel.receiveShadow = false;
  titlePanel.renderOrder = 4;
  titlePanel.frustumCulled = false;
  group.add(titlePanel);

  ["-5.9", "5.9"].forEach((x) => {
    const lightBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 4.5, 0.1),
      new THREE.MeshStandardMaterial({
        color: "#d9b07a",
        emissive: "#d9b07a",
        emissiveIntensity: 1.8,
        transparent: true,
        opacity: 0.94,
      }),
    );
    lightBar.position.set(Number(x) * 1.12, 4.0, -8.0);
    lightBar.renderOrder = 3;
    group.add(lightBar);
  });

  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 3.2),
    new THREE.MeshBasicMaterial({
      color: "#d7b07b",
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  halo.scale.set(1.45, 1.6, 1);
  halo.position.set(0, 3.9, -7.92);
  halo.renderOrder = 1;
  group.add(halo);

  return group;
};

const createStage = () => {
  const group = new THREE.Group();

  const reflector = new Reflector(new THREE.CircleGeometry(6.8, 80), {
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0x0f1012,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = -0.12;
  group.add(reflector);

  const centerPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(2.65, 2.95, 0.12, 80),
    new THREE.MeshPhysicalMaterial({
      color: "#28211d",
      metalness: 0.82,
      roughness: 0.28,
      clearcoat: 0.85,
    }),
  );
  centerPlate.position.y = -0.02;
  centerPlate.receiveShadow = true;
  group.add(centerPlate);

  const accentRing = new THREE.Mesh(
    new THREE.TorusGeometry(5.1, 0.05, 24, 180),
    new THREE.MeshStandardMaterial({
      color: "#9f7e58",
      emissive: "#9f7e58",
      emissiveIntensity: 0.58,
      metalness: 0.62,
      roughness: 0.38,
    }),
  );
  accentRing.rotation.x = Math.PI / 2;
  accentRing.position.y = -0.045;
  group.add(accentRing);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.9, 64),
    new THREE.MeshBasicMaterial({
      color: "#000000",
      transparent: true,
      opacity: 0.14,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = -0.1;
  group.add(shadowDisc);

  return group;
};

export const createSceneSystem = ({ canvas, logger }) => {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#08090b");
  scene.fog = new THREE.Fog("#08090b", 18, 40);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(5.2, 2.4, 8.1);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const environmentTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environmentTexture;

  const ambient = new THREE.AmbientLight("#e8decf", 0.42);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight("#ffffff", 4.2);
  keyLight.position.set(5.2, 8.8, 4.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0002;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight("#eef1f4", 1.95);
  fillLight.position.set(-6.6, 4.4, 2.5);
  scene.add(fillLight);

  const accentLight = new THREE.PointLight("#d2a36c", 42, 22, 2);
  accentLight.position.set(0, 3.4, -5.4);
  scene.add(accentLight);

  const rimLight = new THREE.DirectionalLight("#f5e3c6", 0.8);
  rimLight.position.set(-2.4, 3.4, -5.2);
  scene.add(rimLight);

  const hologramGrid = new THREE.GridHelper(16, 24, 0xffffff, 0x888888);
  hologramGrid.position.y = 0.02;
  hologramGrid.material.transparent = true;
  hologramGrid.material.opacity = 0;
  hologramGrid.visible = false;
  scene.add(hologramGrid);

  scene.add(createStage());
  scene.add(createBackdrop());

  const modelContainer = new THREE.Group();
  scene.add(modelContainer);

  const loader = new GLTFLoader();
  const lightState = {
    headlightLevel: 0,
    brakeLevel: 0,
  };

  const lightRig = {
    anchors: null,
    targets: {
      headlights: [],
      brakeLights: [],
    },
    frontSpots: [],
    rearPoints: [],
  };

  const setVehicleLightLevel = (type, intensity) => {
    const clamped = THREE.MathUtils.clamp(intensity, 0, 1.6);
    if (type === "headlight") {
      lightState.headlightLevel = clamped;
    } else {
      lightState.brakeLevel = clamped;
    }

    const targets = type === "headlight" ? lightRig.targets.headlights : lightRig.targets.brakeLights;
    targets.forEach((mesh) => {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((material) => {
        if ("emissive" in material) {
          material.emissive = new THREE.Color(type === "headlight" ? "#fff4d6" : "#ff392f");
          material.emissiveIntensity = type === "headlight" ? clamped * 1.8 : clamped * 2.2;
        }
      });
    });

    lightRig.frontSpots.forEach((light) => {
      light.intensity = type === "headlight" ? clamped * 52 : light.intensity;
    });
    lightRig.rearPoints.forEach((light) => {
      light.intensity = type === "brake" ? clamped * 9 : light.intensity;
    });
  };

  const setSceneMood = (mode) => {
    if (mode === "hologram") {
      scene.background = new THREE.Color("#050607");
      scene.fog.color = new THREE.Color("#060708");
      accentLight.color = new THREE.Color("#ffffff");
      accentLight.intensity = 14;
      ambient.intensity = 0.18;
      fillLight.intensity = 1.1;
      rimLight.intensity = 0.28;
      hologramGrid.visible = true;
      hologramGrid.material.opacity = 0.18;
      return;
    }

    scene.background = new THREE.Color("#08090b");
    scene.fog.color = new THREE.Color("#08090b");
    accentLight.color = new THREE.Color("#d2a36c");
    accentLight.intensity = 34;
    ambient.intensity = 0.3;
    fillLight.intensity = 1.6;
    rimLight.intensity = 0.8;
    hologramGrid.material.opacity = 0;
    hologramGrid.visible = false;
  };

  const buildFallbackLights = (anchors) => {
    lightRig.frontSpots.forEach((light) => scene.remove(light));
    lightRig.rearPoints.forEach((light) => scene.remove(light));
    lightRig.frontSpots = [];
    lightRig.rearPoints = [];

    [["frontLeft", "frontRight"]].flat().forEach((key) => {
      const spot = new THREE.SpotLight("#fff6df", 0, 24, 0.36, 0.54, 1.2);
      spot.position.copy(anchors[key]);
      spot.target.position.copy(anchors[key].clone().add(new THREE.Vector3(0, -0.18, -4.2)));
      spot.castShadow = false;
      scene.add(spot);
      scene.add(spot.target);
      lightRig.frontSpots.push(spot);
    });

    ["rearLeft", "rearRight"].forEach((key) => {
      const point = new THREE.PointLight("#ff4638", 0, 3.8, 2);
      point.position.copy(anchors[key]);
      scene.add(point);
      lightRig.rearPoints.push(point);
    });
  };

  const loadModel = async (url) => {
    const gltf = await loader.loadAsync(url);
    modelContainer.clear();

    const root = gltf.scene;
    root.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.material) {
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach((material) => {
            if ("roughness" in material) {
              material.roughness = Math.min(material.roughness ?? 0.5, 0.42);
            }
            if ("metalness" in material) {
              material.metalness = Math.max(material.metalness ?? 0.15, 0.22);
            }
          });
        }
      }
    });

    centerAndScaleModel(root);
    root.position.y += 1.15;
    modelContainer.add(root);
    logMeshNames(root, logger);

    lightRig.targets = collectVehicleLightTargets(root);
    lightRig.anchors = inferLightAnchors(root);
    buildFallbackLights(lightRig.anchors);
    logger.info(
      `Model loaded with ${lightRig.targets.headlights.length} headlight meshes and ${lightRig.targets.brakeLights.length} brake meshes.`,
    );

    return {
      root,
      modelContainer,
      setVehicleLightLevel,
      setSceneMood,
    };
  };

  const resize = () => {
    const { clientWidth, clientHeight } = canvas;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  };

  const render = () => {
    renderer.render(scene, camera);
  };

  const updateSceneEffects = ({ delta, hologram }) => {
    const time = performance.now() * 0.0017;
    const baseIntensity = hologram ? 14 : 34;
    const pulseRange = hologram ? 0.18 : 0.65;
    accentLight.intensity = baseIntensity + Math.sin(time) * pulseRange;
    hologramGrid.rotation.y += delta * 0.06;

  };

  return {
    camera,
    scene,
    renderer,
    loadModel,
    resize,
    render,
    updateSceneEffects,
    setSceneMood,
    setVehicleLightLevel,
    modelContainer,
  };
};
