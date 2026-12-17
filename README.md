# OYA Guitar Studio

[เปิดเว็บ](https://witsaoo-jpg.github.io/ocr/)

- **AI แกะเพลง** เลือก “ลองแกะด้วย AI” เพื่อสร้างและวิเคราะห์เสียงตัวอย่าง 12 วินาที หรือเลือก “เพิ่มเพลง” แล้วเปิด MP3, M4A หรือ WAV สูงสุด 90 MB และ 15 นาที ขึ้นกับเบราว์เซอร์ ใช้ตารางเวลาเพื่อเล่นตาม วน A–B แก้คอร์ด และส่งออก CSV
- **AI สอนกีตาร์** เลือกบทเรียนตามพื้นฐานหรือคอร์ดจากเพลง ฟังทีละสาย ดูการดีด และประเมินเองหรือกดเปิดไมค์ 3 วินาทีเพื่อเช็กคอร์ดที่ดีดค้าง ครูปรับจังหวะและแนะนำคอร์ดจากประวัติในเครื่อง
- YouTube ใช้เปิดวิดีโอและซิงก์กับจุดคอร์ด เมื่อต้องการวิเคราะห์ ให้เลือกไฟล์เสียงเวอร์ชันเดียวกับคลิปที่มีสิทธิ์ใช้งาน ลิงก์อย่างเดียวไม่เปิดให้ตัววิเคราะห์อ่านเสียง คอร์ดฝึกเพลงช้าง, 5 นาที และ [อยากลืมให้หมดใจ](https://witsaoo-jpg.github.io/ocr/?song=b_z9AaeSKGw) เป็นข้อมูลที่เตรียมไว้ เวลาของคอร์ดเป็นค่าประมาณ ปรับจุดเริ่มและ BPM ได้
- คลิปอื่นให้กดฟังเสียงแท็บ เลือกแท็บ OYA และแชร์เสียง หรือกดฟังผ่านไมค์ขณะเปิดลำโพง การฟังสดใช้ตัวประมาณคอร์ดเมเจอร์และไมเนอร์ในเครื่อง จึงตามหลังเสียงเล็กน้อย บันทึกเฉพาะเวลาและคอร์ดในเบราว์เซอร์ กดหยุดฟังหรือพักคลิปเพื่อสิ้นสุดการฟัง

อ้างอิงเวอร์ชันฝึกส้มโอ [MV](https://www.youtube.com/watch?v=b_z9AaeSKGw), [Chordzaa](https://www.chordzaa.com/3889/), [DoChord](https://www.dochord.com/378779/), [ตัวอย่างเสียง](https://music.apple.com/th/song/1871079935)
- โมเดลอาจอ่านผิดเมื่อเพลงซับซ้อน คอร์ดบางชนิดแสดงรูปจับง่ายแทน ดูผลเดิมในช่อง “โมเดลได้” จังหวะดีดเป็นตัวอย่างฝึกแบบ 4/4 การฟังไมค์ประเมินเสียงคอร์ดรวม ไม่ตรวจทุกนิ้วหรือความตรงจังหวะ

## Implementation

GitHub Pages serves a standalone static app. There are no API keys. Audio decoding, beat estimation, the ChordMini ChordNet 2E1D model and practice feedback run on-device. ChordMiniApp's simplification utility is adapted for practice shapes. The frontend uses a custom multirate constant-Q approximation and overlapping windows, so outputs can differ from upstream. A spectral baseline is labeled separately when selected or when the model is unavailable. Practice uses Bayesian knowledge tracing with heuristic priors. No chatbot service is connected.

On first use the browser requests around 39 MB from GitHub and the ONNX Runtime CDNs. The app does not send recordings or selected audio files to these services. YouTube embeds are separate. The original checkpoint stays upstream. The worker verifies its SHA-256 digest, copies tensor bytes into the ONNX structure in chordnet.json, verifies the graph and runs it with WebAssembly. It never executes Python or unpickles weights. Use HTTPS or localhost.

## Reproduce the smoke test

Run from this directory with Node 24, onnxruntime-web 1.22.0 available locally and a copy of the [pinned checkpoint](https://github.com/ptnghia-j/ChordMini/blob/aa6e3a8d7b017f082fd2aaff9329d5c26af49c03/checkpoints/2e1d_model_best.pth).

```sh
node tools/smoke.cjs /path/to/model.pth
```

An optional second argument is the absolute path to the CommonJS ORT WASM entry. Tests check 24 synthetic chord midpoints across four tempos with generated bass, melody and percussion, isolated chords, silence and digest rejection. These checks are not an accuracy benchmark on commercial recordings.

To regenerate chordnet.json, run tools/export.py from the trusted upstream ChordMini checkout pinned in [THIRD_PARTY.md](THIRD_PARTY.md), with its dependencies and a copy of the checkpoint named model.pth at the checkout root. The export targets PyTorch 2.8, ONNX 1.18 and ONNX Runtime 1.22.1. Publish only the resulting JSON graph structure. Keep the checkpoint and full ONNX model out of the web repository.

See [third-party acknowledgements and licenses](THIRD_PARTY.md).
