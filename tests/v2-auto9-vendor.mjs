import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'

// A line-ending conversion or partial checkout would silently disable the
// model, because the worker falls back to colour segmentation.
const files={
  'ort.wasm.min.mjs':'6ef726f355b791129f7ddf3f62e7877a16b9b777abe87004b8ab306e6b9cf265',
  'ort-wasm-simd-threaded.mjs':'30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8',
  'ort-wasm-simd-threaded.wasm':'71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4',
  'u2netp.onnx':'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
  'ort.webgpu.min.mjs':'e131e81c9324807e1e6f9103e8f8e936112827dcc9993cde9407a333b1f07ae0',
  'ort-wasm-simd-threaded.jsep.mjs':'1cbcba8f2c769c1eecbab66a1b1e55ef11704515bf4306373e3db3c37cf6dcd8',
  'ort-wasm-simd-threaded.jsep.wasm':'b45970d0632383a057c27ca5b660b216f8e00c17cf8db9f6207b5e4abc839368',
  // tools/quantize-isnet.mjs의 출력
  'isnet.onnx':'51821ee871398fe58b3040498da3840a90e27fb0714d3d96dee635c7c509e8e3'
}
test('bundled runtimes and models match the recorded files',()=>{
  for(const [name,expected] of Object.entries(files)){
    const bytes=fs.readFileSync(new URL('../dist/v2/auto9/vendor/'+name,import.meta.url))
    assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,name)
  }
})
