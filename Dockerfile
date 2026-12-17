FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Public Supabase values. Next.js inlines NEXT_PUBLIC_* at build time, so they
# must be set before `npm run build`. The anon key is public by design.
ARG NEXT_PUBLIC_SUPABASE_URL=https://zgpyykmgyjkqidjwmiep.supabase.co
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpncHl5a21neWprcWlkandtaWVwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA0NDY0OTcsImV4cCI6MjEwNjAyMjQ5N30.XBVXJJd3fCTE8QRDvbIYucCgXWub-NgED_Ylyz_DPvo
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
