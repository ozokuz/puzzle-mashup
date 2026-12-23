# Benchmark: 99 mixed boards

- **Machine:** 13th Gen Intel(R) Core(TM) i7-13700H, 20 threads, 13 GB, linux 7.3.9-1-cachyos, Node v24.18.0
- **GPU:** ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL ES 3.2)
- **Simulated in under 4 ms per frame:** met (99% of frames within 0.296 ms)
- **60 fps on screen:** met (60 fps for 19 s, 0.00% late, 3072 × 1920, real window)
- **Boards still playing at the end:** 98 of 99. Seed 1, 1200 frames.

| Milliseconds | Mean | Median | 99% within | Longest |
| --- | --- | --- | --- | --- |
| Node: simulate | 0.184 | 0.181 | 0.296 | 0.592 |
| Node: build views | 0.413 | 0.409 | 0.809 | 1.18 |
| App's worker: simulate | 0.638 | 0.6 | 1.1 | 1.2 |
| App's worker: build views | 1.125 | 1.1 | 1.9 | 3.3 |
| Between pictures | 16.667 | 16.7 | 16.8 | 16.8 |
| Draw, CPU | 1.315 | 1.3 | 2.1 | 3.5 |
| Draw, CPU and GPU | 3.842 | 3.7 | 8.5 | 9 |
