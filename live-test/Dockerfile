FROM mcr.microsoft.com/playwright:v1.56.1-noble

WORKDIR /app

COPY live-test/package.json ./package.json
RUN npm install --omit=dev

COPY americanhood.html ./americanhood.html
COPY css ./css
COPY js ./js
COPY live-test/server.js ./server.js
COPY live-test/game-adapter.js ./game-adapter.js
COPY live-test/github-reports.js ./github-reports.js
COPY live-test/viewer.html ./viewer.html

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["npm", "start"]
