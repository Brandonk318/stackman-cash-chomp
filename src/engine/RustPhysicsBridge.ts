// Zero-allocation TypeScript bridge to our compiled Rust WebAssembly kernel (public/stackman_core.wasm)

interface StackmanWasmExports {
  memory: WebAssembly.Memory;
  get_player_buf_ptr: () => number;
  get_traffic_buf_ptr: () => number;
  get_traffic_hit_out_ptr: () => number;
  get_rival_buf_ptr: () => number;
  get_coin_buf_ptr: () => number;
  get_coin_collected_out_ptr: () => number;
  step_player_physics: (
    dt: number,
    targetX: number,
    snapSpeed: number,
    airborne: number,
    jetMode: number,
    glideMode: number,
    rampY: number,
    worldTime: number,
    wallOrGrind: number
  ) => void;
  step_traffic_and_collide: (
    count: number,
    dt: number,
    px: number,
    py: number,
    pz: number,
    courseLen: number
  ) => void;
  step_rivals_ai: (
    rivalCount: number,
    trafficCount: number,
    dt: number,
    pz: number,
    playerSpeed: number,
    baseCruise: number,
    difficulty: number,
    worldTime: number
  ) => void;
  step_coins_magnet: (
    count: number,
    dt: number,
    px: number,
    py: number,
    pz: number,
    prevPz: number,
    magnetRSq: number
  ) => number;
}

class RustPhysicsBridge {
  private exports: StackmanWasmExports | null = null;
  private loadingPromise: Promise<boolean> | null = null;
  private ready = false;

  // Reusable zero-GC typed array views over WASM linear memory
  public playerBuf: Float32Array | null = null;
  public trafficBuf: Float32Array | null = null;
  public trafficHitOut: Int32Array | null = null;
  public rivalBuf: Float32Array | null = null;
  public coinBuf: Float32Array | null = null;
  public coinCollectedOut: Int32Array | null = null;

  public isReady(): boolean {
    return this.ready && this.exports !== null;
  }

  public init(): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      try {
        const wasmUrl = './stackman_core.wasm';
        let instance: WebAssembly.Instance;

        if (typeof WebAssembly.instantiateStreaming === 'function') {
          try {
            const res = await fetch(wasmUrl);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const streamed = await WebAssembly.instantiateStreaming(res, {});
            instance = streamed.instance;
          } catch {
            // Fallback for servers without application/wasm MIME header
            const res = await fetch(wasmUrl);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = await res.arrayBuffer();
            const resObj = await WebAssembly.instantiate(buf, {});
            instance = resObj.instance;
          }
        } else {
          const res = await fetch(wasmUrl);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = await res.arrayBuffer();
          const resObj = await WebAssembly.instantiate(buf, {});
          instance = resObj.instance;
        }

        const exp = instance.exports as unknown as StackmanWasmExports;
        this.exports = exp;
        const memBuf = exp.memory.buffer;

        this.playerBuf = new Float32Array(memBuf, exp.get_player_buf_ptr(), 8);
        this.trafficBuf = new Float32Array(memBuf, exp.get_traffic_buf_ptr(), 32 * 8);
        this.trafficHitOut = new Int32Array(memBuf, exp.get_traffic_hit_out_ptr(), 4);
        this.rivalBuf = new Float32Array(memBuf, exp.get_rival_buf_ptr(), 8 * 10);
        this.coinBuf = new Float32Array(memBuf, exp.get_coin_buf_ptr(), 1024 * 4);
        this.coinCollectedOut = new Int32Array(memBuf, exp.get_coin_collected_out_ptr(), 64);

        this.ready = true;
        return true;
      } catch (err) {
        console.warn('[RustPhysicsBridge] WASM load skipped, using JS fallback:', err);
        this.ready = false;
        return false;
      }
    })();

    return this.loadingPromise;
  }

  public stepPlayer(
    px: number,
    vx: number,
    py: number,
    vy: number,
    dt: number,
    targetX: number,
    snapSpeed: number,
    airborne: boolean,
    jetMode: boolean,
    glideMode: boolean,
    rampY: number,
    worldTime: number,
    wallOrGrind: boolean
  ): boolean {
    if (!this.exports || !this.playerBuf) return false;
    this.playerBuf[0] = px;
    this.playerBuf[1] = vx;
    this.playerBuf[2] = py;
    this.playerBuf[3] = vy;
    this.playerBuf[4] = 0;
    this.exports.step_player_physics(
      dt,
      targetX,
      snapSpeed,
      airborne ? 1 : 0,
      jetMode ? 1 : 0,
      glideMode ? 1 : 0,
      rampY,
      worldTime,
      wallOrGrind ? 1 : 0
    );
    return true;
  }

  public stepTraffic(
    count: number,
    dt: number,
    px: number,
    py: number,
    pz: number,
    courseLen: number
  ): boolean {
    if (!this.exports || !this.trafficBuf || !this.trafficHitOut) return false;
    this.exports.step_traffic_and_collide(count, dt, px, py, pz, courseLen);
    return true;
  }

  public stepRivals(
    rivalCount: number,
    trafficCount: number,
    dt: number,
    pz: number,
    playerSpeed: number,
    baseCruise: number,
    difficulty: number,
    worldTime: number
  ): boolean {
    if (!this.exports || !this.rivalBuf) return false;
    this.exports.step_rivals_ai(
      rivalCount,
      trafficCount,
      dt,
      pz,
      playerSpeed,
      baseCruise,
      difficulty,
      worldTime
    );
    return true;
  }

  public stepCoins(
    count: number,
    dt: number,
    px: number,
    py: number,
    pz: number,
    prevPz: number,
    magnetRSq: number
  ): number {
    if (!this.exports || !this.coinBuf || !this.coinCollectedOut) return -1;
    return this.exports.step_coins_magnet(count, dt, px, py, pz, prevPz, magnetRSq);
  }
}

export const rustPhysics = new RustPhysicsBridge();
