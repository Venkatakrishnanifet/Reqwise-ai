# ==============================================================================
# ReqWise AI - Production Web Dockerfile (Angular 21 SSR)
# ==============================================================================
# Build command:
#   docker build -t reqwise-web .
#
# Run command:
#   docker run -p 4000:4000 -e NG_ALLOWED_HOSTS="localhost,127.0.0.1" reqwise-web
# ==============================================================================

# Stage 1: Build the Angular SSR application
FROM node:26-bookworm-slim AS build

WORKDIR /app

# Copy package manifests first to leverage Docker layer caching
COPY package.json package-lock.json ./
RUN npm ci

# Copy full application source code
COPY . .

# Build arguments for versioning & metadata (e.g., from Jenkins BUILD_NUMBER)
ARG BUILD_BUILDNUMBER=1.0.0
ARG BUILD_COMMIT_ID=unknown
ARG BUILD_VERSION=unknown

# Compile Angular client assets & SSR server bundle into dist/reqwise-ai
RUN npm run build

# Stage 2: Minimal Production Runtime
FROM node:26-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production \
    PORT=4000 \
    NG_ALLOWED_HOSTS=localhost,127.0.0.1

# Install production dependencies only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy built distribution from build stage
COPY --from=build /app/dist/reqwise-ai ./dist/reqwise-ai

# Metadata labels
ARG BUILD_BUILDNUMBER=1.0.0
ARG BUILD_COMMIT_ID=unknown
ARG BUILD_VERSION=unknown
LABEL BUILD_BUILDNUMBER="$BUILD_BUILDNUMBER" \
      BUILD_COMMIT_ID="$BUILD_COMMIT_ID" \
      BUILD_VERSION="$BUILD_VERSION"

# Run as non-privileged node user for security
USER node

# Expose SSR server port
EXPOSE 4000

# Start Angular SSR Express server
CMD ["node", "dist/reqwise-ai/server/server.mjs"]
