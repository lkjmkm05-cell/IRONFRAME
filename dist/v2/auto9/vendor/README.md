# 배경 분리 실행 파일과 모델

`isnet.onnx`만 변환했고 나머지는 원본 그대로다. `tests/v2-auto9-vendor.mjs`가 해시를 검사한다.

- `ort.wasm.min.mjs`, `ort.webgpu.min.mjs`, `ort-wasm-simd-threaded.*`: [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0), [MIT](LICENSE-onnxruntime.txt)
- `u2netp.onnx`: [rembg 배포본](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx), 원본은 [U²-Net](https://github.com/xuebinqin/U-2-Net), [Apache-2.0](LICENSE-u2net.txt)
- `isnet.onnx`: [rembg의 isnet-general-use](https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx)(178,648,008바이트, SHA-256 `60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a`), 원본은 [DIS](https://github.com/xuebinqin/DIS), Apache-2.0(전문은 LICENSE-u2net.txt와 같다). `tools/quantize-isnet.mjs`로 가중치를 채널별 int8로 줄이고 첫 번째 출력만 남겼으며, WebGPU가 지원하지 않는 MaxPool의 `ceil_mode`를 뺐다. 실제 사진 9장에서 원본 모델의 윤곽과 IoU 0.997 이상으로 일치했다.
