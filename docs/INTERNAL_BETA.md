# Internal beta decision • 13 December 2026

Keep the current local build available. Hold promotion of this candidate. Branch feat/web-mvp-live-recording, base 1166aa399f2fc1ee50b86a3a8c4fa539337b2603. No hosted work performed. No migrations applied to the running installation. The service at localhost:3000 still runs the earlier build. Restrict it to one worker per queue until 016 is validated there.

## Paired experiment

Six new synthetic script/audio pairs were frozen before inference. Two en-US voices and two en-IN voices read six short meetings. The mixed scripts were read by English voices, with no real human or noisy multi-speaker recordings. The original three clips were excluded. Same MP3 hash per clip across variants, one pass per configuration. Small samples and model randomness preclude generalization. The follow-up owner guard was informed by an error on this set. Treat the set as development data from now on.

|Groq configuration|English WER (43 words)|Indian English WER (48)|Hinglish Roman reference WER (48)|Exact owner tokens|Exact terms|Median ASR seconds|
|---|---:|---:|---:|---:|---:|---:|
|Large v3 auto|2.33%|0%|97.92%|4/6|5/6|0.393|
|Large v3 Turbo auto|2.33%|0%|95.83%|4/6|5/6|0.250|
|Large v3 English forced|2.33%|0%|22.92%|6/6|5/6|0.303|
|Large v3 auto with context|2.33%|0%|35.42%|6/6|6/6|0.314|
|Large v3 Hindi forced|–|–|97.92%|0/2|1/2|0.472|

Raw WER counts Unicode word edits after case folding and punctuation removal. Automatic Hindi returned Devanagari for much of the mixed speech. A correct word in another script counts as an error. These numbers measure Roman text agreement, not semantic accuracy. A name token match can still be part of the wrong full name. English forcing produced KVIC for KYC. Context helped KYC but caused other errors. The glossary includes relevant terms and distractors, no people. No blind vocabulary benchmark was conducted. Keep v3 auto unchanged. ASR_VOCABULARY is an optional server setting for a static glossary, capped at 600 characters. Never feed private attendee lists or untrusted meeting content into it.

The old 46.8% was 37 edits in 79 words. The US voice read Roman Hindi, dates moved from day-first to month-first, karegi became CARGA, Bengaluru became VANGULARU, and phonetic variants, substitutions and split words accumulated. That clip and the new mixed pair cannot be compared as a before/after. Cross-script accuracy needs bilingual scoring.

## Extraction and grounding

Compared baseline v3 auto and original prompts with v3 context and revised prompts on the same six recordings. Both use Gemini 3.1 Flash-Lite, one untimed transcript block per clip, one question each, no retrieval or queue delay. This is an end-to-end variant comparison, not attribution to any single change. The old 2.5 Flash endpoint returned 404. The running app has a configured fallback. For the next isolated build, configure the working primary explicitly and verify other models independently. A 15 requests/minute free-tier limit interrupted exploratory runs. Failed calls are excluded from paired medians. The runner now spaces Gemini calls seven seconds apart, aborts on failures and subtracts pacing from latency.

|Metric|Baseline|Candidate|
|---|---:|---:|
|Main commitment found|6/6|6/6|
|Correct principal owner vs script|6/6|5/6|
|Median extraction seconds|2.258|2.071|
|Median Q&A seconds incl verifier|3.413|3.768|
|Average modeled USD per short clip incl one Q&A|0.001565|0.001476|

The candidate combined copying a recipient with a primary task and omitted some secondary items. The table covers only the six labeled principal commitments. Baseline correctly guessed Rohan despite a corrupted ASR name. Context produced Rohan Kaltaq. The unguarded candidate assigned that full string. A later targeted rerun with a conservative mixed-script check left it null, retaining the task. The paired table uses the original six runs, not a substitution of the favorable rerun. No demonstrated owner accuracy gain. No name correction by fuzzy matching. Uncertain owners remain null and every task requires review. Exact quotes and speaker matching reduce unsupported assignments but cannot prove semantic responsibility. Mixed-script multiword names may be suppressed even when real.

Manual review against the scripts found all six primary decision answers correct in each run. The baseline added five other claims, including an unsupported transfer of invoice ownership uncertainty to renewal. The candidate returned just the six requested decisions. One location was recovered from imperfect speech, so script correctness alone does not establish strict entailment. Do not infer timestamp correctness, adversarial robustness or general Q&A accuracy from single-block evidence.

## Cost and limits

[Groq rates](https://console.groq.com/docs/speech-to-text) used USD 0.111/hour for v3 and 0.04/hour for Turbo, ten-second minimum. [Gemini standard rates](https://ai.google.dev/gemini-api/docs/pricing) used USD 0.25/M input and 1.50/M non-input tokens including thinking. The recorded 26 ASR requests and successful measured Gemini calls across comparisons, partial experiments and follow-up amount to about USD 0.031 at list rates. Model probes, failures, free allowances, retries, storage, hosting and live previews are excluded. No invoice or payment verified. Rates are estimates. A 30-minute file alone is about USD 0.0555 for v3 or 0.0200 Turbo. Add actual token usage, preview audio seconds and retries. The context prompt adds no second ASR pass. Owner evidence adds prompt/output tokens and no extra Gemini call.

## Concurrency and readiness

101 Python tests passed. The new database stress test first failed on a duplicate job claim. Migration 016 replaces only claim_job and claim_intelligence, locking queue rows alongside meeting rows so eligibility is rechecked under contention. Existing SQL remains untouched. Native disposable PostgreSQL fresh and 012 upgrade each passed 78 database checks and six concurrency checks. Both dual-stage runs completed 96 transcription and 96 intelligence jobs with four consumers per stage, eight simulated users and 160 RLS reads. Fresh 283 ms, read p95 5.24 ms. Upgrade 298 ms, p95 3.28 ms. PGlite fresh also passed 78 checks. This measures local SQL with synthetic results, not provider throughput or HTTP capacity. UI and API response shapes remain unchanged. No candidate deployment, real human run, full new container lifecycle or hosted rehearsal was performed.

Next steps and exact commands are in BETA_RUNBOOK.md. The existing validation report describes the pre-candidate app.
