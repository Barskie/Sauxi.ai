# Deploy Sauxi.ai Studio

This is a single-owner app. The Vercel project serves the installable web client. Your phone sends media directly to one authenticated Node worker over HTTPS. The worker keeps the generation queue, calls the providers, runs FFmpeg and yt-dlp, and saves finished results. This keeps 36 MB uploads and long-running jobs out of [Vercel Functions](https://vercel.com/docs/functions/limitations).

## 1. Choose where the worker runs

- **Always-on host** — Use the included Dockerfile with one running instance and a persistent disk mounted at /data, writable by UID 1000. This works when your PC is off. Use an HTTPS hostname, set an upload limit of at least 64 MiB, allow long media requests and disable idle suspension. Restrict outbound access to private networks and cloud metadata at the host firewall. Rate-limit requests at the edge. Rebuild regularly for media tool updates.
- **Home PC** — Install Node 22.23 or newer, FFmpeg including ffprobe, and yt-dlp. Run `npm ci` and `npm run start:worker` with the settings below. Use a private HTTPS reverse tunnel to 127.0.0.1 port 8080. Keep your PC awake. Never expose the desktop server on port 4318. Use a dedicated library path and back up any existing library before copying files.
- **Cloud-native redesign** — Moving the worker entirely into short-lived functions would require direct object uploads, external database storage, a durable task runner and separate media processing. That deployment is outside this version.

## 2. Configure secrets in the worker host

| Variable | Value |
|---|---|
| SAUXI_WEB_ORIGIN | Exact trusted Vercel production URL including https, without trailing slash |
| SAUXI_ACCESS_TOKEN | Private workspace password generated below |
| SAUXI_DATA_DIR | /data for Docker, or an absolute private writable folder for Node |
| SIRAY_API_KEY | Generation provider key |
| OPENAI_API_KEY | Optional analysis and image key |
| PORT | 8080 by default |

Generate a random access token locally and put it in the worker secret manager and your password manager.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Never share the token. Anyone with it has access to the entire library, deletion and credit spending. Use a dedicated origin and a trusted device. The client keeps the token in memory until you reload or close the page. Rotate it at the worker to revoke access. Keep request bodies and authorization headers out of logs. Replace provider keys previously shared in messages. Environment keys load at startup. Settings can override connections for the running session.

## 3. Connect GitHub to Vercel

1. After review, merge this branch into main. Import Barskie/Sauxi.ai at [Vercel New Project](https://vercel.com/new) with repository root, framework Other, and Node 22.x. The included vercel.json builds with npm run build and publishes only web-dist.
2. Set **SAUXI_API_ORIGIN** in Vercel to your public HTTPS worker origin, for example `https://api.example.org`. Omit paths, credentials and trailing slash. This URL is public. Keep all provider keys and the workspace access token exclusively at the worker.
3. Set the worker's SAUXI_WEB_ORIGIN to the exact assigned frontend origin. Visit /studio and unlock with the workspace token. The classic editors are at /classic and /video.
4. [Vercel Git integration](https://vercel.com/docs/deployments/git/vercel-for-github) deploys pushes automatically after linking. Use main for production. For previews use a separate staging worker with an exact stable preview origin and separate keys. Never enter production secrets in a branch preview. The GitHub workflow independently runs tests, the web build and a container build. Configure the worker host to deploy from main separately, after draining the queue.

## 4. Verify and install

Run `npm ci`, `npm test` and `npm run build` from the repository root. Without a configured API origin a local build targets a reserved invalid domain for inspection. A Vercel build requires the real setting.

Verify that an incorrect token is rejected. On the trusted deployment, save a test avatar and preset, reload and check the library. Upload an MP4 and confirm its preview. Only submit a paid generation when ready. Check the gallery after completion.

Use Safari's Share menu on iPhone or Chrome's install menu on Android to add the app to your home screen. Fullscreen support depends on the device. After one online visit, reopen offline to use the prompt pad. Its draft is kept on that device. Reconnect and unlock to apply the draft to an image or video. Generation and gallery access need a connection.

## Storage and recovery

Back up the private volume and enable disk encryption on the host. Profiles, presets and completed outputs persist across worker restarts. The Railway worker runs one generation at a time across image and video requests. Up to 16 more can wait. Accepted inputs temporarily occupy space under /data/queue. Keep this volume private. After a restart, waiting jobs resume in order and saved Siray task IDs resume polling. Interrupted requests without a task ID are never automatically resubmitted. Check provider history before retrying. Keep provider keys in Railway variables so they survive a restart. Classic projects and rerun references use browser storage, so keep separate backups. Local browser data and desktop files do not transfer automatically to a new domain. Private API responses and media stay out of the service worker cache. Clearing site data removes browser-only drafts and rerun inputs.
