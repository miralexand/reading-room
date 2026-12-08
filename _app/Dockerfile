FROM node:20-alpine

LABEL org.opencontainers.image.title="reading-room" \
      org.opencontainers.image.description="材料阅览室 · 网页演示文稿服务" \
      org.opencontainers.image.licenses="MIT"

WORKDIR /app

# 零第三方依赖，仅拷贝源码即可运行
COPY --chown=node:node server.js ./
COPY --chown=node:node public ./public

ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0

EXPOSE 8080

USER node

HEALTHCHECK --interval=30s --timeout=4s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
