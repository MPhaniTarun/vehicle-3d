import * as THREE from "three";

const matchKeywords = (value, keywords) =>
  keywords.some((keyword) => value.includes(keyword));

const collectNamedNodes = (root, predicate) => {
  const nodes = [];
  root.traverse((node) => {
    if (predicate(node)) {
      nodes.push(node);
    }
  });
  return nodes;
};

export const logMeshNames = (root, logger) => {
  const names = new Set();

  root.traverse((node) => {
    if (node.isMesh && node.name) {
      names.add(node.name);
    }
  });

  logger.info(`Loaded mesh names (${names.size}): ${[...names].sort().join(", ")}`);
};

export const getModelBounds = (root) => {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  return { box, size, center };
};

const isHelperLikeMesh = (node) => {
  if (!node.isMesh || !node.geometry) {
    return true;
  }

  const name = (node.name || "").toLowerCase();
  if (matchKeywords(name, ["ground", "floor", "shadow", "plane", "helper", "collision"])) {
    return true;
  }

  const box = new THREE.Box3().setFromObject(node);
  const size = box.getSize(new THREE.Vector3());
  const flatAndWide = size.y < 0.08 && (size.x > 3 || size.z > 3);
  return flatAndWide;
};

const getSupportBounds = (root) => {
  const supportBox = new THREE.Box3();
  let hasCandidate = false;

  root.traverse((node) => {
    if (!node.isMesh || isHelperLikeMesh(node)) {
      return;
    }
    supportBox.expandByObject(node);
    hasCandidate = true;
  });

  if (!hasCandidate) {
    return getModelBounds(root);
  }

  return {
    box: supportBox,
    size: supportBox.getSize(new THREE.Vector3()),
    center: supportBox.getCenter(new THREE.Vector3()),
  };
};

export const centerAndScaleModel = (root, targetLength = 7.5) => {
  const { size, center } = getModelBounds(root);
  const longestSide = Math.max(size.x, size.y, size.z) || 1;
  const uniformScale = targetLength / longestSide;

  root.scale.setScalar(uniformScale);
  root.updateMatrixWorld(true);

  const scaledBounds = getSupportBounds(root);
  root.position.sub(scaledBounds.center);
  root.position.y -= scaledBounds.box.min.y;
  root.updateMatrixWorld(true);

  return {
    scale: uniformScale,
    bounds: getSupportBounds(root),
  };
};

export const inferLightAnchors = (root) => {
  const bounds = getModelBounds(root).box;
  const centerY = (bounds.min.y + bounds.max.y) * 0.5;

  return {
    frontLeft: new THREE.Vector3(bounds.max.x * 0.38, centerY * 0.88, bounds.min.z + 0.6),
    frontRight: new THREE.Vector3(bounds.min.x * 0.38, centerY * 0.88, bounds.min.z + 0.6),
    rearLeft: new THREE.Vector3(bounds.max.x * 0.34, centerY * 0.74, bounds.max.z - 0.48),
    rearRight: new THREE.Vector3(bounds.min.x * 0.34, centerY * 0.74, bounds.max.z - 0.48),
  };
};

export const collectVehicleLightTargets = (root) => {
  const headlights = [];
  const brakeLights = [];

  root.traverse((node) => {
    if (!node.isMesh || !node.material) {
      return;
    }

    const name = node.name.toLowerCase();
    if (matchKeywords(name, ["head", "lamp", "frontlight"])) {
      headlights.push(node);
    }
    if (matchKeywords(name, ["tail", "rear", "brake", "stop"])) {
      brakeLights.push(node);
    }
  });

  return { headlights, brakeLights };
};

const countMeshDescendants = (node) => {
  let total = 0;
  node.traverse((child) => {
    if (child.isMesh) {
      total += 1;
    }
  });
  return total;
};

const getMovablePartRoot = (node, root) => {
  let current = node;

  while (current.parent && current.parent !== root) {
    const parent = current.parent;
    const meshCount = countMeshDescendants(parent);
    const name = (parent.name || "").toLowerCase();

    if (meshCount > 12) {
      break;
    }

    if (matchKeywords(name, ["car", "vehicle", "scene", "root", "body"])) {
      break;
    }

    current = parent;
  }

  return current;
};

const createFallbackGroup = (key, nodes) => ({
  key,
  nodes: nodes.filter(Boolean),
});

export const inferExplodeGroups = (root) => {
  const keywordGroups = [
    ["doors", ["door"]],
    ["hood", ["hood", "bonnet", "frunk"]],
    ["bumper-front", ["front", "bumper", "splitter"]],
    ["bumper-rear", ["rear", "bumper", "diffuser"]],
    ["lights", ["light", "lamp", "head", "tail"]],
    ["windows", ["window", "glass", "windshield"]],
    ["interior", ["seat", "dash", "steer", "interior", "cabin", "cockpit"]],
    ["body-shell", ["body", "shell", "panel", "carbon", "fender", "roof", "side"]],
  ];

  const bounds = getModelBounds(root);
  const center = bounds.center;
  const size = bounds.size;
  const assigned = new Map();

  const classifySpatialFallback = (candidateCenter) => {
    const dx = candidateCenter.x - center.x;
    const dy = candidateCenter.y - center.y;
    const dz = candidateCenter.z - center.z;

    if (dy > size.y * 0.14) {
      return "upper-cabin";
    }

    if (Math.abs(dx) < size.x * 0.12 && Math.abs(dz) < size.z * 0.12) {
      return "core";
    }

    const frontRear = dz < 0 ? "front" : "rear";
    const leftRight = dx < 0 ? "right" : "left";
    return `${frontRear}-${leftRight}`;
  };

  root.traverse((node) => {
    if (!node.isMesh || isHelperLikeMesh(node)) {
      return;
    }

    const candidate = getMovablePartRoot(node, root);
    if (assigned.has(candidate.uuid)) {
      return;
    }

    const name = `${candidate.name || ""} ${node.name || ""}`.toLowerCase();
    const candidateCenter = new THREE.Box3().setFromObject(candidate).getCenter(new THREE.Vector3());
    let groupKey = null;

    if (matchKeywords(name, ["wheel", "rim", "tire", "tyre"])) {
      groupKey = `wheel-${classifySpatialFallback(candidateCenter)}`;
    }

    if (!groupKey) {
      for (const [candidateKey, keywords] of keywordGroups) {
        if (matchKeywords(name, keywords)) {
          groupKey = candidateKey;
          break;
        }
      }
    }

    if (!groupKey) {
      groupKey = classifySpatialFallback(candidateCenter);
    }

    assigned.set(candidate.uuid, {
      key: groupKey,
      node: candidate,
    });
  });

  const grouped = new Map();
  for (const entry of assigned.values()) {
    if (!grouped.has(entry.key)) {
      grouped.set(entry.key, []);
    }
    grouped.get(entry.key).push(entry.node);
  }

  const groups = [...grouped.entries()].map(([key, nodes]) => createFallbackGroup(key, nodes));

  if (groups.length < 4) {
    const topLevel = root.children.filter((child) => child.visible);
    return topLevel.length
      ? topLevel.map((child, index) => createFallbackGroup(`section-${index + 1}`, [child]))
      : [createFallbackGroup("visual-separation", [...assigned.values()].map((entry) => entry.node))];
  }

  return groups;
};
