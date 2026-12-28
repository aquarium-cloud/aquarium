import tailwind from 'bun-plugin-tailwind'

// Keep fonts and theme-specific images independently cacheable instead of embedding them in CSS.
const assets = new Map<string, Uint8Array>()
const cssAssets: Bun.BunPlugin = {
  name: 'css-assets',
  setup(builder) {
    builder.onResolve({ filter: /\.(woff2|webp|png)$/ }, async ({ importer, resolveDir, path }) => {
      if (!importer.endsWith('.css')) return
      const bytes = await Bun.file(Bun.resolveSync(path, resolveDir)).bytes()
      const hash = Bun.hash(bytes).toString(16)
      const filename = path
        .split('/')
        .pop()!
        .replace(/\.(\w+)$/, `-${hash}.$1`)
      const url = `/assets/${filename}`
      assets.set(url, bytes)
      return { path: url, external: true }
    })
  },
}

await Bun.$`rm -rf ./dist`
const build = await Bun.build({
  entrypoints: ['./index.html'],
  outdir: './dist',
  target: 'browser',
  publicPath: '/',
  naming: { chunk: 'assets/[name]-[hash].[ext]', asset: 'assets/[name]-[hash].[ext]' },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  splitting: true,
  minify: true,
  plugins: [tailwind, cssAssets],
})
for (const [url, bytes] of assets) await Bun.write(`dist${url}`, bytes)
for (const output of build.outputs) console.log(output.path, `${Math.ceil(output.size / 1024)} KiB`)
