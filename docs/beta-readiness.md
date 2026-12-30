# Pixel Ledger 免費公開測試版：上線檢查

更新：2026-12-30。來源 main a028fff，候選變更以本文件所在 PR 為準。
本文件是本次發布的專案紀錄。免費測試仍需要資料保護。

## 結論

暫緩廣泛公開註冊。既有朋友版可繼續使用。
安全修正及原創主題可先部署，但不代表已通過整體公開測試門檻。
沒有啟用金流、付費升級、建立付費資源或在正式資料庫建立測試身分。

## 任務與驗收

| ID | 工作／範圍 | 驗收 |
|---|---|---|
| BETA-01 | 工程：原創忍者主題 | 刪原圖、保留 shinobi 選擇、四款淺色主題與窄畫面測試 |
| BETA-02 | 安全：API 最小權限 | trigger 禁止 API 執行、anon 無財務表權限、登入者限自己的 CRUD、隔離 DB 驗證 |
| BETA-03 | QA：測試補齊 | 預算 migration 和隔離測試進 CI；Auth 錯誤、CSV、預算及比較明細 |
| BETA-04 | 維運：備份工具 | 合成資料加密後還原核對；正式排程與異地保存仍待設定 |
| BETA-05 | 協調：公開門檻 | 寄信、防濫用、備份、隱私／支援、真人新帳號流程皆須有證據 |

實際測試結果以此 PR 的 CI checks 和執行紀錄為準。舊版 PASS 不能代替候選版本。
Mock API 通過不代表真實 Supabase 帳號端到端通過。

## 已確認及處理

- 原作品主題及鼬圖無授權，改「晨霧忍者」：青綠淺卷軸與 Lucide 通用忍具，無作品角色或標誌。
- Supabase advisor 發現 handle_new_user 和 rls_auto_enable 對 API 有 EXECUTE。0006 撤銷權限，保留 trigger。
- ensure_my_defaults 刻意保留給登入者修復預設資料。無 user_id 參數，內部檢查 auth.uid()。這是有界限的 SECURITY DEFINER，不可為消除警示而隨意刪除。
- 核心表 policy 改成 SELECT auth.uid()，保留 USING／WITH CHECK 所有權條件。
- Hosted 預設表權限比本機寬。0006 撤 anon 權限、authenticated 限 CRUD，保留 RLS／複合外鍵。
- 原本預算 migration 未納入 DB CI，補上新增／更新／刪除、金額／月份限制與帳號隔離。
- 舊 SW 會快取頁面；本版本不快取頁面／API／交易資料，啟用時清理 pages 和 Workbox precache。仍需網路。
- Vercel 加防嵌入、nosniff、Referrer／Permissions Policy；SSR 不進共享快取。這不是完整 script-src CSP。
- 舊短密碼可送 Auth 驗證；新註冊及改密碼仍至少 8 字。網路失敗不再卡 busy，錯誤改台灣繁體中文。
- CSV 處理空白／換行後的公式字元。
- .env 原本追蹤在 Git，內容為 URL／publishable key；未因此認定 service-role 洩漏。已移除追蹤、加 ignore／example，不改歷史。
- Vite／Vitest 升到掃描要求的修正版。其他依賴警示仍須分辨來源及 runtime 風險，不能宣稱零漏洞。

## 公開前缺口

