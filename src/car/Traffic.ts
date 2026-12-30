import * as THREE from 'three';
import type { Track } from './track';

type VehicleKind = 'rickshaw' | 'truck' | 'bus' | 'van';

interface Vehicle {
  mesh: THREE.Group;
  arc: number;
  lane: number;
  speed: number;
  oncoming: boolean;
  halfLength: number;
}

const COLORS = [0xf2c23c, 0x2f7d4f, 0xdedad0, 0x3a4a63, 0xc0392b, 0xe0783c, 0x6b8e23];

function createVehicle(kind: VehicleKind, rand: () => number): { group: THREE.Group; halfLength: number } {
  const group = new THREE.Group();
  const bodyColor = COLORS[Math.floor(rand() * COLORS.length)];
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1b2836,
    roughness: 0.15,
    metalness: 0.6,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.95 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cf,
    emissive: 0xffe6a8,
    emissiveIntensity: 1.6,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x4d0d0f,
    emissive: 0xd4342a,
    emissiveIntensity: 1.4,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };

  const addWheels = (positions: [number, number][], radius = 0.34): void => {
    for (const [x, z] of positions) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.24, 12), rubber);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, radius, z);
      group.add(wheel);
    }
  };

  let halfLength = 2.1;

  if (kind === 'rickshaw') {
    halfLength = 1.4;
    addBox(1.3, 0.75, 2.3, 0, 0.72, 0, bodyMat);
    addBox(1.24, 0.62, 1.0, 0, 1.36, -0.25, darkMat);
    addBox(1.16, 0.55, 0.08, 0, 1.4, 0.32, glassMat);
    addBox(0.9, 0.6, 0.7, 0, 1.05, 0.95, bodyMat);
    addBox(0.6, 0.22, 0.1, 0, 0.95, 1.34, lampMat);
    addBox(0.7, 0.16, 0.08, 0, 0.85, -1.17, tailMat);
    addWheels(
      [
        [-0.62, 0.85],
        [0.62, 0.85],
        [0, -0.95],
      ],
      0.3,
    );
  } else if (kind === 'truck') {
    halfLength = 3.6;
    addBox(2.3, 1.6, 2.0, 0, 1.35, 2.3, bodyMat);
    addBox(2.1, 0.7, 0.1, 0, 1.85, 3.32, glassMat);
    addBox(2.4, 2.4, 4.6, 0, 1.75, -1.1, darkMat);
    addBox(2.42, 0.5, 4.62, 0, 2.9, -1.1, bodyMat);
    addBox(0.5, 0.25, 0.12, -0.8, 1.1, 3.34, lampMat);
    addBox(0.5, 0.25, 0.12, 0.8, 1.1, 3.34, lampMat);
    addBox(1.8, 0.2, 0.1, 0, 1.0, -3.42, tailMat);
    addWheels(
      [
        [-1.05, 2.4],
        [1.05, 2.4],
        [-1.05, -1.9],
        [1.05, -1.9],
      ],
      0.46,
    );
  } else if (kind === 'bus') {
    halfLength = 4.2;
    addBox(2.5, 2.7, 8.4, 0, 1.9, 0, bodyMat);
    addBox(2.4, 0.75, 0.1, 0, 2.35, 4.22, glassMat);
    for (let i = -2; i <= 2; i++) {
      addBox(0.12, 0.85, 1.1, -1.27, 2.25, i * 1.5, glassMat);
      addBox(0.12, 0.85, 1.1, 1.27, 2.25, i * 1.5, glassMat);
    }
    addBox(2.45, 0.4, 8.35, 0, 3.3, 0, darkMat);
    addBox(1.6, 0.24, 0.1, 0, 0.95, 4.25, tailMat);
    addWheels(
      [
        [-1.15, 2.9],
        [1.15, 2.9],
        [-1.15, -2.7],
        [1.15, -2.7],
      ],
      0.5,
    );
  } else {
    halfLength = 2.5;
    addBox(1.9, 1.5, 4.6, 0, 1.15, 0, bodyMat);
    addBox(1.7, 0.6, 1.4, 0, 1.9, -0.4, bodyMat);
    addBox(1.66, 0.5, 0.12, 0, 1.55, 2.24, glassMat);
    addBox(1.7, 0.5, 0.12, 0, 1.6, -2.2, glassMat);
    addBox(0.55, 0.22, 0.1, -0.6, 0.95, 2.35, lampMat);
    addBox(0.55, 0.22, 0.1, 0.6, 0.95, 2.35, lampMat);
    addBox(1.2, 0.2, 0.1, 0, 0.95, -2.34, tailMat);
    addWheels(
      [
        [-0.9, 1.5],
        [0.9, 1.5],
        [-0.9, -1.55],
        [0.9, -1.55],
      ],
      0.36,
    );
  }

  return { group, halfLength };
}

/** Ambient street traffic: slow same-direction vehicles plus oncoming ones. */
export class Traffic {
  readonly group = new THREE.Group();
  private readonly vehicles: Vehicle[] = [];

  constructor(private readonly track: Track, count = 11) {
    this.group.name = 'traffic';
    let seed = 9182;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const kinds: VehicleKind[] = ['rickshaw', 'van', 'truck', 'bus', 'rickshaw', 'van'];

    for (let i = 0; i < count; i++) {
      const kind = kinds[Math.floor(rand() * kinds.length)];
      const { group, halfLength } = createVehicle(kind, rand);
      const oncoming = i % 3 === 0;
      const vehicle: Vehicle = {
        mesh: group,
        arc: ((i + 0.6) / count) * track.length + rand() * 12,
        lane: oncoming ? -3.5 : 3.5,
        speed: oncoming ? 7 + rand() * 5 : 8 + rand() * 6,
        oncoming,
        halfLength,
      };
      this.vehicles.push(vehicle);
      this.group.add(group);
      this.place(vehicle);
    }
  }

  private place(vehicle: Vehicle): void {
    const s = this.track.atArc(vehicle.arc);
    vehicle.mesh.position.set(
      s.x + s.rx * vehicle.lane,
      0,
      s.z + s.rz * vehicle.lane,
    );
    vehicle.mesh.rotation.y = Math.atan2(s.tx, s.tz) + (vehicle.oncoming ? Math.PI : 0);
  }

  update(dt: number): void {
    for (const vehicle of this.vehicles) {
      vehicle.arc += (vehicle.oncoming ? -vehicle.speed : vehicle.speed) * dt;
      this.place(vehicle);
    }
  }

  /** Distance-based overlap test against the player car. */
  hits(x: number, z: number, radius = 1.5): boolean {
    for (const vehicle of this.vehicles) {
      const dx = x - vehicle.mesh.position.x;
      const dz = z - vehicle.mesh.position.z;
      const reach = vehicle.halfLength + radius;
      if (dx * dx + dz * dz < reach * reach * 0.72) return true;
    }
    return false;
  }
}
