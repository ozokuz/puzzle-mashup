# Fusion tuning (#46)

2026-12-24. **Provisional: it assumes that Fusion's CPUs have personal preferences (#45),** which the owner hasn't confirmed. Without them, every number here is void.

## Recommendation: change nothing

The aim is a median round of 1–5 minutes between equal CPUs, levels 3–5 together, in every combination. **5 of 11 combinations miss it, and they still would:**

| Combination | Median now | |
| --- | --- | --- |
| Tetra + Blob | 6:26 | too long |
| Blob + Capsule | 0:50 | too short |
| Capsule + Panel | 0:44 | too short |
| Blob + Capsule + Panel | 0:43 | too short |
| Blob + Panel | 0:39 | too short |

**Why not lower the chain bonus?** It is the only allowed value found that helps the short ones. But it makes rounds longer everywhere, and Tetra + Panel, which is fine now, becomes far too long: from 4:20 to 6:34 or 8:08. That trades one problem for another.

**What probably decides the length is Tetra.** Its sinking pieces crush most of the garbage. Without Tetra, only a clear beside garbage removes it. What else should remove it is an open question for the owner in GDD 11. Answering that is likely to help the short combinations more than any number here, but nobody has tried it yet.

## The options

The chain bonus is what Tetra, Capsule and Panel clears gain per earlier link of the chain. 120 rounds per combination and value, all on the same fresh seeds. Medians with 95% intervals. **Bold** misses the aim.

| | 6 (now) | 3 | 2 |
| --- | --- | --- | --- |
| Blob + Capsule | **0:50** (0:42–1:01) | **1:00** (0:52–1:11) | 1:01 (0:53–1:10) |
| Blob + Panel | **0:39** (0:36–0:47) | 1:06 (0:53–1:24) | 1:14 (1:04–1:33) |
| Capsule + Panel | **0:44** (0:36–0:50) | 1:08 (0:50–1:17) | 1:37 (1:21–2:19) |
| Blob + Capsule + Panel | **0:43** (0:36–0:52) | **0:55** (0:46–1:08) | 1:14 (1:00–1:37) |
| Tetra + Blob | **6:26** (6:00–6:45) | **6:56** (6:27–7:45) | **7:05** (6:05–7:32) |
| Tetra + Capsule | 1:40 (1:26–1:58) | 2:12 (2:02–2:34) | 2:28 (2:12–2:54) |
| Tetra + Panel | 4:20 (3:33–5:05) | **6:34** (6:02–7:15) | **8:08** (7:45–8:30) |
| Tetra + Blob + Capsule | 2:20 (1:37–3:06) | 3:00 (2:37–3:38) | 3:17 (2:43–3:52) |
| Tetra + Blob + Panel | 2:28 (1:56–3:11) | 4:42 (3:46–5:13) | 4:35 (4:14–5:05) |
| Tetra + Capsule + Panel | 1:44 (1:21–2:13) | 4:34 (4:05–5:08) | **5:23** (5:04–5:51) |
| All four | 1:47 (1:27–2:13) | 3:05 (2:14–3:37) | 3:54 (3:02–4:11) |
| **Misses** | **5** | **4** | **3** |

With 3, Blob + Capsule misses by less than a second, so 3 or 4 misses is luck.

**If fewer misses matter most, take 2.** The price: 95% of Tetra + Panel rounds then last over 5 minutes, instead of 40%, and Tetra + Capsule + Panel becomes too long as well. The short ones only just reach the aim: half of the Blob + Capsule rounds still end within a minute. Before 2 can go in, the CPU levels have to be checked again with it, which hasn't been done.

## What else was tried

Smaller samples of 42 rounds per combination, on the seeds of #45's trial.

| Value | Result |
| --- | --- |
| Chain bonus 5 | The same 5 misses |
| Chain bonus 4 | 5 misses: Blob + Capsule + Panel just reaches 1:01, but Tetra + Panel gets too long (6:21) |
| Chain bonus 1 and 0 (from #45) | 4 and 5 misses |
| Bonus 2 with a swap meter that refills twice as fast, also with twice the size | Exactly the same rounds as with bonus 2: the meter never holds CPUs back |
| Bonus 2 with helpers twice as often | Longer: Tetra + Panel 8:58 → 9:17, Tetra + Capsule + Panel 5:22 → 6:27 |
| Bonus 2 with helpers half as often | Tetra + Panel 8:58 → 7:34, still far too long. Tetra + Capsule + Panel 5:22 → 4:59. Only these two were played |

These could have been changed:

- **[Start]** in GDD 4.3: the chain bonus, the swap meter with its refill, and the shares of fillers and shifters.
- **Provisional in the decision log or the code:** gravity, soft drop, lock delay, sideways repeat, sinking speed and the number of next pieces. They set how the controls feel, and nothing suggested that they would help one group without hurting the other, so they weren't tried.

Not touched, because they are the owner's: the three questions of GDD 11, which include the number of viruses, and the chain's half second.

## Unchanged, so still true

From the [step 9 report](../step-9/README.md), with today's values:

- Every CPU level clearly beats the one below in all 11 combinations. The closest is level 3 against 2 in Tetra + Capsule, 71.8% (67–76).
- Bad CPU play isn't the cause: from level 3 on, better CPUs make rounds shorter.
- Different combinations are far from equal, such as 20 : 0 for Tetra + Blob against Tetra + Capsule. That is reported, not tuned.

## Method

- **Rounds:** both players have the same combination and level, a third of the rounds each at level 3, 4 and 5, on the code of `b8f8c3d`. Only the values named were changed, in memory.
- **Seeds:** 9200001–9200040 for the options, not used before. 9160101–9160114 for the smaller samples.
- **Medians** are taken as the playtest does, and the intervals come from the order of the rounds, without assuming a distribution.
- **Not run:** level steps and rounds between different combinations with any new value, and the playtest's rule checks and replays in these rounds. The step 9 playtest ran those for today's values.
- **CPUs only.** This can't tell how long rounds between people take, or what is fun.
