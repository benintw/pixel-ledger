# Pixel Ledger 備份與還原

## 工具與界線

scripts/backup_database.py 讀 PostgreSQL 並立即加密。不自動連正式環境、排程或上傳。
提供工具不等於正式備份完成。正式連線／備份公鑰尚未配置，不能把密碼、私鑰或 dump 放 Git。

包含 public/private/auth/storage/supabase_migrations 邏輯 schema 與資料，排除有效 session token。
含 Auth 雜湊等敏感資料，因此只產生 GPG 加密檔。
Storage 實際照片／檔案不在 SQL dump；本 App 目前無收據上傳。
SMTP、Auth 設定、API keys、Vercel env、Cron 啟用及 Storage binary 需另管理。
這不是整台 Supabase 機器映像。

## 首次設定

1. 安裝 PostgreSQL 17+ pg_dump/pg_restore 與 GnuPG。pg_dump 不得比雲端 DB 舊。
2. 建專用備份金鑰；備份機只匯 public key。私鑰與復原密碼異地離線保存。
3. 安全配置 PGHOST、PGPORT、PGDATABASE、PGUSER、PGPASSFILE（600）、PGSSLMODE=require。
   不放命令參數／shell history。用 direct 或 Session pooler，不用 transaction pooler。
4. 執行：python3 scripts/backup_database.py --recipient FULL_PUBLIC_KEY_FINGERPRINT --output /private/backup/path
5. 兩個程式成功才產生 .dump.gpg 與 .dump.json，後者含時間／大小／SHA-256；失敗 exit 1、移半成品。
6. 加密檔與 manifest 放另一個故障範圍：另一機器／獨立儲存。同一台 Mac 不算異地備份。
7. 設每天執行與失敗通知。Mac 休眠／斷線就不會備份。
8. 建議 RPO 24 小時、每日 7 份＋每週 4 份，由管理者確認。工具不自動刪舊備份。

## 還原演練

禁止對正式 DB 執行 restore 或清空 schema。

1. 建相容的獨立 Supabase／PostgreSQL；先保有相同角色及 extensions。
2. 驗 SHA-256，確認 Git migration 及應用程式版本。
3. 受控環境匯私鑰，串流解密給 pg_restore，不存 plaintext dump：
   gpg --decrypt /path/backup.dump.gpg | pg_restore --exit-on-error --no-owner --dbname=ISOLATED_DB
   Shell 必須有 pipefail，檢查兩個 exit code；不可加 --clean 硬蓋正式環境。
4. 核對每帳號帳本／交易數、各幣別總額、分類／付款關聯、預算、RLS／GRANT。
5. 驗 Auth UID／密碼及重新登入，session 已排除不保留原登入狀態。
6. Cron 先停用，避免演練時自動補記；核對後另驗排程。
7. 記錄來源版本、備份時間、測試環境、結果及耗時，安全移除演練環境與解密資訊。

## 自動測試

tests/test_backup_database.py 前三項驗失敗保護。
PIXEL_BACKUP_DRILL=1 時，第四項只准本機可拋棄 DB：
臨時 GPG key → 真 pg_dump → 加密 → 解密 → 新 DB pg_restore → 筆數／金額／RLS 核對。
GitHub Actions 只用合成資料及臨時 key，不能放正式私鑰。
通過不代表正式備份已完成，也不替代正式資料還原演練。
