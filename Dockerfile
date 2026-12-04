FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS build
COPY deployment/debian-security-packages.json /opt/stanza-build/deployment/debian-security-packages.json
COPY scripts/install-debian-security.mjs /opt/stanza-build/scripts/install-debian-security.mjs
RUN node /opt/stanza-build/scripts/install-debian-security.mjs
WORKDIR /app
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
ENV NPM_CONFIG_LOGS_MAX=0
COPY package*.json ./
RUN npm ci && npm cache clean --force
COPY . .
RUN npm run build

# Operator-only, one-shot tooling; never supervise this as the web or worker.
FROM build AS maintenance
RUN node scripts/stage-release-model.mjs --verify /app && chmod -R a-w .cache/stanza-embeddings
RUN mkdir -p /data/profile-images /data/company-feed /data/assets /data/private-grievances /data/demo-recovery && chown -R node:node /data && chmod 700 /data/demo-recovery
ENV NODE_ENV=development DEMO_RECOVERY_DIRECTORY=/data/demo-recovery
USER node
ENTRYPOINT ["node"]
CMD ["--help"]

FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS runtime
ENV NODE_ENV=production PORT=3000
COPY deployment/debian-security-packages.json /opt/stanza-build/deployment/debian-security-packages.json
COPY scripts/install-debian-security.mjs /opt/stanza-build/scripts/install-debian-security.mjs
RUN node /opt/stanza-build/scripts/install-debian-security.mjs
WORKDIR /app
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
ENV NPM_CONFIG_LOGS_MAX=0
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/db ./src/db
# Production inference is local-only. Reuse the pinned, preverified model.
COPY .cache/stanza-embeddings/Xenova/paraphrase-multilingual-MiniLM-L12-v2/2c4055b12046f11709e9df2c122e59ffbdc2f900/ ./.cache/stanza-embeddings/Xenova/paraphrase-multilingual-MiniLM-L12-v2/2c4055b12046f11709e9df2c122e59ffbdc2f900/
RUN printf '%s\n' \
    '05b570bff786faa5c4604152aa16f19f77ed6dfc31e47dd0f3dd987078693ac7  .cache/stanza-embeddings/Xenova/paraphrase-multilingual-MiniLM-L12-v2/2c4055b12046f11709e9df2c122e59ffbdc2f900/config.json' \
    '3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2  .cache/stanza-embeddings/Xenova/paraphrase-multilingual-MiniLM-L12-v2/2c4055b12046f11709e9df2c122e59ffbdc2f900/tokenizer_config.json' \
    'b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441  .cache/stanza-embeddings/Xenova/paraphrase-multilingual-MiniLM-L12-v2/2c4055b12046f11709e9df2c122e59ffbdc2f900/tokenizer.json' \
    '66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc  .cache/stanza-embeddings/Xenova/paraphrase-multilingual-MiniLM-L12-v2/2c4055b12046f11709e9df2c122e59ffbdc2f900/onnx/model_quantized.onnx' \
    | sha256sum -c -
RUN chmod -R a-w .cache/stanza-embeddings
RUN mkdir -p /data/profile-images /data/company-feed /data/assets /data/private-grievances && chown -R node:node /data
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/system/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.cjs"]
