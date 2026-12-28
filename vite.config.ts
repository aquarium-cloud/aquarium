import { sveltekit } from '@sveltejs/kit/vite'
import tailwind from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { iconStyles } from './src/lib/glyphs'

const privateFiles = ['**/{crates,data,target}/**', '**/*.sqlite*', '**/*.db*', '**/*.key']

export default defineConfig({
  plugins: [
    {
      name: 'aquarium-icons',
      enforce: 'pre',
      transform(css, id) {
        if (id.endsWith('/src/app.css')) return css + '\n' + iconStyles()
      },
    },
    tailwind(),
    sveltekit(),
  ],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8080' },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', ...privateFiles] },
    watch: { ignored: privateFiles },
  },
})
