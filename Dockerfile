FROM mirror.gcr.io/library/node:22-alpine AS builder
# build-time env seeded from .env.example
ENV TANGENT_PIPELINE_V2=true
WORKDIR /app
COPY package*.json ./
RUN export NODE_OPTIONS="--max-old-space-size=4096" && npm ci

FROM mirror.gcr.io/library/node:22-alpine
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
