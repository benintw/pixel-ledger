# 正式寄信與每天備份：設定紀錄

狀態：已準備設定檔，尚未接上正式憑證、驗證網域或執行正式備份。
不將「workflow 存在」當成「每日備份已生效」。

## 寄信方案：Resend Free + Supabase SMTP

目前公開額度：100 封／日、3,000 封／月。先確認自己的帳號額度，不啟用付費方案。
需要可管理 DNS 的自有網域，vercel.app 不能拿來驗證寄件網域。
建議獨立寄信子網域，例如 mail.example.com；寄件人名稱 Pixel Ledger。
不可擅自改動既有 MX 或覆蓋整個網域 SPF；依 Resend 顯示的 host/value 加 DKIM/SPF。
只用發信，不需要切換收信服務。

待使用者確認：
- [ ] 寄件網域及 DNS 管理權。
- [ ] Resend 帳號與 verified domain。
- [ ] 在 Resend 建專用 sending key，直接填進 Supabase，不貼對話、不放 Vercel。
- [ ] Supabase Authentication → Emails → SMTP Settings：
  host smtp.resend.com / port 465 / username resend / password 為專用 API key。
- [ ] 寄件 Email 使用已驗證網域，名稱 Pixel Ledger。
- [ ] 關閉 click/open tracking，避免變更 Auth 連結。
- [ ] 核對 email confirmation 保持開啟、Site URL 與 redirect allowlist。
- [ ] 核對 Auth email rate limit；小規模測試先控制在供應商日／月額度內。
- [ ] 使用者親自收註冊驗證信及重設信，檢查寄件人、垃圾郵件及返回 App。

SMTP API key 不進前端。此設定只改 Auth 寄信服務，不搬 DB，也不用 Railway。
使用者目前沒有網域；正式寄信暫停在網域這一步。目前沒有批准購買網域或任何付費訂閱。

官方說明：
- https://resend.com/docs/send-with-supabase-smtp
- https://resend.com/docs/dashboard/domains/introduction
- https://supabase.com/docs/guides/auth/auth-smtp

## 每日備份：獨立 private GitHub repository

使用者已同意 private repository：pixel-ledger-backups，待建立、授權與填入設定。
備份只存 Actions artifact，不 commit 資料、不放公開的 App repository。
artifact 也要加密；private repository 不是私鑰保管處。

將下列三份檔案複製到 backup repository：
- docs/operations/daily-backup.yml → .github/workflows/daily-backup.yml
- scripts/backup_database.py → scripts/backup_database.py
- scripts/install_backup_key.py → scripts/install_backup_key.py

先完成設定，再放入含排程的 workflow，避免每日因缺憑證失敗。

Repository Secrets（Actions）：
- BACKUP_DB_PASSWORD：Supabase database password，直接在 GitHub 安全頁面填。
- BACKUP_GPG_PUBLIC_KEY：完整 ASCII-armored PUBLIC key。不可放 private key。

Repository Variables：
- BACKUP_PGHOST：Supabase Connect → Session pooler 的實際 host，不能猜。
- BACKUP_PGUSER：Session pooler 的實際 user，通常含 project ref。
- BACKUP_GPG_FINGERPRINT：完整備份公鑰 fingerprint。

Session pooler 用 5432；不用 6543 transaction pooler。
GitHub-hosted runner 只有 IPv4，免費 direct endpoint 常為 IPv6，優先用 Session pooler。
workflow 開 verify-full TLS，使用系統 CA。若供應商 cert 不被信任，停下來取得正確 CA，
不可為了通過而關掉驗證。

排程：UTC 19:13，即台灣時間每天 03:13。GitHub schedule 可能延遲／漏跑，非 SLA。
保留 14 天，每份加密檔上限 20 MiB。每次最長 10 分鐘，僅標準 Ubuntu runner。
GitHub 免費額度和帳號其他服務共用；先查 Billing 的 Actions 用量，設定支出限制，
不要啟用自動加購或較大 runner。超額時可能停止備份，須追蹤失敗通知。

私鑰：
- 在使用者自己的裝置建立並保管；備份機與 GitHub 只拿公鑰。
- 另保存復原副本。遺失私鑰就無法還原備份。
- 不要把私鑰／密碼貼進對話、GitHub 或 public issue。

啟用驗收：
- [ ] 私有 repository 與以上設定確認。
- [ ] Actions → Run workflow，第一次正式備份成功。
- [ ] artifact 只有 .dump.gpg／manifest，沒有 plaintext dump。
- [ ] 使用者保有私鑰，在獨立環境做一次正式資料還原核對。
- [ ] 設 GitHub Actions 失敗 email 通知。
- [ ] 隔天確認 schedule 自動觸發的新 artifact，再標示每日備份已生效。

這是 Supabase 之外的加密副本，仍依賴 GitHub 帳號安全。
備份範圍與還原限制見 ../backup-runbook.md。Storage 實際檔案、Auth/SMTP 設定、
Vercel env 及 Cron 啟用設定須另外管理。
