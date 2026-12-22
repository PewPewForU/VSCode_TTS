# Prototype measurements

Synthetic results from a Windows x64 test system using CPU inference with four threads and an NVIDIA T600 Laptop GPU. Use these as a reference. Results depend on your hardware and active workloads.

## Synthesis

| Heart, normal speed | CPU, four threads | T600 CUDA |
| --- | ---: | ---: |
| First measured run to generated PCM | 11.88 s | 22.46 s |
| Repeat synthesis of 7.75 seconds of audio | 2.00 s | 0.38 s |
| Warm real-time factor | 0.258 | 0.049 |
| Warm real-time factor at 1.5× | 0.300 | 0.070 |

The two initial measurements occurred with different OS cache states. First native library imports after installation took considerably longer. The later worker integration test reached ready in 10.31 s and the initial playback boundary in 11.72 s. A warmed replacement session took about 0.28 s from ready to the first playback boundary. No startup guarantee is implied.

PyTorch 2.14.1+cu130 reported CUDA available, the T600 Laptop GPU at capability 7.5 and sm_75 in the compiled architecture list. Heart, Michael, Emma and George each produced finite, non-silent samples on CUDA at 1.0× and 1.5×. Heart also passed on CPU. Voice preference and pronunciation are subjective.

| Accelerated Heart test on CUDA | 1.0× | 1.5× |
| --- | ---: | ---: |
| Segments | 272 | 418 |
| Generated duration | 1,803.85 s | 1,800.30 s |
| Wall time | 93.45 s | 111.33 s |
| CPU process time | 92.2 s | 106.59 s |
| Real-time factor | 0.052 | 0.062 |
| Last sampled process working set | 1,704 MiB | 1,708 MiB |
| Peak process working set, cumulative | 1,965 MiB | 1,965 MiB |
| Peak PyTorch GPU memory reservation, cumulative | 828 MiB | 830 MiB |

These runs generated and discarded PCM in memory. They do not establish gap-free real-time playback over 30 minutes. The allocator metric excludes driver and graphics overhead.

## Playback and controls

The output stream accepted 24 kHz mono float32 audio. An audible Heart test generated 5.75 s of PCM, paused for 0.6 s and stopped early by design. Position stayed fixed while paused. The stream reported 100 ms latency, zero underflows and a 15 ms abort/close time. This is software timing. No microphone or loopback recording measured acoustic delay.

The muted integration harness exercised the real engine, cancellation, stale requests, pause, replacement, ordered playback and expiry. A one-second idle timeout exited about 1.33 seconds after completion. The independent Python tests passed malformed input, invalid IDs and settings, missing and corrupt assets, exact pause position, backpressure and a blocked writer on cancellation.

The packaged parser passed four test groups including a 900-paragraph synthetic document. The VS Code 1.151.1 isolated development host passed activation, engine check, selection, cursor, navigation, pause, resume and edit cancellation. A second pass used real inference and zeroed only the output samples in the test callback. Four ordered segment starts and finishes reached completion without moving the cursor.

## Limitations and failures

Initial native imports stalled in one threaded test. The worker now imports the numerical stack before processing the command pipe. Initial development host checks timed out because test instrumentation missed the active bridge. The corrected harness observes the actual worker connection. The final tests passed. Upstream PyTorch warnings about deprecated APIs and LSTM dropout were observed during development.

Release checks still outstanding include full-duration audible playback, human highlight and pronunciation assessment, independent OS-level network isolation and traffic observation, marker persistence review, explicit clipboard interaction, remote and untrusted window tests, invalid hardware and worker crash recovery. See [security review](SECURITY.md).
