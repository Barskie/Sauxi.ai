# Sauxi.ai Studio

Run **Start Sauxi.ai.cmd** or **Sauxi.ai Studio** on the desktop. The local server stays running when you close the browser. Open http://127.0.0.1:4318/studio again to resume. Classic editors remain at / and /video.

1. In Settings & Credits connect Siray. OpenAI is optional for frame and motion descriptions. Enter your per-image or per-second rates to see estimates. Adjust them when pricing or resolution changes.
2. In My Avatars choose a Classic profile or add a face and optional angles and body shots. Save to make it available on disk and to the CLI. Classic data stays in the original browser.
3. In Recreate from URL import a public video post, direct HTTPS media link or local file. Private or unsupported posts can fail. Use a direct image address for photos. Clips must be browser-playable MP4 or MOV up to 30 seconds and 36 MB. The entire JSON upload must fit within 58 MB.
4. Choose a frame. The automatic suggestion uses contrast between nearby pixels. Inspect it for pose and outfit visibility. Pick a Seedream image model to match the avatar. Text only ignores photos. Compare submits two jobs per reference. For photo batches select multiple files and keep the tab open until all are submitted.
5. Approve an image for video or use the primary avatar directly. Check the review field before confirming. Wan uses the first 14.8 seconds of motion on clips longer than 15 seconds. Classic video lets you select another start point.
6. Download with source audio uses FFmpeg and the currently loaded original clip from the beginning, padding or truncating to the generated duration. Reload that source if returning from Gallery.

Saved profiles, presets and finished jobs are stored unencrypted in .runtime/library on this computer. Back up that folder privately. Other local processes can access the local studio. Unsaved drafts, original clips and active queues are temporary. Existing outputs from before the update are not backfilled.

## Rerunning a result

Use **Rerun** on a Studio result, in Gallery or in Job queue to submit one fresh generation. Confirm the model and prompt before spending credits. Current form edits do not affect a rerun. Each new version has its own result.

Studio saves the submitted references, original clip, prompt and settings locally in this browser's IndexedDB. These can take significant disk space. Deleting the result in this browser removes its saved inputs here. Clearing site data removes rerun inputs. They are separate from the gallery files on disk. Other browsers, CLI jobs and older results may only have **Reuse prompt** available.

## CLI

From this folder in PowerShell run

```powershell
.\sauxi.cmd start
.\sauxi.cmd avatars
.\sauxi.cmd generate --avatar Harper --model seedream55 --prompt "Outdoor portrait"
.\sauxi.cmd recreate --avatar Harper --url "https://example.org/dance.mp4" --model wan --seconds 5
.\sauxi.cmd jobs
.\sauxi.cmd gallery
.\sauxi.cmd download --id UUID --out result.mp4
```

Generate and recreate preview by default. Add --confirm only to submit a paid job. URL previews fetch the source again on submission. Video CLI recreation uses the saved avatar directly. Use the workspace for the matched still approval step. Run node sauxi.mjs help for options.
