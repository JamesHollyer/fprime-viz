FROM node:26-trixie-slim AS build
WORKDIR /src/viewer
COPY viewer/package.json viewer/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY viewer ./
RUN npm run build \
 && mkdir -p /opt/fprime-viz/lib \
 && cp -R dist /opt/fprime-viz/lib/viewer \
 && npx --no-install esbuild bin/fprime-viz.ts --bundle --platform=node --format=esm --target=node22 --log-level=warning \
    --outfile=/opt/fprime-viz/lib/cli.mjs \
    --banner:js="import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" \
 && sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1 > /opt/fprime-viz/VERSION

FROM node:26-trixie-slim
COPY --from=build /opt/fprime-viz /opt/fprime-viz
COPY LICENSE NOTICE /opt/fprime-viz/
ENV FPVIZ_DATA=/data \
    FPVIZ_LISTEN=0.0.0.0 \
    PORT=8080
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "/opt/fprime-viz/lib/cli.mjs", "host"]
