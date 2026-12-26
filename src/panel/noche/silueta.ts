/** Encuentra el carro en una foto con U²-Net (versión chica, 4.6 MB). Corre en este navegador: la foto no sale de aquí ni cuesta nada. */
import * as ort from 'onnxruntime-web/wasm'
import motor from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { LADO, soloElMayor } from './carro.ts'

const MEDIA = [0.485, 0.456, 0.406]
const DESVIO = [0.229, 0.224, 0.225]

let modelo: Promise<ort.InferenceSession> | undefined
function abrir() {
  ort.env.wasm.wasmPaths = { wasm: motor }
  ort.env.wasm.numThreads = 1
  modelo ??= ort.InferenceSession.create('/modelo/u2netp.onnx', { executionProviders: ['wasm'] }).catch((e: unknown) => {
    modelo = undefined // Si se cortó el internet, la próxima foto lo vuelve a intentar.
    throw e
  })
  return modelo
}

/** `pixeles`: la foto completa reducida a LADO × LADO, en RGBA. */
export async function buscarCarro(pixeles: Uint8ClampedArray): Promise<Float32Array> {
  const sesion = await abrir()
  const n = LADO * LADO
  let maximo = 1
  for (let i = 0; i < n * 4; i++) if (i % 4 !== 3 && pixeles[i] > maximo) maximo = pixeles[i]
  const entrada = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) entrada[c * n + i] = (pixeles[i * 4 + c] / maximo - MEDIA[c]) / DESVIO[c]
  const r = await sesion.run({ [sesion.inputNames[0]]: new ort.Tensor('float32', entrada, [1, 3, LADO, LADO]) }, [sesion.outputNames[0]])
  const salida = r[sesion.outputNames[0]].data as Float32Array
  let [min, max] = [Infinity, -Infinity]
  for (let i = 0; i < n; i++) {
    min = Math.min(min, salida[i])
    max = Math.max(max, salida[i])
  }
  return soloElMayor(Float32Array.from({ length: n }, (_, i) => (salida[i] - min) / (max - min + 1e-6)))
}
