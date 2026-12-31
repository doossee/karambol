FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js sounds.js smith.js tunnel.js lan.js ./
COPY desktop/window.js ./desktop/
COPY public ./public
USER node
EXPOSE 7777
CMD ["node", "server.js"]
