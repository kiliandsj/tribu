FROM node:24-alpine
WORKDIR /app
COPY app /app
ENV NODE_ENV=production PORT=8080 GUEST_PORT=8081 DATA_DIR=/data BACKUP_DIR=/backups
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s CMD ["wget", "-qO-", "http://127.0.0.1:8080/api/state"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
