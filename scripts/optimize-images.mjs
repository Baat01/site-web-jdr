import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const CANDIDATE_DIRS = [
  path.resolve('data-import/Top 10/Top 10'),
  path.resolve('data-import/top10'),
  path.resolve('data-import/Top 10'),
];

const sourceDir = CANDIDATE_DIRS.find((dir) => fs.existsSync(path.join(dir, 'Logo')));

if (!sourceDir) {
  console.error('Dossier source Top 10 introuvable. Chemins vérifiés :', CANDIDATE_DIRS);
  process.exit(1);
}

const outRoot = path.resolve('public/images/top10');
const dirs = {
  root: outRoot,
  logo: path.join(outRoot, 'logo'),
  silhouette: path.join(outRoot, 'silhouette'),
  illustration: path.join(outRoot, 'illustration'),
};

Object.values(dirs).forEach((d) => fs.mkdirSync(d, { recursive: true }));

// Mapping exact des 10 puissances (ignore "Astraelys Silhouette old.png" et gère "Bekhor Silhouette.png")
const TOP10_IMAGE_MAP = [
  {
    rank: 1,
    titleSlug: 'gods-voice',
    charSlug: 'guitael',
    logoFile: "God's Voice.png",
    silhouetteFile: 'Guitael Silhouette.png',
    illustrationFile: 'Guitael.png',
  },
  {
    rank: 2,
    titleSlug: 'god-slayer',
    charSlug: 'belkhor',
    logoFile: 'God Slayer.png',
    silhouetteFile: 'Bekhor Silhouette.png',
    illustrationFile: 'Belkhor.png',
  },
  {
    rank: 3,
    titleSlug: 'fist-god',
    charSlug: 'han-junwoo',
    logoFile: 'Fist God.png',
    silhouetteFile: 'Han Junwoo Silhouette.png',
    illustrationFile: 'Han Junwoo.png',
  },
  {
    rank: 4,
    titleSlug: 'wandering-god',
    charSlug: 'shiragael',
    logoFile: 'Wandering God.png',
    silhouetteFile: 'Shiragael Silhouette.png',
    illustrationFile: 'Shiragael.png',
  },
  {
    rank: 5,
    titleSlug: 'dragon-god',
    charSlug: 'vaal-zaroth',
    logoFile: 'Dragon God.png',
    silhouetteFile: "Vaal'zaroth Silhouette.png",
    illustrationFile: "Vaal'zaroth.png",
  },
  {
    rank: 6,
    titleSlug: 'calamity-god',
    charSlug: 'yzhalor',
    logoFile: 'Calamity God.png',
    silhouetteFile: 'Yzhalor Silhouette.png',
    illustrationFile: 'Yzhalor.png',
  },
  {
    rank: 7,
    titleSlug: 'war-god',
    charSlug: 'zorak-hul',
    logoFile: 'War God.png',
    silhouetteFile: "Zorak'hul Silhouette.png",
    illustrationFile: "Zorak'hul.png",
  },
  {
    rank: 8,
    titleSlug: 'magic-god',
    charSlug: 'astrely',
    logoFile: 'Magic God.png',
    silhouetteFile: 'Astraelys Silhouette.png',
    illustrationFile: 'Astraelys.png',
  },
  {
    rank: 9,
    titleSlug: 'demon-god',
    charSlug: 'calborak',
    logoFile: 'Demon God.png',
    silhouetteFile: 'Calborak Silhouette.png',
    illustrationFile: 'Calborak.png',
  },
  {
    rank: 10,
    titleSlug: 'judgement-god',
    charSlug: 'erius',
    logoFile: 'Judgement God.png',
    silhouetteFile: 'Erius Silhouette.png',
    illustrationFile: 'Erius.png',
  },
];

let totalBefore = 0;
let totalAfter = 0;
let convertedCount = 0;

async function convertToWebp(src, dest, maxWidth, quality) {
  if (!fs.existsSync(src)) {
    throw new Error(`Fichier image introuvable : ${src}`);
  }
  const beforeBytes = fs.statSync(src).size;
  await sharp(src)
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality, effort: 5 })
    .toFile(dest);
  const afterBytes = fs.statSync(dest).size;
  totalBefore += beforeBytes;
  totalAfter += afterBytes;
  convertedCount += 1;
  const ratio = (((beforeBytes - afterBytes) / beforeBytes) * 100).toFixed(1);
  console.log(
    `[OK] ${path.relative(process.cwd(), dest)} : ${(beforeBytes / 1024).toFixed(0)} Ko -> ${(afterBytes / 1024).toFixed(0)} Ko (-${ratio}%)`,
  );
}

async function run() {
  console.log(`Source images : ${sourceDir}`);
  const steleSrc = path.join(sourceDir, 'Stèle Base.png');
  const steleDest = path.join(dirs.root, 'stele-base.webp');
  await convertToWebp(steleSrc, steleDest, 1024, 82);

  for (const item of TOP10_IMAGE_MAP) {
    await convertToWebp(
      path.join(sourceDir, 'Logo', item.logoFile),
      path.join(dirs.logo, `${item.titleSlug}.webp`),
      256,
      90,
    );
    await convertToWebp(
      path.join(sourceDir, 'Silhouette', item.silhouetteFile),
      path.join(dirs.silhouette, `${item.charSlug}.webp`),
      900,
      80,
    );
    await convertToWebp(
      path.join(sourceDir, 'Illustration', item.illustrationFile),
      path.join(dirs.illustration, `${item.charSlug}.webp`),
      960,
      82,
    );
  }

  const totalGain = (((totalBefore - totalAfter) / totalBefore) * 100).toFixed(1);
  console.log('\n=== RÉSUMÉ OPTIMISATION WEBP ===');
  console.log(`Fichiers générés : ${convertedCount} (31 attendus, Astraelys Silhouette old.png ignoré)`);
  console.log(
    `Poids total : ${(totalBefore / 1024 / 1024).toFixed(2)} Mo -> ${(totalAfter / 1024 / 1024).toFixed(2)} Mo (-${totalGain}%)`,
  );
}

run().catch((err) => {
  console.error('Erreur lors de la conversion WebP :', err);
  process.exit(1);
});
