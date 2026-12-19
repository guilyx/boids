/**
 * Uniform-grid spatial hash built with a counting sort, so a rebuild is two
 * linear passes and no allocation once the buffers are big enough.
 *
 * Items in cell c are `items[start[c] .. start[c + 1])`.
 */
export class SpatialHash {
  /** requested minimum cell size */
  cellSize = 1;
  /** actual cell width/height: the world divides into whole cells, each >= cellSize */
  cellW = 1;
  cellH = 1;
  cols = 1;
  rows = 1;
  start = new Int32Array(2);
  items = new Int32Array(0);
  private cellOf = new Int32Array(0);

  build(
    xs: Float32Array,
    ys: Float32Array,
    n: number,
    width: number,
    height: number,
    cellSize: number,
  ): void {
    this.cellSize = Math.max(1, cellSize);
    // floor, not ceil: a narrow last column would let a neighbour across the
    // wrap seam sit two cells away and be missed by a 3x3 search.
    this.cols = Math.max(1, Math.floor(width / this.cellSize));
    this.rows = Math.max(1, Math.floor(height / this.cellSize));
    this.cellW = width / this.cols;
    this.cellH = height / this.rows;
    const cells = this.cols * this.rows;
    if (this.start.length < cells + 1) this.start = new Int32Array(cells + 1);
    else this.start.fill(0, 0, cells + 1);
    if (this.items.length < n) {
      this.items = new Int32Array(n);
      this.cellOf = new Int32Array(n);
    }
    const { start, cellOf } = this;
    for (let i = 0; i < n; i++) {
      const c = this.cellIndex(xs[i], ys[i]);
      cellOf[i] = c;
      start[c + 1]++;
    }
    for (let c = 0; c < cells; c++) start[c + 1] += start[c];
    // Fill using a moving cursor per cell (reuses `start` shifted by one).
    const cursor = this.cursorBuf(cells);
    cursor.set(start.subarray(0, cells));
    for (let i = 0; i < n; i++) this.items[cursor[cellOf[i]]++] = i;
  }

  private cursor = new Int32Array(0);
  private cursorBuf(cells: number): Int32Array {
    if (this.cursor.length < cells) this.cursor = new Int32Array(cells);
    return this.cursor;
  }

  cellIndex(x: number, y: number): number {
    let cx = Math.floor(x / this.cellW);
    let cy = Math.floor(y / this.cellH);
    if (cx < 0) cx = 0;
    else if (cx >= this.cols) cx = this.cols - 1;
    if (cy < 0) cy = 0;
    else if (cy >= this.rows) cy = this.rows - 1;
    return cy * this.cols + cx;
  }

  /**
   * Call `visit(i)` for every item in the cells overlapping the circle
   * (x, y, r). With `wrap`, cells wrap around the edges (each cell visited once).
   * Candidates only: callers still check the real distance.
   */
  query(x: number, y: number, r: number, wrap: boolean, visit: (i: number) => void): void {
    const { cols, rows, cellW, cellH, start, items } = this;
    const reachX = Math.ceil(r / cellW);
    const reachY = Math.ceil(r / cellH);
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(x / cellW)));
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(y / cellH)));
    const spanX = Math.min(2 * reachX + 1, cols);
    const spanY = Math.min(2 * reachY + 1, rows);
    let x0 = cx - reachX;
    let y0 = cy - reachY;
    if (!wrap) {
      x0 = Math.max(0, x0);
      y0 = Math.max(0, y0);
    }
    const x1 = wrap ? x0 + spanX - 1 : Math.min(cols - 1, cx + reachX);
    const y1 = wrap ? y0 + spanY - 1 : Math.min(rows - 1, cy + reachY);
    for (let gy = y0; gy <= y1; gy++) {
      const ry = wrap ? ((gy % rows) + rows) % rows : gy;
      for (let gx = x0; gx <= x1; gx++) {
        const rx = wrap ? ((gx % cols) + cols) % cols : gx;
        const c = ry * cols + rx;
        for (let k = start[c], end = start[c + 1]; k < end; k++) visit(items[k]);
      }
    }
  }
}
