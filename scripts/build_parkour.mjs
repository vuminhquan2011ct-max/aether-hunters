// Double-clickable offline edition, using the same code as the RPG activity.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const {outputFiles}=await build({
  stdin:{resolveDir:root,contents:`
    import {createSkyParkour} from './src/world/sky_parkour_ui.js';
    const dialog=document.querySelector('dialog');
    const game=createSkyParkour({dialog,standalone:true});
    addEventListener('keydown',game.keydown,{capture:true});
    game.open();`},
  alias:{three:path.join(root,'src/vendor/three/build/three.module.min.js')},
  bundle:true, write:false, minify:true, target:'es2022'
});
const css=await readFile(path.join(root,'src/world/sky_parkour.css'),'utf8');
const page=`<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sky Parkour · Thành phố trên mây</title>
<style>${css}</style></head>
<body><dialog id="skyParkour" aria-label="Sky Parkour"></dialog>
<script>${outputFiles[0].text}</script></body></html>`;
await mkdir(path.join(root,'dist'),{recursive:true});
await writeFile(path.join(root,'dist/Sky-Parkour.html'),page);
console.log('dist/Sky-Parkour.html');
