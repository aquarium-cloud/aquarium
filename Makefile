.PHONY: setup dev build run owner check fmt lint test e2e types check-types

setup:
	bun install --frozen-lockfile
	cargo fetch --locked

dev:
	cargo build --locked
	@APP_URL=http://localhost:5173 BIND_ADDR=127.0.0.1:8080 target/debug/aquarium & pid=$$!; \
	trap 'kill $$pid 2>/dev/null || true' EXIT; \
	bun run dev

build:
	bun run build
	cargo build --locked --release

run:
	target/release/aquarium

owner:
	cargo run --locked --quiet -- owner

check: check-types
	cargo check --locked --workspace --all-targets
	bun run check

fmt:
	cargo fmt --all
	bun run fmt

lint:
	cargo fmt --all --check
	cargo clippy --locked --workspace --all-targets -- -D warnings
	bun run lint

test:
	cargo test --locked --workspace
	bun run test

e2e: build
	bun run test:e2e

types:
	@mkdir -p target
	cargo run --locked --quiet -- types > target/api.ts
	mv target/api.ts src/lib/generated/api.ts

check-types:
	cargo run --locked --quiet -- types | diff -u src/lib/generated/api.ts -
