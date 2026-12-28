import { sveltekit } from '@sveltejs/kit/vite'
import tailwind from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [tailwind(), sveltekit()],
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
})
