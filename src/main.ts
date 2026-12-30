import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildMap } from './world/map';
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

  // PBR environment map — materials ko asli reflections / ambient roshni milti hai
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(
    60, window.innerWidth / window.innerHeight, 0.1, 300,
  );

  // Roshni — din ka aasman
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x8a7a5a, 0.6));
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  sun.position.set(30, 50, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -60;
  sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60;
  sun.shadow.camera.bottom = -60;
  sun.shadow.camera.far = 160;
  scene.add(sun);

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;

  buildMap(scene, world);
  const player = new Player(scene, world);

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
  const clock = new THREE.Clock();

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    world.timestep = dt;
    world.step();

    player.update(camYaw);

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
