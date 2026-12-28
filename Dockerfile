FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates python3-venv tini \
 && python3 -m venv /opt/media && /opt/media/bin/pip install --no-cache-dir yt-dlp \
 && rm -rf /var/lib/apt/lists/*
ENV PATH="/opt/media/bin:${PATH}" NODE_ENV=production SAUXI_BIND=0.0.0.0 SAUXI_DATA_DIR=/data PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir -p /data /app/.runtime && chown node:node /data /app/.runtime
COPY server.mjs worker.mjs video.mjs library.mjs social-video.mjs image-import.mjs job-queue.mjs siray-video.json ./
USER node
VOLUME ["/data"]
EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["node","worker.mjs"]
