FROM node:20-alpine

WORKDIR /app

# Instala apenas dependencias de producao usando o lockfile quando presente
COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "src/server.js"]
