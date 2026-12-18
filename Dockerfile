# =============================================================================
# Stage 1: Build Frontend (React + Vite)
# =============================================================================
FROM node:20-alpine AS frontend-builder

WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY backend/ /app/backend/
COPY frontend/ ./

ARG VITE_SUPABASE_URL=auto
ARG VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6ImhpbWFrYWxhIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjI1MDAwMDAwMDB9.s4Ao1Z9xZddMQ4oY_3bEIdO3jQff3vMFXs5dt8yTrs4

ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY

RUN npm run build

# =============================================================================
# Stage 2: PostgREST binary source
# =============================================================================
FROM postgrest/postgrest:v12.2.3 AS postgrest-bin

# =============================================================================
# Stage 3: Single All-in-One Container (PostgreSQL 16 + PostgREST + Nginx)
# =============================================================================
FROM postgres:16-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Copy PostgREST binary
COPY --from=postgrest-bin /bin/postgrest /usr/local/bin/postgrest

# Copy built frontend static assets
RUN rm -rf /usr/share/nginx/html/*
COPY --from=frontend-builder /app/frontend/dist /usr/share/nginx/html

# Copy Nginx configuration
COPY docker/nginx.conf /etc/nginx/sites-available/default
RUN ln -sf /etc/nginx/sites-available/default /etc/nginx/sites-enabled/default

# Copy database setup & Docker scripts
COPY backend/database/FULL_SETUP_HIMAKALA.sql /opt/himakala/backend/database/FULL_SETUP_HIMAKALA.sql
COPY docker/pre-init.sql /opt/himakala/docker/pre-init.sql
COPY docker/post-init.sql /opt/himakala/docker/post-init.sql
COPY docker/entrypoint.sh /usr/local/bin/himakala-entrypoint.sh

# Normalize line endings in case built from Windows and mark executable
RUN sed -i 's/\r$//' /usr/local/bin/himakala-entrypoint.sh \
    && chmod +x /usr/local/bin/himakala-entrypoint.sh

ENV PGDATA=/var/lib/postgresql/data

VOLUME ["/var/lib/postgresql/data"]
EXPOSE 80

ENTRYPOINT ["/usr/local/bin/himakala-entrypoint.sh"]
