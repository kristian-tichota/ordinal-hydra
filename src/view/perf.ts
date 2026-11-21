const SAMPLES = 512;
const BINS = 1000;
const BIN_MS = 0.05;
const W = 280;
const H = 96;
const BAR_MS = 4;
const BAR_MAX = 70;
const BUDGET_MS = 5.5;
const REDRAW_MS = 250;

/** Frame and script time histograms with an optional on-screen graph. */
export class PerfGraph {
  readonly canvas = document.createElement("canvas");
  visible = false;
  private readonly g: CanvasRenderingContext2D;
  private readonly frame = new Float32Array(SAMPLES);
  private readonly frameBins = new Uint32Array(BINS);
  private readonly workBins = new Uint32Array(BINS);
  private total = 0;
  private head = 0;
  private sinceDraw = 0;

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.canvas.className = "perf";
    this.canvas.hidden = true;
    this.g = this.canvas.getContext("2d")!;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.canvas.hidden = !this.visible;
    this.reset();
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
    if (!this.visible || this.sinceDraw < REDRAW_MS) return;
    this.sinceDraw = 0;
    this.draw();
  }

  private percentile(bins: Uint32Array, q: number): number {
    let need = Math.max(1, Math.ceil(this.total * q));
    for (let i = 0; i < BINS; i++) {
      need -= bins[i];
      if (need <= 0) return (i + 1) * BIN_MS;
    }
    return BINS * BIN_MS;
  }

  private draw(): void {
    const g = this.g;
    const frameP50 = this.percentile(this.frameBins, 0.5);
    const frameP99 = this.percentile(this.frameBins, 0.99);
    const workP99 = this.percentile(this.workBins, 0.99);
    g.clearRect(0, 0, W, H);
    g.fillStyle = "rgba(7,54,66,0.86)";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#2aa198";
    for (let i = 0; i < W; i++) {
      const v = this.frame[(this.head - 1 - i + SAMPLES * 2) % SAMPLES];
      const h = Math.min(BAR_MAX, v * BAR_MS);
      g.fillRect(W - 1 - i, H - h, 1, h);
    }
    g.fillStyle = "#dc322f";
    g.fillRect(0, H - BUDGET_MS * BAR_MS, W, 1);
    g.fillStyle = "#eee8d5";
    g.font = "11px ui-monospace, monospace";
    g.fillText(`frame p50 ${frameP50.toFixed(2)} ms  p99 ${frameP99.toFixed(2)} ms`, 6, 13);
    g.fillText(`${(1000 / Math.max(0.01, frameP50)).toFixed(0)} fps  work p99 ${workP99.toFixed(2)} ms`, 6, 26);
  }
}
