FROM node:20-slim

WORKDIR /app

# Instalar git (npm a veces lo necesita)
RUN apt-get update && apt-get install -y git && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --omit=dev

COPY . .

EXPOSE 10000

CMD ["node", "index.js"]
