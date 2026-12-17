import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { loadAxeRig } from "./axeRig";
import type { AxeRigState } from "./axeRig";

type Props = {
  rigStateRef: React.RefObject<AxeRigState>;
  screenYRatio: number;
};

const media = `${import.meta.env.BASE_URL}media/`;
const FOV_DEG = 30;
const CAM_Z = 11.4;
const VISIBLE_H_AT_ZERO = 2 * CAM_Z * Math.tan((FOV_DEG * Math.PI) / 360);

export default function HeroStage3D({ rigStateRef, screenYRatio }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const ratioRef = useRef(screenYRatio);
  ratioRef.current = screenYRatio;
  const [ready, setReady] = useState<"loading" | "webgl" | "fallback">("loading");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setReady("fallback");
      return;
    }

    let alive = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Fullscreen transparent viewport: Axe has the entire screen around him and can NEVER clip!
    const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 45);
    camera.position.set(0, 0, CAM_Z);
    camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xf6efe9, 0x201c2e, 2.25);
    const keyLight = new THREE.DirectionalLight(0xffe8d6, 3.25);
    keyLight.position.set(2.2, 5.2, 6.5);
    const radiantRim = new THREE.DirectionalLight(0x3ce5d8, 2.7);
    radiantRim.position.set(-5.4, 2.4, -2.2);
    const direRim = new THREE.DirectionalLight(0xff5238, 2.95);
    direRim.position.set(5.4, 1.5, -2.2);
    const underGlow = new THREE.DirectionalLight(0xff6b3d, 1.95);
    underGlow.position.set(0, -4.5, 3);
    scene.add(hemi, keyLight, radiantRim, direRim, underGlow);

    let rigCleanup: (() => void) | null = null;
    let heroGroup: THREE.Group | null = null;

    const updateScale = () => {
      if (!heroGroup) return;
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      const aspect = w / Math.max(1, h);
      const portraitFactor = Math.min(1, Math.max(0.66, aspect / 0.68));
      const shortHeightFactor = h < 520 ? Math.max(0.68, h / 560) : 1;
      heroGroup.scale.setScalar(Math.min(portraitFactor, shortHeightFactor));
    };

    loadAxeRig(Math.min(8, renderer.capabilities.getMaxAnisotropy()))
      .then((rig) => {
        if (!alive) {
          rig.dispose();
          return;
        }
        rigCleanup = rig.dispose;
        heroGroup = rig.rootGroup;
        updateScale();
        scene.add(rig.rootGroup);
        setReady("webgl");

        let prev = performance.now();
        renderer.setAnimationLoop((now) => {
          const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
          prev = now;
          const st = rigStateRef.current;
          st.chopPulse *= Math.exp(-dt * 10);
          st.chipPulse *= Math.exp(-dt * 9);
          st.missPulse *= Math.exp(-dt * 7);

          const footWorldY = (0.5 - ratioRef.current) * VISIBLE_H_AT_ZERO;
          rig.rootGroup.position.y = footWorldY;
          rig.update(now / 1000, dt, st);
          renderer.render(scene, camera);
        });
      })
      .catch(() => {
        if (alive) setReady("fallback");
      });

    const resize = new ResizeObserver(() => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      updateScale();
    });
    resize.observe(host);

    return () => {
      alive = false;
      resize.disconnect();
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.domElement.remove();
      rigCleanup?.();
    };
  }, [rigStateRef]);

  return (
    <div className="hero-stage-fullscreen" aria-hidden="true">
      <div ref={hostRef} className="hero-stage-canvas" />
      {ready !== "webgl" && (
        <img
          className="hero-stage-fallback"
          style={{ top: `${screenYRatio * 100}%` }}
          src={`${media}axe-pose.webp`}
          alt=""
        />
      )}
    </div>
  );
}
