import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.join(root, 'qa', 'reports', timestamp);

const files = [
  {
    src: path.join(root, 'qa', 'templates', 'test-report-template.md'),
    dst: path.join(outDir, 'test-report.md'),
  },
  {
    src: path.join(root, 'qa', 'templates', 'defect-log-template.md'),
    dst: path.join(outDir, 'defect-log.md'),
  },
  {
    src: path.join(root, 'qa', 'templates', 'acceptance-signoff-template.md'),
    dst: path.join(outDir, 'acceptance-signoff.md'),
  },
  {
    src: path.join(root, 'qa', 'checklists', 'android-test-checklist.md'),
    dst: path.join(outDir, 'android-test-checklist.md'),
  },
];

fs.mkdirSync(outDir, { recursive: true });
for (const { src, dst } of files) {
  fs.copyFileSync(src, dst);
}

console.log(`QA bundle generated: ${outDir}`);
