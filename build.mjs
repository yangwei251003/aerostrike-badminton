import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
const test=process.argv.includes('--test')
const bundle=await build({
  entryPoints:['src/main.js'],bundle:true,format:'iife',write:false,minify:true,target:'es2021',
  legalComments:'inline',define:{__TEST__:String(test)},
  loader:Object.fromEntries(['png','jpg','webp','wav','ogg','mp3','woff2','ttf','bin','glb'].map(x=>['.'+x,'dataurl']))
})
const css=await readFile('src/ui.css','utf8')
const notices=(await Promise.all(['licenses/Barlow.txt','licenses/three.txt','src/audio/CREDITS.md','src/rival/CREDITS.md'].map(p=>readFile(p,'utf8')))).join('\n')
const html=(await readFile('src/layout.html','utf8'))
  .replace('</head>',()=>'<script type="text/plain" id="notices">'+notices+'</script></head>')
  .replace('/*CSS*/',()=>css).replace('/*JS*/',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
await writeFile(test?'../research/test.html':'index.html',html)
console.log((Buffer.byteLength(html)/1e6).toFixed(2)+' MB, '+(test?'QA':'offline'))
