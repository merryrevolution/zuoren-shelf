import fs from 'node:fs';
import path from 'node:path';

const GH_ZUOREN = 'https://merryrevolution.github.io/zuoren-shelf/';
const NETLIFY_ZUOREN = 'https://zuorenshujia.netlify.app/';
const GH_SHEKE = 'https://merryrevolution.github.io/sheke-shelf/';
const NETLIFY_SHEKE = 'https://shekeshujia.netlify.app/';

function parseDirArg(argv) {
  const idx = argv.indexOf('--dir');
  if (idx !== -1 && argv[idx + 1]) return path.resolve(argv[idx + 1]);
  return process.cwd();
}

function replaceExact(content, target, replacement, label) {
  if (!content.includes(target)) {
    throw new Error(`Expected string not found in ${label}: ${target}`);
  }
  return content.replaceAll(target, replacement);
}

function rewriteHeadAndHeader(html) {
  const rewrittenHead = html.replace(
    /<head\b[^>]*>[\s\S]*?<\/head>/i,
    (block) => block.replaceAll(GH_ZUOREN, NETLIFY_ZUOREN).replaceAll(GH_SHEKE, NETLIFY_SHEKE)
  );
  return rewrittenHead.replace(
    /<header\b[^>]*>[\s\S]*?<\/header>/i,
    (block) => block.replaceAll(GH_ZUOREN, NETLIFY_ZUOREN).replaceAll(GH_SHEKE, NETLIFY_SHEKE)
  );
}

function walkIndexHtml(dirPath, onFile) {
  if (!fs.existsSync(dirPath)) return 0;
  let count = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      count += walkIndexHtml(fullPath, onFile);
    } else if (entry.isFile() && entry.name === 'index.html') {
      onFile(fullPath);
      count++;
    }
  }
  return count;
}

const rootDir = parseDirArg(process.argv.slice(2));

// 1. Rewrite robots.txt and sitemap.xml.
for (const filename of ['robots.txt', 'sitemap.xml']) {
  const filePath = path.join(rootDir, filename);
  if (!fs.existsSync(filePath)) continue;
  const text = fs.readFileSync(filePath, 'utf8').replaceAll(GH_ZUOREN, NETLIFY_ZUOREN);
  fs.writeFileSync(filePath, text, 'utf8');
}

// 2. Rewrite ONLY the 3 SEO metadata tags in index.html (preserve friend links & inline script).
const indexPath = path.join(rootDir, 'index.html');
let indexHtml = fs.readFileSync(indexPath, 'utf8');
indexHtml = replaceExact(
  indexHtml,
  `<meta property="og:url" content="${GH_ZUOREN}">`,
  `<meta property="og:url" content="${NETLIFY_ZUOREN}">`,
  'index.html (og:url)'
);
indexHtml = replaceExact(
  indexHtml,
  `<link rel="canonical" href="${GH_ZUOREN}">`,
  `<link rel="canonical" href="${NETLIFY_ZUOREN}">`,
  'index.html (canonical)'
);
indexHtml = replaceExact(
  indexHtml,
  `"url": "${GH_ZUOREN}"`,
  `"url": "${NETLIFY_ZUOREN}"`,
  'index.html (JSON-LD url)'
);
fs.writeFileSync(indexPath, indexHtml, 'utf8');

// 3. Recursively rewrite <head> and <header> of static SEO pages (preserve footer friend links & inline script).
let updatedPages = 0;
for (const subdir of ['catalog', 'authors', 'books', 'texts']) {
  updatedPages += walkIndexHtml(path.join(rootDir, subdir), (filePath) => {
    const html = rewriteHeadAndHeader(fs.readFileSync(filePath, 'utf8'));
    fs.writeFileSync(filePath, html, 'utf8');
  });
}

console.log(`[rewrite-netlify-seo] zuoren-shelf updated in ${rootDir} (${updatedPages} static pages)`);
