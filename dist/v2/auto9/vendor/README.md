# 배경 분리 실행 파일과 모델

원본을 수정하지 않고 넣었다. `tests/v2-auto9-vendor.mjs`가 해시를 검사한다.

- `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`: [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0), [MIT](LICENSE-onnxruntime.txt)
- `u2netp.onnx`: [rembg 배포본](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx), 원본은 [U²-Net](https://github.com/xuebinqin/U-2-Net), [Apache-2.0](LICENSE-u2net.txt)
