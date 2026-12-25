# Synthetic staging meetings

All names, organizations and commitments are fictional test content. No real meeting audio is included. Read each script naturally with consent to create recordings for real ASR validation; do not read speaker labels aloud unless testing attribution. Text alone does not establish an Indian accent benchmark. Preserve actual spoken reference text, including departures from the script.

Each JSON contains an API `/transcripts` request body. To use the frontend JSON file uploader, extract the `segments` array (the UI expects an array, not the full request body). The text files can be pasted into transcript import. Times are explicitly unverified zero placeholders: never treat these as alignment timestamps.

Each expected file identifies two distinct tasks in segment zero, date-only deadlines, a rejected proposal, a missing owner/deadline question, an unresolved date conflict, four grounded-Q&A checks, and a correction regression. Keep the meeting timestamp at the supplied fixed value for reproducibility. ASR may split sentences into separate segments; the imported fixture deliberately tests shared-segment reconciliation.

Record a clean single-speaker pass, a consented multi-speaker pass and a controlled background-noise pass. Note device, speakers, accent descriptions supplied by volunteers, noise conditions and actual recording duration. Include no personal or company data. A synthesized TTS voice, if used separately, must be labeled synthetic and does not validate human accent coverage.

Do not interpret a key working or a 200 response as accuracy. Score task meanings/owners/deadlines, inspect evidence, record latency/usage, and separately assess WER against the actual spoken reference. Preserve failed outputs with redacted diagnostics; never include tokens or keys.
