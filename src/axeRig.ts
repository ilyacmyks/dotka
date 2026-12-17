import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";

const media = `${import.meta.env.BASE_URL}media/`;

const PARTS: Record<
  string,
  {
    color: string;
    normal: string;
    metal?: string;
    emissive?: string;
    emissiveTint?: number;
    roughness: number;
    metalness: number;
  }
> = {
  axe_base: {
    color: "__axe_base_color",
    normal: "__axe_base_normal",
    metal: "__axe_base_metalnessMask",
    emissive: "__axe_base_selfIllumMask",
    emissiveTint: 0xffb830,
    roughness: 0.64,
    metalness: 0.12,
  },
  axe_hair: {
    color: "axe_hair_color",
    normal: "axe_hair_normal",
    roughness: 0.78,
    metalness: 0.05,
  },
  axe_armor: {
    color: "axe_armor_color",
    normal: "axe_armor_normal",
    metal: "axe_armor_metalnessMask",
    roughness: 0.4,
    metalness: 0.8,
  },
  axe_belt: {
    color: "axe_belt_color",
    normal: "axe_belt_normal",
    metal: "axe_belt_metalnessMask",
    roughness: 0.54,
    metalness: 0.48,
  },
  axe_weapon: {
    color: "axe_weapon_color",
    normal: "axe_weapon_normal",
    metal: "axe_weapon_metalnessMask",
    emissive: "axe_weapon_selfIllumMask",
    emissiveTint: 0xff5a2c,
    roughness: 0.32,
    metalness: 0.9,
  },
};

export type AxeRigState = {
  mode: "idle" | "chip" | "dig" | "miss" | "victory";
  digProgress: number;
  digIntensity: number;
  chopPulse: number;
  chipPulse: number;
  missPulse: number;
};

export type LoadedAxeRig = {
  rootGroup: THREE.Group;
  slashRing: THREE.Mesh;
  auraLight: THREE.PointLight;
  update: (timeSec: number, dt: number, state: AxeRigState) => void;
  dispose: () => void;
};

