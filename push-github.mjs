#!/usr/bin/env node
/**
 * Aether Hunters — Đẩy thẳng dự án lên GitHub chỉ bằng 1 lệnh!
 *
 * Cách dùng:
 *   Lần đầu (gắn link repo GitHub):
 *     node push-github.mjs https://github.com/<USER>/<REPO>.git
 *
 *   Các lần sau (đẩy thẳng lên GitHub):
 *     node push-github.mjs
 *     node push-github.mjs "Mô tả cập nhật mới"
 *
 *   Tùy chọn:
 *     --branch=main    Đổi tên nhánh đẩy lên (mặc định: main)
 *     --dry-run        Kiểm tra toàn bộ file & kích thước, không commit/push
 *     --force          Ép ghi đè nhánh remote nếu repo mới tạo trên GitHub có sẵn README
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MAX_GITHUB_MB = 99.5; // GitHub hard limit = 100 MB

const rawArgs = process.argv.slice(2);
const flags = new Set();
const positional = [];
let branch = 'main';

for (const arg of rawArgs) {
  if (arg === '--help' || arg === '-h') {
    printHelp();
    process.exit(0);
  } else if (arg === '--dry-run' || arg === '--force') {
    flags.add(arg);
  } else if (arg.startsWith('--branch=')) {
    branch = arg.slice('--branch='.length).trim() || 'main';
  } else if (!arg.startsWith('-')) {
    positional.push(arg);
  }
}

const isDryRun = flags.has('--dry-run');
const isForce = flags.has('--force');

let repoUrl = '';
let commitMsg = '';

for (const item of positional) {
  if (/^(https?:\/\/|git@|ssh:\/\/)/i.test(item)) {
    repoUrl = item.trim();
  } else if (!commitMsg) {
    commitMsg = item.trim();
  } else {
    commitMsg += ' ' + item.trim();
  }
}

function printHelp() {
  console.log([
    '=== AETHER HUNTERS · ĐẨY THẲNG LÊN GITHUB (1 LỆNH) ===',
    '',
    '  Lần đầu (dán link repo GitHub của bạn):',
    '    node push-github.mjs https://github.com/TEN_USER/TEN_REPO.git',
    '',
    '  Các lần sau:',
    '    node push-github.mjs',
    '    node push-github.mjs "Nâng cấp boss và nhân vật 3D"',
    '',
    '  Tùy chọn:',
    '    --dry-run         Kiểm tra file & dung lượng trước khi đẩy',
    '    --force           Dùng nếu repo GitHub mới tạo có sẵn README khác lịch sử',
    '    --branch=main     Chọn nhánh đích (mặc định: main)',
  ].join('\n'));
}

function gitOut(args, allowFail = false) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (err) {
    if (allowFail) return null;
    const msg = (err.stderr || err.stdout || err.message || '').toString().trim();
    throw new Error(`git ${args.join(' ')} thất bại:\n${msg}`);
  }
}

function gitRun(args) {
  const res = spawnSync('git', args, { cwd: ROOT, stdio: 'inherit' });
  if (res.error) throw res.error;
  return res.status ?? 1;
}

function main() {
  console.log('\n✦ AETHER HUNTERS — ĐẨY LÊN GITHUB ✦');

  // 1. Kiểm tra Git
  const ver = gitOut(['--version'], true);
  if (!ver) {
    console.error('❌ Không tìm thấy Git trên máy. Hãy cài Git rồi chạy lại.');
    process.exit(1);
  }
  console.log(`• Đã phát hiện: ${ver}`);

  // 2. Khởi tạo repo Git nếu chưa có
  if (!fs.existsSync(path.join(ROOT, '.git'))) {
    console.log(`• Khởi tạo kho Git cục bộ (nhánh ${branch})...`);
    gitOut(['init', '-b', branch]);
  } else {
    const curBranch = gitOut(['branch', '--show-current'], true);
    if (curBranch && curBranch !== branch) {
      console.log(`• Đang ở nhánh "${curBranch}" -> chuyển sang "${branch}"...`);
      const switched = gitOut(['checkout', '-B', branch], true);
      if (switched === null) gitOut(['branch', '-M', branch], true);
    } else if (!curBranch) {
      gitOut(['symbolic-ref', 'HEAD', `refs/heads/${branch}`], true);
    }
  }

  // 3. Tối ưu cấu hình Git cho gói 3D (.vrm/.glb) trên Windows (tránh lỗi RPC/timeout & ký tự tiếng Việt)
  gitOut(['config', 'http.postBuffer', '524288000'], true);
  gitOut(['config', 'http.version', 'HTTP/1.1'], true);
  gitOut(['config', 'core.quotepath', 'false'], true);

  // Kiểm tra danh tính Git
  const userName = gitOut(['config', 'user.name'], true);
  const userEmail = gitOut(['config', 'user.email'], true);
  if (!userName || !userEmail) {
    console.error('❌ Chưa cấu hình tên/email Git. Chạy 2 lệnh sau rồi thử lại:');
    console.error('   git config --global user.name "Ten Cua Ban"');
    console.error('   git config --global user.email "email@example.com"');
    process.exit(1);
  }

  // 4. Gắn hoặc kiểm tra remote origin
  const existingOrigin = gitOut(['remote', 'get-url', 'origin'], true);
  if (repoUrl) {
    if (existingOrigin) {
      if (existingOrigin !== repoUrl) {
        console.log(`• Cập nhật remote origin -> ${repoUrl}`);
        gitOut(['remote', 'set-url', 'origin', repoUrl]);
      }
    } else {
      console.log(`• Gắn remote origin -> ${repoUrl}`);
      gitOut(['remote', 'add', 'origin', repoUrl]);
    }
  } else if (!existingOrigin && !isDryRun) {
    console.error('\n❌ Chưa có link kho GitHub (remote origin).');
    console.error('   Tạo repo trống trên https://github.com/new rồi chạy ĐÚNG 1 LỆNH:');
    console.error('   node push-github.mjs https://github.com/TEN_USER/TEN_REPO.git\n');
    process.exit(1);
  }
  const activeOrigin = repoUrl || existingOrigin || '(chưa gắn — chế độ dry-run)';
  console.log(`• Đích GitHub: ${activeOrigin}`);

  // 5. Quét toàn bộ file sẽ được đẩy để chặn file >= 100 MB (giới hạn cứng của GitHub)
  const trackedAndUntracked = gitOut(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0')
    .filter(Boolean);

  let totalBytes = 0;
  let largestFile = { rel: '', mb: 0 };
  const oversized = [];
  const warned50 = [];

  for (const rel of trackedAndUntracked) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const st = fs.statSync(abs);
    if (!st.isFile()) continue;
    totalBytes += st.size;
    const mb = st.size / (1024 * 1024);
    if (mb > largestFile.mb) largestFile = { rel, mb };
    if (mb >= MAX_GITHUB_MB) oversized.push({ rel, mb });
    else if (mb >= 50) warned50.push({ rel, mb });
  }

  console.log(
    `• Tổng số file hợp lệ: ${trackedAndUntracked.length} file (~${(totalBytes / (1024 * 1024)).toFixed(1)} MB) · File lớn nhất: ${largestFile.rel || 'không có'} (${largestFile.mb.toFixed(2)} MB)`
  );

  if (warned50.length > 0) {
    for (const w of warned50) {
      console.log(`  ℹ Lưu ý: ${w.rel} (${w.mb.toFixed(2)} MB) nằm trong khoảng 50–100 MB — GitHub vẫn cho phép đẩy bình thường.`);
    }
  }

  if (oversized.length > 0) {
    console.error('\n❌ PHÁT HIỆN FILE VƯỢT QUÁ GIỚI HẠN 100 MB CỦA GITHUB:');
    for (const f of oversized) {
      console.error(`   - ${f.rel} (${f.mb.toFixed(2)} MB)`);
    }
    console.error('   Hãy thêm file trên vào .gitignore (hoặc dùng git lfs) rồi chạy lại.\n');
    process.exit(1);
  }

  if (isDryRun) {
    console.log('\n✅ DRY-RUN HOÀN TẤT: Tất cả file đều dưới 100 MB, sẵn sàng đẩy thẳng lên GitHub!\n');
    process.exit(0);
  }

  // 6. Stage toàn bộ thay đổi & commit nếu có thay đổi mới
  console.log('• Đang đóng gói thay đổi (git add -A)...');
  gitOut(['add', '-A']);

  const hasChanges = gitOut(['status', '--porcelain'], true);
  const hasHead = gitOut(['rev-parse', '--verify', 'HEAD'], true) !== null;

  if (hasChanges) {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const msg = commitMsg || (hasHead ? `Update Aether Hunters (${stamp})` : `Initial commit: Aether Hunters 3D Anime RPG (${stamp})`);
    console.log(`• Đang tạo commit: "${msg}"`);
    const cStatus = gitRun(['commit', '-m', msg]);
    if (cStatus !== 0) {
      console.error('❌ Tạo commit thất bại.');
      process.exit(cStatus);
    }
  } else if (!hasHead) {
    console.error('❌ Không có file nào để commit.');
    process.exit(1);
  } else {
    console.log('• Không có thay đổi mới chưa commit — tiến hành đẩy commit hiện tại lên GitHub...');
  }

  // 7. Đẩy thẳng lên GitHub
  const pushArgs = ['push', '-u', 'origin', branch];
  if (isForce) pushArgs.splice(1, 0, '--force');

  console.log(`• Đang đẩy thẳng lên GitHub (${activeOrigin} -> ${branch})...`);
  const pStatus = gitRun(pushArgs);

  if (pStatus !== 0) {
    console.error('\n⚠ Đẩy lên GitHub chưa thành công.');
    console.error('  - Nếu repo GitHub mới tạo có sẵn README/License, chạy lại với --force:');
    console.error(`    node push-github.mjs --force`);
    console.error('  - Nếu chưa đăng nhập GitHub trên máy, hoàn tất cửa sổ đăng nhập trình duyệt rồi chạy lại lệnh.');
    process.exit(pStatus);
  }

  console.log(`\n✅ ĐÃ ĐẨY THÀNH CÔNG LÊN GITHUB (${activeOrigin})!\n`);
}

try {
  main();
} catch (err) {
  console.error('\n❌ Lỗi:', err.message || err);
  process.exit(1);
}
