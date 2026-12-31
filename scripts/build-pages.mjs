// 배포할 파일만 `dist/` 에 모은다. 예전에는 저장소를 통째로 올려 시험 코드와 도구까지 내려받을 수 있었다 (보안 검수 K-32).
//   node scripts/build-pages.mjs
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dist = path.join(root, "dist");
const PUBLISHED = ["404.html", "firebase-messaging-sw.js", ".nojekyll", "assets", "src"];
// 내 컴퓨터에서만 쓰는 설정과 캡처용 토큰. 파일도, 불러오는 줄도 싣지 않는다 (보안 검수 K-31).
const LOCAL_ONLY = /\.(local|example)\.js$/;

await rm(dist, { recursive: true, force: true });
await mkdir(dist);
for (const name of PUBLISHED) {
  await cp(path.join(root, name), path.join(dist, name), {
    recursive: true,
    filter: (source) => !LOCAL_ONLY.test(source) && path.basename(source) !== ".DS_Store",
  });
}

const html = (await readFile(path.join(root, "index.html"), "utf8"))
  .split("\n")
  .filter((line) => !/<script src="src\/[\w-]+\.local\.js/.test(line))
  .join("\n");
if (html.includes(".local.js\"") || html.includes(".local.js?")) throw new Error("로컬 전용 스크립트가 남았다");
await writeFile(path.join(dist, "index.html"), html);
