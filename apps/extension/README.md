# AI Meeting Copilot • Chrome beta 0.3.3

## Update without losing recordings

Stop active capture and download any existing recording first. Keep your existing extension installed. If you loaded the workspace dist directory, open chrome://extensions and click the reload icon on AI Meeting Copilot. Verify 0.3.3 and accept the new site access for the exact beta preview if prompted. If installed from a ZIP, extract the update into the same folder that contained manifest.json before reloading. A new installation path can create a separate extension with empty storage.

## Record and sync

1. Sign in to the protected beta dashboard on the same Chrome profile. Leave the dashboard open. The popup prechecks the open dashboard account for up to 15 seconds before Start. Capture still requires consent and upload verifies the account again. Use the latest protected preview link for this build. It uses the existing signed-in session inside that dashboard tab. It never copies the password or session token to extension storage.
2. On the meeting tab, open the extension. For a solo test select My microphone and turn off Meeting audio. Grant microphone access through Set up microphone access, then return to Meet. With remote participants select both sources and use headphones. Turn on English or supported Meet captions if you want displayed speaker names. Chat is optional and stays local.
3. Keep Upload to my dashboard on stop checked. Confirm everyone agrees to capture, speaker data, storage and processing, including cloud fallback. Start capture. Wait for the ready-to-speak indicator before speaking. Stop explicitly in the popup or with Alt+Shift+X. Leaving a call can leave a tab running. Tab close, reload or the recording limit can also trigger stop and upload.
4. Look for the OK badge and View meeting link. The dashboard refreshes after queueing. The first transcript can take a while. Confirm a successful upload before deleting your local copy to start the next recording. If an upload fails, sign back into the same account and use Retry upload. A local-only capture or older recording can use Upload to dashboard after confirming consent. Earlier recordings have no speaker activity metadata.
5. Downloads contain audio with source-activity and possible Meet name metadata. Treat them as private. Deleting the local copy does not remove uploaded data or downloads.

## Speaker identification limits

You (microphone) identifies audio from the microphone. It does not identify which person in a shared room is speaking. Meet · Name is a suggested label based on visible Google Meet caption activity during a transcript segment. Meeting audio means the tab was active without a reliable name. Mixed or overlapping speakers can appear as Unknown speaker. Review and edit names in the meeting transcript. Caption delays, layout changes, muted tabs, background throttling and echoes can affect attribution. No voiceprints or biometric matching. No naming from a participant list. No remote names from Zoom or Teams.

## Development

Chrome 116+, Node 22, FFprobe. Run npm ci, npx playwright install chromium and npm test. The smoke test uses an isolated profile with intercepted pages and fake microphone. The extension requests access to the exact preview origin for dashboard synchronization and activeTab for the user's chosen meeting. Vercel deployment changes require updating that origin in manifest.json and shared/messages.ts. The included backend changes are already on the internal Azure beta. No production database changes are needed.
