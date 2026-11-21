const SAMPLES = 512;
const BINS = 1000;
const BIN_MS = 0.05;

export class PerfGraph {
  readonly canvas = document.createElement("canvas");
  private readonly g: CanvasRenderingContext2D;
  private readonly frame = new Float32Array(SAMPLES);
  private readonly frameBins = new Uint32Array(BINS);
  private readonly workBins = new Uint32Array(BINS);
  private total = 0;
  private head = 0;
  private sinceDraw = 0;
  visible = false;

  constructor() {
    this.canvas.width = 280;
    this.canvas.height = 96;
    this.canvas.className = "perf";
    this.canvas.hidden = true;
    this.g = this.canvas.getContext("2d")!;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.canvas.hidden = !this.visible;
    this.reset();
  }

  private percentile(bins: Uint32Array, q: number): number {
    let need = Math.max(1, Math.ceil(this.total * q));
    for (let i = 0; i < BINS; i++) {
      need -= bins[i];
      if (need <= 0) return (i + 1) * BIN_MS;
    }
    return BINS * BIN_MS;
  }

  reset(): void {
    this.frameBins.fill(0);
    this.workBins.fill(0);
    this.total = 0;
  }

  /** Returns frame and script time percentiles in milliseconds since the last reset. */
  stats(): { frames: number; frameP50: number; frameP99: number; workP50: number; workP99: number } {
    return {
      frames: this.total,
      frameP50: this.percentile(this.frameBins, 0.5),
      frameP99: this.percentile(this.frameBins, 0.99),
      workP50: this.percentile(this.workBins, 0.5),
      workP99: this.percentile(this.workBins, 0.99),
    };
  }

  record(frameMs: number, workMs: number): void {
    this.frame[this.head] = frameMs;
    this.head = (this.head + 1) % SAMPLES;
    this.frameBins[Math.min(BINS - 1, Math.floor(frameMs / BIN_MS))]++;
    this.workBins[Math.min(BINS - 1, Math.floor(workMs / BIN_MS))]++;
    this.total++;
    this.sinceDraw += frameMs;
    if (!this.visible || this.sinceDraw < 250) return;
    this.sinceDraw = 0;
    const g = this.g;
    const { frameP50, frameP99, workP99 } = this.stats();
    g.clearRect(0, 0, 280, 96);
    g.fillStyle = "rgba(7,54,66,0.86)";
    g.fillRect(0, 0, 280, 96);
    g.fillStyle = "#2aa198";
    for (let i = 0; i < 280; i++) {
      const v = this.frame[(this.head - 1 - i + SAMPLES * 2) % SAMPLES];
      const h = Math.min(70, v * 4);
      g.fillRect(279 - i, 96 - h, 1, h);
    }
    g.fillStyle = "#dc322f";
    g.fillRect(0, 96 - 5.5 * 4, 280, 1);
    g.fillStyle = "#eee8d5";
    g.font = "11px ui-monospace, monospace";
    g.fillText(`frame p50 ${frameP50.toFixed(2)} ms  p99 ${frameP99.toFixed(2)} ms`, 6, 13);
    g.fillText(`${(1000 / Math.max(0.01, frameP50)).toFixed(0)} fps  work p99 ${workP99.toFixed(2)} ms`, 6, 26);
  }
}