export function loadAxeRig(maxAnisotropy = 4): Promise<LoadedAxeRig> {
  return new Promise((resolve, reject) => {
    const manager = new THREE.LoadingManager();
    const placeholders: THREE.Texture[] = [];
    const dummyLoader = new THREE.TextureLoader();
    dummyLoader.load = () => {
      const tex = new THREE.Texture<HTMLImageElement>();
      placeholders.push(tex);
      return tex;
    };
    manager.addHandler(/\.tga$/i, dummyLoader);

    const texLoader = new THREE.TextureLoader();
    const loadedTextures: THREE.Texture[] = [];
    const materials: THREE.Material[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const skeletons: THREE.Skeleton[] = [];

    const loadMap = (name: string, srgb: boolean) => {
      const t = texLoader.load(`${media}${name}.webp`);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = maxAnisotropy;
      loadedTextures.push(t);
      return t;
    };

    new FBXLoader(manager).load(
      `${media}axe_econ.fbx`,
      (fbx) => {
        const topBones = new Map<string, THREE.Bone>();
        const leafBones = new Map<string, THREE.Bone>();
        const restRot = new Map<string, THREE.Euler>();
        let weaponSourceMesh: THREE.Mesh | null = null;
        let weaponMat: THREE.MeshStandardMaterial | null = null;

        fbx.traverse((obj) => {
          if ((obj as THREE.Bone).isBone) {
            const bone = obj as THREE.Bone;
            if (bone.parent?.name !== bone.name && !topBones.has(bone.name)) {
              topBones.set(bone.name, bone);
            }
            leafBones.set(bone.name, bone);
          }
          if (!(obj instanceof THREE.Mesh)) return;
          geometries.push(obj.geometry);
          if (obj instanceof THREE.SkinnedMesh) {
            skeletons.push(obj.skeleton);
            obj.frustumCulled = false;
          }
          for (const m of [obj.material].flat()) materials.push(m);

          const spec = PARTS[obj.name];
          if (!spec) return;
          const mat = new THREE.MeshStandardMaterial({
            map: loadMap(spec.color, true),
            normalMap: loadMap(spec.normal, false),
            normalScale: new THREE.Vector2(1.15, 1.15),
            metalnessMap: spec.metal ? loadMap(spec.metal, false) : null,
            emissiveMap: spec.emissive ? loadMap(spec.emissive, false) : null,
            emissive: new THREE.Color(spec.emissiveTint ?? 0x000000),
            emissiveIntensity: spec.emissive ? 1.55 : 0,
            roughness: spec.roughness,
            metalness: spec.metalness,
          });
          materials.push(mat);
          obj.material = mat;

          if (obj.name === "axe_weapon") {
            weaponSourceMesh = obj;
            weaponMat = mat;
          }
        });

        // Record rest rotations of all skeletal control bones
        for (const [name, bone] of topBones) {
          restRot.set(name, bone.rotation.clone());
        }

        // Replace Workshop's origin-bound SkinnedMesh weapon with a clean rigid Mesh
        // driven by two-handed IK directly through wrist_R and wrist_L in front of the torso!
        let rigidWeapon: THREE.Mesh | null = null;
        if (weaponSourceMesh && weaponMat) {
          (weaponSourceMesh as THREE.Mesh).visible = false;
          rigidWeapon = new THREE.Mesh((weaponSourceMesh as THREE.Mesh).geometry, weaponMat);
          rigidWeapon.frustumCulled = false;
          fbx.add(rigidWeapon);
        }

        // Normalize height & ground feet at Y = 0 using body bounds
        fbx.updateMatrixWorld(true);
        const bodyMesh = fbx.getObjectByName("axe_base") ?? fbx;
        const bounds = new THREE.Box3().setFromObject(bodyMesh, true);
        const height = Math.max(1, bounds.max.y - bounds.min.y);
        // ~27.5% of viewport height so when feet sit at 64% Y, Axe's torso is dead-center at 50% Y and head at ~36.5% Y!
        const scale = 1.68 / height;
        const center = bounds.getCenter(new THREE.Vector3());
        fbx.scale.setScalar(scale);
        fbx.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

        const bodyPivot = new THREE.Group();
        bodyPivot.add(fbx);

        const rootGroup = new THREE.Group();
        rootGroup.add(bodyPivot);

        // Glowing Counter Helix / Culling Blade 3D crimson slash arc around Axe
        const ringGeo = new THREE.RingGeometry(0.58, 1.16, 48, 1, 0, Math.PI * 1.5);
        geometries.push(ringGeo);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xff5428,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        materials.push(ringMat);
        const slashRing = new THREE.Mesh(ringGeo, ringMat);
        slashRing.rotation.x = Math.PI * 0.48;
        slashRing.position.set(0, 0.82, 0.14);
        bodyPivot.add(slashRing);

        const auraLight = new THREE.PointLight(0xff5228, 0, 5.5, 1.6);
        auraLight.position.set(0, 0.72, 0.95);
        bodyPivot.add(auraLight);

        const poseBone = (name: string, dx = 0, dy = 0, dz = 0) => {
          const b = topBones.get(name);
          const r = restRot.get(name);
          if (!b || !r) return;
          b.rotation.set(r.x + dx, r.y + dy, r.z + dz);
        };

        // Curl fingers of both gauntlets into a firm grip around the wooden shaft
        for (const side of ["L", "R"]) {
          for (const finger of ["index_0", "index_1", "index_2", "mid_0", "mid_1", "mid_2"]) {
            poseBone(`${finger}_${side}`, 0, 0, 0.55);
          }
          poseBone(`thumb_0_${side}`, 0.25, 0.25, 0.35);
          poseBone(`thumb_1_${side}`, 0, 0, 0.4);
        }

        const wristR = leafBones.get("wrist_R");
        const wristL = leafBones.get("wrist_L");
        const fbxInvMat = new THREE.Matrix4();
        const pR = new THREE.Vector3();
        const pL = new THREE.Vector3();
        const yAxis = new THREE.Vector3();
        const xAxis = new THREE.Vector3();
        const zAxis = new THREE.Vector3();
        const faceHint = new THREE.Vector3();
        const basisMat = new THREE.Matrix4();

        // Align rigid battleaxe through both gauntlets in fbx local space — zero belly clipping!
        const syncTwoHandedWeapon = (bladeForwardTilt = 0.2) => {
          if (!rigidWeapon || !wristR || !wristL) return;
          fbx.updateMatrixWorld(true);
          fbxInvMat.copy(fbx.matrixWorld).invert();
          wristR.getWorldPosition(pR).applyMatrix4(fbxInvMat);
          wristL.getWorldPosition(pL).applyMatrix4(fbxInvMat);

          // Push grip line slightly forward into the palms (+6 units along +Z) so shaft sits cleanly in front of armor/belly
          pR.z += 6.5;
          pL.z += 7.5;

          yAxis.copy(pR).sub(pL);
          if (yAxis.lengthSq() < 1e-4) yAxis.set(-1, 0.3, 0).normalize();
          else yAxis.normalize();

          faceHint.set(0, bladeForwardTilt, 1).normalize();
          xAxis.crossVectors(yAxis, faceHint);
          if (xAxis.lengthSq() < 1e-4) xAxis.set(0, 1, 0);
          else xAxis.normalize();
          zAxis.crossVectors(xAxis, yAxis).normalize();

          basisMat.makeBasis(xAxis, yAxis, zAxis);
          rigidWeapon.quaternion.setFromRotationMatrix(basisMat);
          // Place upper leather grip (y_local = +22) directly inside right gauntlet wrist_R
          rigidWeapon.position.copy(pR).addScaledVector(yAxis, -22);
        };

        let spinAngle = 0;

        const update = (t: number, dt: number, st: AxeRigState) => {
          const breath = Math.sin(t * 2.3);
          const slowSway = Math.sin(t * 1.15);

          if (st.mode === "dig") {
            const p = st.digProgress;
            const slamWave = Math.sin(t * 24);
            const helixActive = st.digIntensity > 0.3 && p > 0.15 && p < 0.86;

            if (p < 0.15) {
              // Culling Blade leap & high two-handed wind-up!
              const w = p / 0.15;
              const ease = Math.sin(w * Math.PI * 0.5);
              bodyPivot.position.y = ease * 0.34;
              bodyPivot.rotation.y = THREE.MathUtils.lerp(
                bodyPivot.rotation.y,
                -0.14,
                Math.min(1, dt * 12),
              );
              poseBone("spine1", 0, -0.2 * ease, 0);
              poseBone("spine2", 0, -0.16 * ease, 0);
              poseBone("bicep_R", -0.6 + 0.55 * ease, 1.15, 0.25 + 0.35 * ease);
              poseBone("elbow_R", 0, 0.15, 0);
              poseBone("bicep_L", -0.6 + 0.45 * ease, -0.2, 0.6 + 0.25 * ease);
              poseBone("elbow_L", 0, -0.75, 0);
              poseBone("head", 0, 0.18 * ease, 0);
              syncTwoHandedWeapon(0.4);
              ringMat.opacity = ease * 0.36;
              slashRing.rotation.x = Math.PI * 0.16;
              slashRing.rotation.z = t * 8;
              auraLight.intensity = 2.5 * ease;
            } else if (helixActive) {
              // Counter Helix 360° whirlwind cleave!
              spinAngle += dt * (13.5 + st.digIntensity * 9);
              bodyPivot.rotation.y = spinAngle;
              bodyPivot.position.y = Math.abs(Math.sin(t * 18)) * 0.09;
              poseBone("spine1", 0, 0.2, 0.16);
              poseBone("spine2", 0, 0.16, 0);
              poseBone("bicep_R", -0.48, 0.92, 0.42);
              poseBone("elbow_R", 0, -0.15, 0);
              poseBone("bicep_L", -0.55, -0.25, 0.55);
              poseBone("elbow_L", 0, -0.7, 0);
              syncTwoHandedWeapon(0.05);
              ringMat.opacity = 0.75;
              slashRing.rotation.x = Math.PI * 0.48;
              slashRing.rotation.z = -spinAngle * 1.4;
              slashRing.scale.setScalar(1 + st.chopPulse * 0.28);
              auraLight.intensity = 4.2 + st.chopPulse * 3;
            } else {
              // Heavy downward Culling Blade slams into the Ancient seals
              spinAngle = THREE.MathUtils.lerp(
                spinAngle % (Math.PI * 2),
                0.12,
                Math.min(1, dt * 10),
              );
              bodyPivot.rotation.y = spinAngle;
              const chop = Math.max(0, slamWave) * 0.7 + st.chopPulse * 0.5;
              bodyPivot.position.y = Math.max(0, -slamWave) * 0.12;
              poseBone("spine1", 0, 0.28 * chop - 0.06, 0);
              poseBone("spine2", 0, 0.22 * chop, 0);
              poseBone("neck1", 0, -0.16 * chop, 0);
              poseBone("bicep_R", -0.62 - 0.35 * chop, 1.15 - 0.2 * chop, 0.22 + 0.3 * chop);
              poseBone("elbow_R", 0, 0.1, 0);
              poseBone("bicep_L", -0.6 - 0.22 * chop, -0.2, 0.6 + 0.2 * chop);
              poseBone("elbow_L", 0, -0.78, 0);
              poseBone("thigh_L", 0, -0.15 * chop, 0);
              poseBone("thigh_R", 0, 0.15 * chop, 0);
              syncTwoHandedWeapon(0.35);
              ringMat.opacity = st.chopPulse * 0.68;
              slashRing.rotation.x = 0.25;
              slashRing.rotation.y = Math.PI * 0.42;
              slashRing.rotation.z = -t * 14;
              auraLight.intensity = 2.4 + st.chopPulse * 3.2;
            }
            return;
          }

          // Heroic Dota 2 menu combat stance: two-handed battleaxe held cleanly in front of chest
          spinAngle = 0;
          const targetYaw = 0.14 + slowSway * 0.045 - st.missPulse * Math.sin(t * 36) * 0.22;
          bodyPivot.rotation.y = THREE.MathUtils.lerp(
            bodyPivot.rotation.y,
            targetYaw,
            Math.min(1, dt * 8),
          );
          bodyPivot.position.y = THREE.MathUtils.lerp(
            bodyPivot.position.y,
            0,
            Math.min(1, dt * 10),
          );

          const chip = st.chipPulse;
          const miss = st.missPulse;

          poseBone("spine1", 0, breath * 0.032 + chip * 0.16 - miss * 0.12, slowSway * 0.02);
          poseBone("spine2", 0, breath * 0.038 + chip * 0.11, 0);
          poseBone("spine3", 0, breath * 0.028, 0);
          poseBone("neck1", 0, -breath * 0.028, 0);
          poseBone(
            "head",
            Math.sin(t * 0.9) * 0.055,
            -0.05 + breath * 0.02,
            miss * Math.sin(t * 40) * 0.18,
          );

          // Right hand holds upper haft; Left hand holds lower haft cleanly in front of torso
          poseBone("bicep_R", -0.6 - chip * 0.26 + breath * 0.03, 1.18, 0.2 + chip * 0.22);
          poseBone("elbow_R", 0, 0.08 + breath * 0.03, 0);
          poseBone("wrist_R", 0, 0, -0.1);

          poseBone("bicep_L", -0.58 - chip * 0.18 + breath * 0.025, -0.22, 0.62 + chip * 0.15);
          poseBone("elbow_L", 0, -0.82 + breath * 0.025, 0);
          poseBone("wrist_L", 0, 0, 0.1);

          poseBone("thigh_L", 0, -chip * 0.07, 0);
          poseBone("thigh_R", 0, chip * 0.07, 0);

          syncTwoHandedWeapon(0.22);

          ringMat.opacity = Math.max(0, chip * 0.32);
          slashRing.rotation.set(Math.PI * 0.45, 0, t * 5);
          slashRing.scale.setScalar(0.88 + chip * 0.18);
          auraLight.intensity = 0.55 + chip * 1.8;
        };

        const dispose = () => {
          loadedTextures.forEach((t) => t.dispose());
          placeholders.forEach((t) => t.dispose());
          skeletons.forEach((s) => s.dispose());
          geometries.forEach((g) => g.dispose());
          materials.forEach((m) => m.dispose());
        };

        resolve({ rootGroup, slashRing, auraLight, update, dispose });
      },
      undefined,
      (err) => reject(err),
    );
  });
}
