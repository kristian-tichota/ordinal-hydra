declare module "omega_num.js" {
  type Input = OmegaNum | number | string;

  export default class OmegaNum {
    constructor(x: Input | { array: number[]; sign: number });
    array: number[];
    sign: number;
    static readonly ZERO: OmegaNum;
    static readonly ONE: OmegaNum;
    static readonly MAX_SAFE_INTEGER: OmegaNum;
    static fromArray(array: number[], sign?: number): OmegaNum;
    static pow(x: Input, y: Input): OmegaNum;
    static tetr(x: Input, y: Input): OmegaNum;
    static arrow(x: Input, arrows: Input, y: Input): OmegaNum;
    static affordGeometricSeries(resources: Input, start: Input, ratio: Input, owned: Input): OmegaNum;
    static sumGeometricSeries(count: Input, start: Input, ratio: Input, owned: Input): OmegaNum;
    add(x: Input): OmegaNum;
    sub(x: Input): OmegaNum;
    mul(x: Input): OmegaNum;
    div(x: Input): OmegaNum;
    mod(x: Input): OmegaNum;
    pow(x: Input): OmegaNum;
    sqrt(): OmegaNum;
    log10(): OmegaNum;
    logBase(base: Input): OmegaNum;
    floor(): OmegaNum;
    max(x: Input): OmegaNum;
    min(x: Input): OmegaNum;
    cmp(x: Input): number;
    eq(x: Input): boolean;
    gt(x: Input): boolean;
    gte(x: Input): boolean;
    lt(x: Input): boolean;
    lte(x: Input): boolean;
    isFinite(): boolean;
    isNaN(): boolean;
    toNumber(): number;
    toString(): string;
    clone(): OmegaNum;
  }
}
