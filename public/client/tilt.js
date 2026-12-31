// Steering by turning the whole phone like a wheel. A browser gives the sensors only to a safe address: https, or the inside of the app.
import { PHONE } from './phone.js';

export const TILTS = PHONE && globalThis.isSecureContext && 'DeviceMotionEvent' in globalThis;
const LOCK = 28, STILL = 1.5;

export class Tilt {
  constructor() {
    Object.assign(this, { deg: 0, on: false });
    // Gravity along the screen and across it. Some phones tell it with the other sign: their quotient is the same.
    this.feel = ({ accelerationIncludingGravity: g }) => {
      const a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180, x = g.x * Math.cos(a) + g.y * Math.sin(a), y = g.y * Math.cos(a) - g.x * Math.sin(a);
      // In a phone that lies flat the wheel has no upper side.
      if (Math.hypot(x, y) > 2)
        this.deg += (-Math.atan(x / y) * 180 / Math.PI - this.deg) * .35;
    };
  }
  // Called from a touch: an iPhone allows the sensors only then. Tells whether the player has not refused them.
  start() {
    if (!this.on)
      addEventListener('devicemotion', this.feel);
    this.on = true;
    return DeviceMotionEvent.requestPermission?.().then(a => a !== 'denied', () => true) ?? true;
  }
  stop() {
    removeEventListener('devicemotion', this.feel);
    Object.assign(this, { deg: 0, on: false });
  }
  // -1 left … 1 right. turn: how much the wheel turns under the same hand.
  read(turn) { return Math.sign(this.deg) * Math.min(1, Math.max(0, Math.abs(this.deg) - STILL) / (LOCK - STILL) * turn); }
}
