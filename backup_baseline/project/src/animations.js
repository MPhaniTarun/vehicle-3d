import * as THREE from "three";

const easeInOutCubic = (value) =>
  value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;

export const createAnimationManager = () => {
  const animations = new Set();

  const animate = ({
    from,
    to,
    duration = 900,
    easing = easeInOutCubic,
    onUpdate,
    onComplete,
  }) => {
    const animation = {
      elapsed: 0,
      duration,
      from,
      to,
      easing,
      onUpdate,
      onComplete,
    };

    animations.add(animation);
    onUpdate?.(from, 0);
    return () => animations.delete(animation);
  };

  const update = (deltaSeconds) => {
    animations.forEach((animation) => {
      animation.elapsed += deltaSeconds * 1000;
      const progress = Math.min(animation.elapsed / animation.duration, 1);
      const eased = animation.easing(progress);
      const nextValue = animation.from + (animation.to - animation.from) * eased;
      animation.onUpdate?.(nextValue, progress);

      if (progress >= 1) {
        animations.delete(animation);
        animation.onComplete?.();
      }
    });
  };

  const animateVector3 = ({
    vector,
    to,
    duration = 1000,
    onComplete,
  }) => {
    const from = vector.clone();
    animate({
      from: 0,
      to: 1,
      duration,
      onUpdate: (value) => {
        vector.lerpVectors(from, to, value);
      },
      onComplete,
    });
  };

  const animateQuaternion = ({
    quaternion,
    to,
    duration = 1000,
  }) => {
    const from = quaternion.clone();
    animate({
      from: 0,
      to: 1,
      duration,
      onUpdate: (value) => {
        THREE.Quaternion.slerp(from, to, quaternion, value);
      },
    });
  };

  return {
    animate,
    animateVector3,
    animateQuaternion,
    update,
  };
};
