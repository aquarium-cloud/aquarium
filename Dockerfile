FROM oven/bun:1.4.5 AS client
WORKDIR /src
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY svelte.config.js vite.config.ts tsconfig.json ./
COPY src/ src/
COPY static/ static/
RUN bun run build

FROM rust:1.100-slim-bookworm AS server
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY crates/ crates/
RUN cargo build --locked --release

FROM debian:bookworm-slim
WORKDIR /app
RUN install -d -o 10001 -g 10001 -m 700 /app/data
COPY --from=client /src/build build/
COPY --from=server /src/target/release/aquarium /usr/local/bin/aquarium
ENV BIND_ADDR=0.0.0.0:8080
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["aquarium"]
