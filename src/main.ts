import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildMap } from './world/map';
import { setupLighting } from './world/lighting';
import { createDynamicEnvironment } from './world/reflections';
import { Player } from './player';

async function init() {
  await RAPIER.init();

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  document.getElementById('app')!.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87b5d6);
  scene.fog = new THREE.Fog(0x87b5d6, 45, 130);

  const camera = new THREE.PerspectiveCamera(
    60, window.innerWidth / window.innerHeight, 0.1, 400,
  );

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;

  const { lamps, wetStreet, waterKund } = buildMap(scene, world);
  const lighting = setupLighting(scene, renderer, lamps);
  const reflections = createDynamicEnvironment(renderer, scene, [wetStreet.reflector]);
  reflections.refresh();
  const player = new Player(scene, world);

  // T dabane par waqt badlein: subah / shaam / sandhya
  const toast = document.getElementById('toast')!;
  let toastTimer = 0;
  const labels: Record<string, string> = {
    subah: '☀️ सुबह', shaam: '🌅 सुनहरी शाम', sandhya: '🌙 संध्या — बत्तियाँ जल गईं',
  };
  function showToast(msg: string) {
    toast.textContent = msg;
    toast.style.opacity = '1';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.style.opacity = '0'; }, 2200);
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyT') {
      showToast(labels[lighting.cyclePreset()]);
      reflections.refresh(); // naye waqt ki roshni ke saath reflections dobara bake karo
    }
  });
  showToast(labels[lighting.preset]);

  // ---- Camera (mouse se ghoomana) ----
  let camYaw = 0; // khiladi gali ki taraf dekhe
  let camPitch = 0.32;
  const hint = document.getElementById('hint')!;
  renderer.domElement.addEventListener('click', () => {
    renderer.domElement.requestPointerLock();
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    hint.style.display = locked ? 'none' : 'block';
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== renderer.domElement) return;
    camYaw -= e.movementX * 0.0025;
    camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0025, -0.2, 1.1);
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  document.getElementById('loading')?.remove();

  const camTarget = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const sunDir = new THREE.Vector3();
  const clock = new THREE.Clock();

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    world.timestep = dt;
    world.step();

    player.update(dt, camYaw);
    lighting.followPlayer(player.position.x, player.position.z);
    sunDir.subVectors(lighting.sun.position, lighting.sun.target.position).normalize();
    wetStreet.update(clock.elapsedTime, sunDir, lighting.sun.color);
    waterKund.update(dt);
    reflections.update(dt);

    // Teesre vyakti wala camera (third-person follow)
    const p = player.position;
    camTarget.set(p.x, p.y + 1.1, p.z);
    const dist = 7;
    camPos.set(
      p.x + Math.sin(camYaw) * Math.cos(camPitch) * dist,
      p.y + 1.1 + Math.sin(camPitch) * dist,
      p.z + Math.cos(camYaw) * Math.cos(camPitch) * dist,
    );
    camera.position.lerp(camPos, 1 - Math.pow(0.0001, dt));
    camera.lookAt(camTarget);

    renderer.render(scene, camera);
  }
  loop();
}

init();
