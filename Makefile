.PHONY: setup dev build run owner check fmt lint test e2e types check-types

setup:
	bun install --cwd frontend --frozen-lockfile
	cargo fetch --locked

dev:
	cargo build --locked
	@APP_URL=http://localhost:5173 BIND_ADDR=127.0.0.1:8080 target/debug/aquasphere & pid=$$!; \
	trap 'kill $$pid 2>/dev/null || true' EXIT; \
	bun run --cwd frontend dev

build:
	bun run --cwd frontend build
	cargo build --locked --release

run:
	target/release/aquasphere

owner:
	cargo run --locked --quiet -- owner

check: check-types
	cargo check --locked --all-targets
	bun run --cwd frontend check

fmt:
	cargo fmt --all
	bun run --cwd frontend fmt

lint:
	cargo fmt --all --check
	cargo clippy --locked --all-targets -- -D warnings
	bun run --cwd frontend lint

test:
	cargo test --locked
	bun run --cwd frontend test

e2e: build
	bun run --cwd frontend test:e2e

types:
	@mkdir -p target
	cargo run --locked --quiet -- types > target/api.ts
	mv target/api.ts frontend/src/lib/generated/api.ts

check-types:
	cargo run --locked --quiet -- types | diff -u frontend/src/lib/generated/api.ts -
