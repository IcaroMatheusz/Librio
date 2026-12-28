/** Só o que o Librio usa do onnxruntime-web 1.31.1. */
export class Tensor {
  constructor(type: "float32", data: Float32Array, dims: readonly number[]);
  constructor(type: "int64", data: BigInt64Array, dims: readonly number[]);
  readonly data: ArrayLike<number | bigint>;
}
export interface InferenceSession {
  readonly outputNames: readonly string[];
  run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>>;
}
export const InferenceSession: {
  create(model: Uint8Array, options: { executionProviders: string[] }): Promise<InferenceSession>;
};
export const env: { wasm: { wasmPaths?: { wasm: string }; wasmBinary?: ArrayBuffer; numThreads?: number } };
