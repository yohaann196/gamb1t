import type * as THREE from 'three';

/** A self-contained 3D view (world map, battle board, cutscene set). */
export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(dt: number, time: number): void;
  onPointerDown?(e: PointerEvent, ndc: THREE.Vector2): void;
  onPointerMove?(e: PointerEvent, ndc: THREE.Vector2): void;
  onPointerUp?(e: PointerEvent, ndc: THREE.Vector2): void;
  onWheel?(e: WheelEvent): void;
  onKey?(e: KeyboardEvent, down: boolean): void;
  dispose?(): void;
  onActivate?(): void;
  onDeactivate?(): void;
}
