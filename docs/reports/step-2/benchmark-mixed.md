# Benchmark: 99 mixed boards

- **Machine:** 13th Gen Intel(R) Core(TM) i7-13700H, 20 threads, 13 GB, linux 7.3.9-1-cachyos, Node v24.18.0
- **GPU:** ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics (RPL-P), OpenGL ES 3.2)
- **Simulated in under 4 ms per frame:** met (99% of frames within 0.217 ms)
- **60 fps on screen:** met (60 fps for 19 s, 0.00% late, 1920 × 1080, headless window)
- **Boards still playing at the end:** 98 of 99. Seed 1, 1200 frames.

| Milliseconds | Mean | Median | 99% within | Longest |
| --- | --- | --- | --- | --- |
| Node: simulate | 0.063 | 0.048 | 0.217 | 5.968 |
| Node: build views | 0.461 | 0.356 | 1.791 | 9.329 |
| App's worker: simulate | 0.213 | 0.2 | 0.6 | 0.9 |
| App's worker: build views | 0.815 | 0.8 | 1.3 | 1.7 |
| Between pictures | 16.666 | 16.7 | 16.8 | 16.8 |
| Draw, CPU | 1.125 | 1.1 | 1.9 | 2.7 |
| Draw, CPU and GPU | 3.339 | 3.3 | 5.1 | 8.5 |
