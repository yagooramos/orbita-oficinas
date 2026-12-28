import { build } from 'esbuild'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

// Produce a single offline page. Keep relative URLs in the editable Vite project.
const read = (file) => readFileSync(file, 'utf8')
const result = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  minify: true,
  target: 'es2022',
  outdir: 'dist',
  write: false,
  format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'dataurl' },
  legalComments: 'inline',
})
const output = (extension) => result.outputFiles.find((file) => file.path.endsWith(extension)).text
const assets = new Map()
const script = output('.js').replace(
  /(["'])\.\/art\/([\w./-]+\.(png|svg|webp))\1/g,
  (_, quote, file, ext) => {
    if (!assets.has(file)) {
      assets.set(
        file,
        'data:image/' +
          (ext === 'svg' ? 'svg+xml' : ext) +
          ';base64,' +
          readFileSync('public/art/' + file).toString('base64'),
      )
    }
    return 'ORBITA_ASSETS[' + JSON.stringify(file) + ']'
  },
)
const licenses = [
  ...readdirSync('public/art', { recursive: true })
    .map((s) => 'public/art/' + s)
    .filter((s) => /\b(LICENSE|NOTICE)/i.test(s)),
  ...[
    'react',
    'react-dom',
    'lucide-react',
    '@fontsource-variable/dm-sans',
    '@fontsource-variable/space-grotesk',
  ].map((s) => 'node_modules/' + s + '/LICENSE'),
]
const credits = licenses
  .map((file) => file + '\n' + read(file))
  .join('\n\n')
  .replace(/--/g, '—')
const html = read('index.html')
  .replace('</head>', () => '<style>' + output('.css') + '</style>\n</head>')
  .replace(
    '<script type="module" src="/src/main.tsx"></script>',
    () =>
      '<script>const ORBITA_ASSETS=' +
      JSON.stringify(Object.fromEntries(assets)) +
      ';for(const file in ORBITA_ASSETS){if(!/^(pixel|iso)\\//.test(file))continue;const data=atob(ORBITA_ASSETS[file].split(",")[1]);const view=new Uint8Array(data.length);for(let i=0;i<view.length;i++)view[i]=data.charCodeAt(i);ORBITA_ASSETS[file]=URL.createObjectURL(new Blob([view],{type:"image/"+(file.endsWith("webp")?"webp":"png")}))}\n' +
      script.replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
writeFileSync('Órbita Isométrica.html', html + '\n<!--\n' + credits + '\n-->\n')
console.log('Órbita Isométrica.html listo · ' + assets.size + ' recursos locales')
