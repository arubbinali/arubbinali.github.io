// A stopwatch that does not count but remembers when it was started. So it cannot fall behind.
// All times are milliseconds, and those of the clicks themselves, not of when the page got to them.
export class Watch {
  constructor() { this.before = 0; this.from = null; this.laps = []; }
  get running() { return this.from != null; }
  get used() { return this.running || this.before > 0; }
  long(at) { return this.before + (this.from == null ? 0 : Math.max(0, at - this.from)); }
  start(at) { if (this.from == null) this.from = at; }
  stop(at) { if (this.from == null) return; this.before = this.long(at); this.from = null; }
  toggle(at) { if (this.running) this.stop(at); else this.start(at); }
  lap(at) {
    const all = this.long(at), last = this.laps[this.laps.length - 1]?.all ?? 0;
    if (this.running && all > last) this.laps.push({ long: all - last, all });
  }
  reset() { this.before = 0; this.from = null; this.laps = []; }
  // The fastest and the slowest lap, once there are two that differ.
  ends() {
    if (this.laps.length < 2) return [-1, -1];
    const all = this.laps.map((one) => one.long), least = Math.min(...all), most = Math.max(...all);
    return least === most ? [-1, -1] : [all.indexOf(least), all.indexOf(most)];
  }
}
