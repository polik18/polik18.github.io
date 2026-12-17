# Polik Site Stats

Polik Projects 的匿名站點統計服務，部署在 Cloudflare Workers，資料存於獨立 D1。

## 統計定義

- `totalViews`：185,054 筆歷史估算基準，加上線後的真實瀏覽；同一瀏覽器分頁工作階段造訪同一路徑只計一次。
- `online`：最近 120 秒內仍有心跳的匿名瀏覽器數；同一瀏覽器開多個分頁只算一個在線。
- `todayVisits`：依台北時間計算的全站今日造訪人次；同一匿名瀏覽器同一天造訪同一路徑只算一次，造訪不同主題／路徑則各算一次。
- `todayPageVisits`：目前頁面今日造訪人次。每日數字完全來自上線後真實事件，不套用 185,054 歷史基準。
- 只儲存隨機 visitor/session UUID、路徑與時間，不記錄 IP、Email、Firebase UID 或 User-Agent。
- `baseline_views` 與 `live_views` 分欄保存，歷史估算不會被偽裝成上線後真實事件。

## 部署

```bash
npm install
cp wrangler.toml.example wrangler.toml
npm run db:create
npm run db:migrate:remote
npm run deploy
```

`wrangler.toml` 不進版控；建立 D1 後填入實際 `database_id`。

## 185,054 歷史基準分配

這是切換真實統計前的估算基準，不代表 D1 中存在 185,054 筆歷史事件。上線後新增值另存於 `live_views`。

| Canonical path | 基準瀏覽量 |
| --- | ---: |
| `/` | 16,000 |
| `/education.html` | 7,865 |
| `/creator.html` | 4,520 |
| `/systems.html` | 3,240 |
| `/experiments.html` | 2,985 |
| `/PremLogin.html` | 12,480 |
| `/grok-premlogin.html` | 10,760 |
| `/Audio-Visualizer-3D/` | 8,420 |
| `/CyberSnake/` | 7,615 |
| `/nanhai-academy-empire/` | 0 |
| `/Screenrecorder/` | 15,930 |
| `/SeatPlanner/` | 17,500 |
| `/Webcoding/` | 23,000 |
| `/YieldVitals/` | 9,260 |
| `/class/` | 26,030 |
| `/class/exam.html` | 5,960 |
| `/vote-platform/` | 540 |
| `/school-scheduler/` | 260 |
| `/class3d-gallery/` | 1,480 |
| `/polik-recovery/` | 4,360 |
| `/ytshort/` | 6,849 |
| **合計** | **185,054** |

分配原則是工具成熟度、入口能見度、使用頻率與公開時間。新上線的 Vote、Scheduler 與 Class3D 僅給低基準；WebPad++、座位編排、智慧課堂及錄影工具占比較高。

只追蹤 sitemap 中面向使用者的 canonical HTML。Google 驗證頁、sitemap、robots、404、靜態資產、下載檔、API、查詢參數與 hash 皆不另計。

## 顯示策略

- 首頁導覽列顯示全站在線瀏覽器、全站今日造訪與全站累積瀏覽。
- 首頁專案目錄顯示各專案累積瀏覽與今日造訪；智慧課堂助手與考場頁合併顯示。
- 四個分類頁顯示分類頁本身與各專案卡片的瀏覽量；南海爭霸與 Cyber Snake 3D 的介紹頁和遊戲入口使用同一 canonical path。
- 兩篇文章在原有位置顯示各自今日造訪與文章瀏覽量，不再誤用全站總數。
- 南海爭霸在遊戲首頁顯示小型瀏覽統計；進入實際對局後不顯示數字，但背景持續統計。Cyber Snake 3D 的瀏覽數只顯示在網站介紹卡片。登入投票與排課工作區不顯示數字。
