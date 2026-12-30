import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Havelis } from './haveli';
import { createSign } from './sign';
import { groundMaterial, wallMaterial, aoTexture, aoSpotTexture, glowTexture } from './textures';
import { createWetStreet, createWaterKund } from './reflections';

export function buildMap(scene: THREE.Scene, world: RAPIER.World) {
  const sign = createSign(scene);
  const lamps: THREE.PointLight[] = [];
  const aoMap = aoTexture();
  const aoMat = new THREE.MeshBasicMaterial({
    color: 0x1e120c, alphaMap: aoMap, transparent: true, depthWrite: false, opacity: 0.65,
  });
  const aoSpotMat = new THREE.MeshBasicMaterial({
    color: 0x1e120c, alphaMap: aoSpotTexture(), transparent: true, depthWrite: false, opacity: 0.55,
  });
  const aoStrip = new THREE.PlaneGeometry(2.2, 6.9);
  const aoCircle = new THREE.PlaneGeometry(3.4, 3.4);

  // ---- Zameen (ground) ----
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 130),
    groundMaterial(),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -5);
  ground.receiveShadow = true;
  scene.add(ground);
  world.createCollider(RAPIER.ColliderDesc.cuboid(45, 0.5, 65).setTranslation(0, -0.5, -5));

  // ---- Gali (street) — geela pathar, asli planar reflections ke saath ----
  const wetStreet = createWetStreet(scene);

  // Havelis aur dukanein
  const names = ['भुजिया भंडार', 'रसगुल्ला घर', 'कचौरी', 'मोजड़ी'];
  const havelis = new Havelis();
  let i = 0;
  for (let z = 30; z >= -38; z -= 7) {
    if (z > -16 && z < -4) continue;
    for (const side of [-1, 1]) {
      const h = havelis.build(side * 8, z, -side * Math.PI / 2, 3 + (i % 3 === 0 ? 1 : 0), i);
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(3, h / 2, 3.3).setTranslation(side * 11, h / 2, z));
      // Chabutra — character controller is autostep se is par chadh sakta hai
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.28, 0.12, 3.3).setTranslation(side * 7.75, 0.12, z));
      sign(names[i % names.length], side * 7.5, 3, z, -side * Math.PI / 2);

      // Baked contact-AO: haveli ke neeche gali mein imli chhaya
      const ao = new THREE.Mesh(aoStrip, aoMat);
      ao.rotation.x = -Math.PI / 2;
      ao.rotation.z = side > 0 ? Math.PI : 0;
      ao.position.set(side * 6.9, 0.035, z);
      scene.add(ao);
      i++;
    }
  }
  havelis.addTo(scene);

  // ---- Map ki boundary (kinare ki deewarein) ----
  const wallMat = wallMaterial();
  const wallGeo = new THREE.BoxGeometry(18, 2.2, 0.6);
  for (const z of [40, -50]) {
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, 1.1, z);
    wall.castShadow = wall.receiveShadow = true;
    scene.add(wall);
    world.createCollider(RAPIER.ColliderDesc.cuboid(9, 1.1, 0.3).setTranslation(0, 1.1, z));
  }

  // ---- Chowk (beech ka khula hissa, z: -16 se -4) ----
  // Ped
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.35, 2.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 1 }),
  );
  trunk.position.set(0, 1.3, -10);
  trunk.castShadow = true;
  scene.add(trunk);
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.3, 1.3, 0.3).setTranslation(0, 1.3, -10));
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 1 });
  for (const [lx, ly, lz, r] of [[0, 3.6, -10, 1.6], [1.1, 3.1, -10.6, 1.1], [-1.1, 3.2, -9.4, 1.1]] as const) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), leafMat);
    leaf.position.set(lx, ly, lz);
    leaf.castShadow = true;
    scene.add(leaf);
  }

  // Chowk mein paani ka kund — dynamic cubemap reflections
  const waterKund = createWaterKund(scene, world);

  // Ped ke neeche bhi contact AO
  const treeAO = new THREE.Mesh(aoCircle, aoSpotMat);
  treeAO.rotation.x = -Math.PI / 2;
  treeAO.position.set(0, 0.035, -10);
  scene.add(treeAO);

  // ---- Gali ke batti-khambhe (lamps) ----
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.6, metalness: 0.4 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe9a8, emissive: 0xffc94d, emissiveIntensity: 1.6,
  });
  const glowMap = glowTexture();
  const lampZ = [25, 18, 11, 4, -20, -27, -34];
  lampZ.forEach((z, k) => {
    const side = k % 2 === 0 ? 1 : -1;
    const x = side * 6.8;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4, 8), poleMat);
    pole.position.set(x, 2, z);
    pole.castShadow = true;
    scene.add(pole);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.09, 2, 0.09).setTranslation(x, 2, z));

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
    bulb.position.set(x, 4.15, z);
    scene.add(bulb);

    // Batti ki asli roshni + glow halo (deewaron par garm bounce)
    const light = new THREE.PointLight(0xffb85c, 2.5, 18, 2);
    light.position.set(x, 4.1, z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowMap, blending: THREE.AdditiveBlending, transparent: true,
      depthWrite: false, opacity: 0.35,
    }));
    glow.scale.set(2.4, 2.4, 1);
    light.add(glow);
    light.userData.glow = glow;
    scene.add(light);
    lamps.push(light);
  });

  return { lamps, wetStreet, waterKund };
}