| 項目 | 現況 | 動作 |
|---|---|---|
| SMTP | Connector 無法查此設定；Dashboard 本次不可讀，未驗證 | 設自有寄信服務，驗證陌生信箱註冊／驗證／重設及限額 |
| 防濫用 | 未核對後端 rate limit／CAPTCHA／註冊限額 | 後端限制為主；前端 disabled 不是防濫用 |
| 洩漏密碼防護 | Advisor 顯示 disabled | 確認方案支援；不自動付費升級 |
| 正式備份 | 無最新雲端備份、異地保存及排程證據 | 依 backup-runbook 設定，獨立環境做正式資料還原 |
| 隱私與支援 | 缺公開說明、對外聯絡方式、保存／刪除期限 | 管理者確認再發布；不擅自公開私人 email、不在公開 issue 貼帳務 |
| 帳號刪除 | 可刪交易及空帳本，沒有完整帳號刪除流程 | 建立身分核對的申請管道；處理所有表、Auth、備份保留 |
| 監控 | 有平台 logs，未確認告警／責任人／保存期／演練 | 配 uptime／5xx 告警，不記密碼、token、交易內容 |
| 真人驗收 | 舊帳號手機可用；本候選版新信箱／信件／實機 PWA 未測 | 依下列清單走一次 |
| 依賴 | 掃描仍有警示；未判斷項目不得當安全 | 按 advisory 與依賴來源處理，不盲目跨 major 覆蓋 |

## 驗收清單

1. 新使用者註冊、收信驗證、登入、預設帳本只建立一次。
2. 新增、重整、改金額／日期、報表同步、刪除。
3. 台北午夜／跨月、柏林 DST、KRW 整數／匯率快照，幣別不混算。
4. A／B 無法讀寫刪或引用對方資料；換帳號無舊快取。
5. 預算建立／改／移除、重整、切月隔離、超支、零支出；比較兩期明細。
6. CSV 筆數／中文／小數／引號換行／公式字元。CSV 不是完整資料庫備份。
7. 320／390px、Safari 鍵盤／加入主畫面／重開；離線不能假裝儲存。
8. 過期驗證信、錯密碼、寄信／網路失敗。
9. 加密備份還原到全新隔離 DB，核對帳號、筆數、金額、RLS 與排程。

## 發布／回復

隔離 PostgreSQL 測試通過後，套 0006，再合併部署前端。無交易刪改。
回復前端用 Vercel 前一部署；不要重新開放 trigger API 權限。
舊 PWA 需連網重開才能更新及清舊快取。
舊 Git 歷史／歷史部署可能仍保有原圖；本次不重寫歷史或刪歷史部署。

## 本次執行紀錄

2026-12-30，首輪候選 commit d358f9f：
- TypeScript、62 項 Vitest、一般建置及 Vercel 建置通過。
- GitHub Actions PostgreSQL 17：0000–0006 migrations、TWD/EUR/KRW、固定支出、
  預算限制與跨帳號隔離通過；Excel 匯入 3 項通過。
- GitHub Actions 加密備份／還原：4 項通過，真實 pg_dump/GPG/pg_restore、
  合成資料、新建隔離 DB，核對筆數／總額及 RLS／函式權限。
- 手機寬度 320/390px：4 主題、5 頁、主題保存、分類明細、預算新增／編輯／移除、
  重整、切月隔離、同期分類明細通過。Auth/API 為攔截的合成資料，不是真人信件流程。
- 正式 Supabase 已套用 0006；未建立正式測試帳號，未修改／刪除交易。
  Advisor 再查：無匿名 trigger 權限、無 RLS initplan 警示。仍有洩漏密碼防護 disabled，
  及刻意保留的 authenticated-only ensure_my_defaults；後者已人工核對 auth.uid() 限制。
- 正式固定支出 Cron 與清理 job 都 active。沒有因此宣稱實際每筆排程正確。
- 舊效能基準因共用新 node_modules 缺少已移除的套件而無法啟動，首輪瀏覽器 workflow 整體 FAIL；
  手機功能子步驟 PASS。已修正為基準使用自己的 frozen lockfile，最終 commit 必須重驗。
- 後續追加 Seroval 1.6.11、其他相容修補與此紀錄；最終結果以 PR checks 為準。
- [PR #15](https://github.com/benintw/pixel-ledger/pull/15)、
  [資料庫 CI](https://github.com/benintw/pixel-ledger/actions/runs/52702079966)、
  [手機瀏覽器 CI](https://github.com/benintw/pixel-ledger/actions/runs/52702079931)、
  [依賴待辦](dependency-audit.md)。
