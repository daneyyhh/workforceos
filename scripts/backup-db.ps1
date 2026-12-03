param([string]$OutFile)
if ($OutFile) {
  pnpm --filter @workforceos/api exec tsx ../../scripts/backup-db.ts $OutFile
} else {
  pnpm --filter @workforceos/api exec tsx ../../scripts/backup-db.ts
}
