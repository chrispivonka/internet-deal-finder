import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const outputDirectory = process.argv[2] ?? 'dist';
await mkdir(outputDirectory, {recursive: true});
await cp('public', outputDirectory, {recursive: true});
const p=join(outputDirectory,'index.html');let html=await readFile(p,'utf8');
html=html.replace('<html lang="en">','<html lang="en" data-static="true">').replace('Find internet <span','Compare plans <span').replace('Find internet providers near your home. Compare speeds, uncover the real cost, and choose what’s worth paying for.','Preview the comparison experience. Add real quotes to compare costs, or explore fictional examples. Live address lookup requires the backend.').replace('<form id="search">','<form id="search" hidden>').replace('Find internet providers near your home','Find internet providers near your home').replace('<button class="textbutton demo-link"','<p class="small">Static preview — no address lookup. <a href="https://broadbandmap.fcc.gov/">Check providers at the FCC map</a>.</p><button type="button" id="staticQuote" class="secondary">Compare my quotes</button><button class="textbutton demo-link"');
await writeFile(p,html);
await writeFile(join(outputDirectory,'.nojekyll'),'');
