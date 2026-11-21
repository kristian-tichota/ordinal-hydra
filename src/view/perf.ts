const SAMPLES = 512;

export class PerfGraph {
  readonly canvas = document.createElement("canvas");
  private readonly g: CanvasRenderingContext2D;
  private readonly frame = new Float32Array(SAMPLES);
  private readonly work = new Float32Array(SAMPLES);
  private readonly scratch = new Float32Array(SAMPLES);
  private head = 0;
  private filled = 0;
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
  }

  private percentile(data: Float32Array, q: number): number {
    this.scratch.set(data);
    const view = this.scratch.subarray(0, this.filled);
    view.sort();
    return view[Math.min(this.filled - 1, Math.floor(this.filled * q))] ?? 0;
  }

  stats(): { frameP50: number; frameP99: number; workP50: number; workP99: number } {
    return {
      frameP50: this.percentile(this.frame, 0.5),
      frameP99: this.percentile(this.frame, 0.99),
      workP50: this.percentile(this.work, 0.5),
      workP99: this.percentile(this.work, 0.99),
    };
  }

  record(frameMs: number, workMs: number): void {
    this.frame[this.head] = frameMs;
    this.work[this.head] = workMs;
    this.head = (this.head + 1) % SAMPLES;
    if (this.filled < SAMPLES) this.filled++;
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
