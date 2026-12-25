# Local AI results

Six synthetic clips, paired with saved cloud predictions. Two per language group. Lower WER is better.

| Group | Reference words | Cloud raw WER | Local raw WER | Cloud normalized WER | Local normalized WER |
|---|---:|---:|---:|---:|---:|
| English | 43 | 2.33% | 2.33% | 2.33% | 2.33% |
| Indian English | 48 | 0.00% | 0.00% | 0.00% | 0.00% |
| Hinglish | 48 | 97.92% | 56.25% | 43.75% | 41.67% |

Median elapsed seconds. Model startup excluded for Ollama. Some local runs shared compute with other tests. Cloud measurements are historical.

| Operation | Cloud | Local |
|---|---:|---:|
| asr | 0.39 | 7.38 |
| extract | 2.07 | 9.68 |
| qa | 3.77 | 4.21 |

Expected owner found among predicted tasks. This does not measure task correctness or false positives.

- cloud_tasks 5 / 6
- tasks 5 / 6

## Local answers

- beta0  /  We approved the renewal.
- beta1  /  We rejected the migration.
- beta2  /  We approved the Pune pilot.
- beta3  /  We postponed the Chennai launch.
- beta4  /  मुमभाई पालेट अप्रूव हो गया.
- beta5  /  Jelpur rollout hold par hai.

These fixtures were used for prompt tuning. Human speech, longer meetings and genuine multi-speaker accuracy remain untested. Verify all proposed tasks. Synthetic Hinglish produced mistranscriptions and unsupported tasks.

## Safety and validation
The six paired timings above precede a final local-only exact-quote and instruction filter. All six saved quotes occur in their transcripts. The full six-case timing run was not repeated after the filter. The revised desktop smoke test uses one synthetic English clip. The additional real-model probes returned no invented budget, surfaced two conflicting dates and abstained on an explicit instruction to fabricate ownership. The filter is heuristic. Indirect instructions and unsupported summaries may still get through. The two Hinglish answers repeat errors in the source transcript. The four English and Indian English decision questions returned the expected answers.

The isolated repository regression suite passed 112 tests with mocked external services. The quota fallback tests simulate provider failures. No live paid provider traffic was required. Initial Qwen startup took about 76 seconds on this machine.
