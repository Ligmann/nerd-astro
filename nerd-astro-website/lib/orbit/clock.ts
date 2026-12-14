/** Simulated time: runs at `speed` times real time. 0 = paused, negative = backwards. */
export class Clock {
  static readonly RANGE = 3 * 864e5;        // the elements are only good for a few days around their epoch
  speed = 1;
  live = true;
  private base = Date.now();
  private mark = performance.now();

  now(): number {
    if (this.live) return Date.now();
    const t = this.base + (performance.now() - this.mark) * this.speed;
    const lo = Date.now() - Clock.RANGE, hi = Date.now() + Clock.RANGE;
    if (t < lo || t > hi) { this.base = Math.min(hi, Math.max(lo, t)); this.mark = performance.now(); this.speed = 0; return this.base; }
    return t;
  }
  setSpeed(s: number) { this.base = this.now(); this.mark = performance.now(); this.speed = s; this.live = false; }
  seek(t: number) { this.base = t; this.mark = performance.now(); this.live = false; }
  goLive() { this.live = true; this.speed = 1; }
}
