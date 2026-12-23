# Benchmark: 99 tetra boards

- **Machine:** 13th Gen Intel(R) Core(TM) i7-13700H, 20 threads, 13 GB, linux 7.3.9-1-cachyos, Node v24.18.0
- **GPU:** ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL ES 3.2)
- **Simulated in under 4 ms per frame:** met (99% of frames within 0.278 ms)
- **60 fps on screen:** met (60 fps for 19 s, 0.00% late, 1920 × 1080, headless window)
- **Boards still playing at the end:** 99 of 99. Seed 1, 1200 frames.

| Milliseconds | Mean | Median | 99% within | Longest |
| --- | --- | --- | --- | --- |
| Node: simulate | 0.066 | 0.051 | 0.278 | 0.386 |
| Node: build views | 0.534 | 0.425 | 4.03 | 8.936 |
| App's worker: simulate | 0.217 | 0.2 | 0.8 | 1 |
| App's worker: build views | 0.917 | 0.9 | 1.4 | 3.1 |
| Between pictures | 16.666 | 16.7 | 16.8 | 16.8 |
| Draw, CPU | 0.96 | 0.9 | 1.7 | 5.9 |
| Draw, CPU and GPU | 3.453 | 3.4 | 7.7 | 9.4 |
