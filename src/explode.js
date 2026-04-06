import * as THREE from "three";

const INTERNAL_HINTS = ["engine", "motor", "battery", "radiator", "cooler", "suspension", "turbo", "intake"];
const PART_HINTS = [
  "wheel",
  "rim",
  "tyre",
  "tire",
  "door",
  "hood",
  "bumper",
  "fender",
  "light",
  "window",
  "glass",
  "calliper",
  "caliper",
  "grille",
  "interior",
  "paint",
  "carbon",
  "mirror",
  "plate",
  "seatbelt",
  "base",
];

const isGenericName = (name) => !name || /^object_/i.test(name) || /^polysurface/i.test(name);

const dampValue = (current, target, smoothing, delta) =>
  THREE.MathUtils.damp(current, target, smoothing, delta);

const getWorldCenter = (object) => new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3());

const getMultiplier = (name) => {
  if (/(wheel|rim|tyre|tire|calliper|caliper)/i.test(name)) {
    return 1.05;
  }

  if (/door/i.test(name)) {
    return 0.92;
  }

  if (/(window|glass|light|mirror)/i.test(name)) {
    return 0.45;
  }

  return 0.58;
};

const findGroupAncestor = (object, model) => {
  let current = object;

  while (current.parent && current.parent !== model) {
    const lowered = `${current.name || ""}`.toLowerCase();
    if (!isGenericName(current.name) && PART_HINTS.some((hint) => lowered.includes(hint))) {
      return current;
    }
    current = current.parent;
  }

  return current.parent === model ? current : object;
};

const getLocalOffset = (parent, startWorld, offsetWorld) => {
  const localStart = parent.worldToLocal(startWorld.clone());
  const localEnd = parent.worldToLocal(startWorld.clone().add(offsetWorld));
  return localEnd.sub(localStart);
};

export const createExplodeController = ({ logger }) => {
  let model = null;
  let items = [];
  let factor = 0;
  let target = 0;

  const bind = (root) => {
    model = root;
    items = [];

    const modelCenter = getWorldCenter(root);
    const groups = new Map();
    let hasInternalComponents = false;

    root.updateMatrixWorld(true);

    root.traverse((child) => {
      const joinedName = `${child.name || ""}`.toLowerCase();
      if (INTERNAL_HINTS.some((hint) => joinedName.includes(hint))) {
        hasInternalComponents = true;
      }

      if (!child.isMesh) {
        return;
      }

      const group = findGroupAncestor(child, root);
      if (!group.parent || groups.has(group.uuid)) {
        return;
      }

      const groupName = `${group.name || ""}`.toLowerCase();
      const center = getWorldCenter(group);
      const direction = center.clone().sub(modelCenter);

      if (direction.lengthSq() < 0.0001) {
        direction.set((Math.random() - 0.5) * 0.2, 0.08, (Math.random() - 0.5) * 0.2);
      }

      direction.normalize();
      const multiplier = getMultiplier(groupName);
      const originalWorld = group.getWorldPosition(new THREE.Vector3());
      const offsetWorld = direction.multiplyScalar(multiplier);
      const offsetLocal = getLocalOffset(group.parent, originalWorld, offsetWorld);

      groups.set(group.uuid, {
        object: group,
        originalLocalPosition: group.position.clone(),
        offsetLocal,
      });
    });

    items = Array.from(groups.values());

    if (!hasInternalComponents) {
      logger.warn("No internal engine components detected - using visual separation only");
    }
  };

  const setExploded = (enabled) => {
    target = enabled ? 1 : 0;
  };

  const setExplodeLevel = (level) => {
    target = THREE.MathUtils.clamp(level, 0, 1);
  };

  const update = (delta) => {
    if (!model || items.length === 0) {
      return;
    }

    factor = dampValue(factor, target, 5, delta);
    if (Math.abs(factor - target) < 0.0005) {
      factor = target;
    }

    items.forEach((item) => {
      item.object.position.copy(
        item.originalLocalPosition.clone().addScaledVector(item.offsetLocal, factor),
      );
    });
  };

  const applyProgress = (value) => {
    factor = THREE.MathUtils.clamp(value, 0, 1);
    target = factor;
    items.forEach((item) => {
      item.object.position.copy(
        item.originalLocalPosition.clone().addScaledVector(item.offsetLocal, factor),
      );
    });
  };

  const reset = () => {
    factor = 0;
    target = 0;
    items.forEach((item) => {
      item.object.position.copy(item.originalLocalPosition);
    });
  };

  return {
    setup: bind,
    setExploded,
    setExplodeLevel,
    update,
    applyProgress,
    reset,
    getProgress: () => factor,
    getExplodeLevel: () => factor,
  };
};
