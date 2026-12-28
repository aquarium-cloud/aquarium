// Only contract maintenance and end-to-end tests need a checkout of the API.
export const backendDir = Bun.env.BACKEND_DIR || '../backend'
