FROM oven/bun:1.4.5 AS client
WORKDIR /src/frontend
COPY frontend/package.json frontend/bun.lock ./
RUN bun install --frozen-lockfile
COPY frontend/ ./
RUN bun run build

FROM rust:1.100-slim-bookworm AS server
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY backend/ backend/
RUN cargo build --locked --release

FROM debian:bookworm-slim
WORKDIR /app
RUN install -d -o 10001 -g 10001 -m 700 /app/data
COPY --from=client /src/frontend/build frontend/build/
COPY --from=server /src/target/release/aquasphere /usr/local/bin/aquasphere
ENV BIND_ADDR=0.0.0.0:8080
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["aquasphere"]
