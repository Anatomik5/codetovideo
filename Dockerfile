# Reproducible headless CLI image for running CTV against an already running web app
# and a separately running OpenAI-compatible model endpoint.
# Desktop packaging and voice installation are intentionally excluded.
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    CTV_DATA_DIR=/data \
    CTV_CHROME=/usr/local/bin/chrome-headless-shell \
    HOME=/home/node

WORKDIR /app

COPY package.json package-lock.json tsconfig.json remotion.config.ts LICENSE THIRD_PARTY.md ./

# Install production runtime deps (skips Electron/electron-builder), Chromium headless shell
# and system rendering libraries, then expose a stable browser path for Remotion.
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends ca-certificates; \
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund; \
    node node_modules/playwright/cli.js install-deps chromium; \
    node node_modules/playwright/cli.js install chromium --only-shell; \
    chrome="$(find "$PLAYWRIGHT_BROWSERS_PATH" -type f \( -name 'chrome-headless-shell' -o -name 'headless_shell' \) | head -n 1)"; \
    test -n "$chrome"; \
    ln -s "$chrome" /usr/local/bin/chrome-headless-shell; \
    chmod -R a+rX "$PLAYWRIGHT_BROWSERS_PATH"; \
    mkdir -p /data/out /data/public; \
    chown -R node:node /data; \
    rm -rf /var/lib/apt/lists/*

COPY src ./src
COPY scripts/demo-pipeline.ts scripts/exec-silent.ts scripts/export-srt.ts scripts/media-tools.ts ./scripts/
COPY examples ./examples
COPY app/session-store.cjs ./app/

VOLUME ["/data"]

USER node

ENTRYPOINT ["node", "node_modules/ts-node/dist/bin.js", "scripts/demo-pipeline.ts"]
