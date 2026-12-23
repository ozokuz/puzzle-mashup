# Benchmark: 99 tetra boards

- **Machine:** 13th Gen Intel(R) Core(TM) i7-13700H, 20 threads, 13 GB, linux 7.3.9-1-cachyos, Node v24.18.0
- **GPU:** ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL ES 3.2)
- **Simulated in under 4 ms per frame:** met (99% of frames within 0.276 ms)
- **60 fps on screen:** met (60 fps for 19 s, 0.00% late, 3072 × 1920, real window)
- **Boards still playing at the end:** 99 of 99. Seed 1, 1200 frames.

| Milliseconds | Mean | Median | 99% within | Longest |
| --- | --- | --- | --- | --- |
| Node: simulate | 0.072 | 0.044 | 0.276 | 6.78 |
| Node: build views | 0.483 | 0.392 | 2.949 | 6.523 |
| App's worker: simulate | 0.25 | 0.2 | 0.8 | 1.2 |
| App's worker: build views | 1.01 | 1 | 1.6 | 2.4 |
| Between pictures | 16.667 | 16.7 | 16.8 | 16.8 |
| Draw, CPU | 1.459 | 1.4 | 2.7 | 3.8 |
| Draw, CPU and GPU | 4.344 | 4.2 | 6.6 | 10.1 |
