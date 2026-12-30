export interface DriveInput {
  throttle: number;
  brake: number;
  steer: number;
  drift: boolean;
  nitro: boolean;
}

export interface TouchState {
  left: boolean;
  right: boolean;
  throttle: boolean;
  brake: boolean;
  nitro: boolean;
}

type Action = 'pause' | 'camera' | 'restart';

const DRIVING_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'ShiftLeft',
  'ShiftRight',
]);

/** Keyboard + on-screen pad input, mapped to game actions. */
export class InputManager {
  readonly touch: TouchState = {
    left: false,
    right: false,
    throttle: false,
    brake: false,
    nitro: false,
  };
  private readonly keys = new Set<string>();
  private readonly pressed = new Set<Action>();
  private enabled = true;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (DRIVING_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'Escape' || e.code === 'KeyP') this.pressed.add('pause');
    if (e.code === 'KeyC') this.pressed.add('camera');
    if (e.code === 'KeyR') this.pressed.add('restart');
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
      // keeps the first Tab-less interaction working (audio unlock, start race)
      this.firstGesture?.();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
  };

  firstGesture: (() => void) | null = null;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.keys.clear();
  }

  get drive(): DriveInput {
    if (!this.enabled) {
      return { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };
    }
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    return {
      throttle: this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.throttle ? 1 : 0,
      brake: this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake ? 1 : 0,
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      nitro: this.keys.has('Space') || this.touch.nitro,
    };
  }

  /** One-shot action check; clears the flag so it only fires once. */
  consume(action: Action): boolean {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
