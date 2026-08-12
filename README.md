# TokenNgo — Top 100 Crypto Realtime

Dashboard tối giản theo hướng market terminal, tập trung vào **100 coin/token hàng đầu**, **DEX realtime** và **bức tranh chain/nền tảng**, được thiết kế để chạy trực tiếp trên GitHub Pages.

## Mục tiêu

- Top 100 coin/token theo vốn hóa thị trường.
- Ticker giá, % biến động 1h / 24h / 7d, vốn hóa, volume, FDV.
- DEX Realtime: token mới/nổi bật, giá, 5m / 1h / 24h, volume, thanh khoản, số giao dịch.
- Chain view: tổng hợp số tài sản, market cap, volume và thanh khoản DEX theo chain/nền tảng.
- Gainers / Losers, tìm kiếm nhanh và lọc chain.
- UI tối, dày thông tin, responsive, không framework nặng.
- Không lưu API key trong mã JavaScript public.

## Nguồn dữ liệu

### 1. DEX Screener — realtime chính

TokenNgo dùng trực tiếp API công khai hiện tại của DEX Screener:

- `GET https://api.dexscreener.com/token-boosts/top/v1`
- `GET https://api.dexscreener.com/token-boosts/latest/v1`
- `GET https://api.dexscreener.com/token-profiles/latest/v1`
- `GET https://api.dexscreener.com/community-takeovers/latest/v1`
- `GET https://api.dexscreener.com/ads/latest/v1`
- `GET https://api.dexscreener.com/tokens/v1/{chainId}/{tokenAddresses}`

Ý tưởng adapter tham khảo dự án TypeScript [`hedgey-finance/dexscreener-api`](https://github.com/hedgey-finance/dexscreener-api), nhưng TokenNgo **không sao chép package đó**. Wrapper cũ dùng host `api.dexscreener.io`; TokenNgo dùng API chính thức hiện tại `api.dexscreener.com` và viết client riêng phù hợp trình duyệt/GitHub Pages.

Thuật toán DEX Realtime:

1. Hợp nhất token từ top boosts, latest boosts, profiles, community takeovers và ads.
2. Khử trùng lặp theo `chainId + tokenAddress`.
3. Chia tối đa 30 contract/chain cho mỗi request `tokens/v1`.
4. Với mỗi token chọn pair có thanh khoản USD lớn nhất.
5. Tính điểm hoạt động từ nguồn tín hiệu + volume + liquidity + boost.
6. Hiển thị tối đa 100 token hoạt động nổi bật.

> "DEX Realtime" là bảng khám phá hoạt động DEX, không phải bảng xếp hạng chất lượng đầu tư.

### 2. CoinMarketCap Keyless Public API — Top 100

Không cần API key cho các endpoint keyless được hỗ trợ:

- `GET /public-api/v3/cryptocurrency/listings/latest?start=1&limit=100&convert=USD`
- `GET /public-api/v1/global-metrics/quotes/latest?convert=USD`

Dữ liệu dùng cho rank, giá, market cap, volume 24h, biến động và chỉ số thị trường toàn cục.

### 3. CoinGecko — adapter mở rộng

CoinGecko phù hợp để bổ sung metadata, category, historical chart và đối chiếu giá. Demo API hiện dùng API key; không nên commit key vào repo public. Khi cần, hãy đặt một backend/proxy/serverless function trước CoinGecko rồi để GitHub Pages gọi proxy đó.

### 4. CoinAPI — adapter mở rộng

CoinAPI phù hợp cho OHLCV, trades, order book và WebSocket chuyên sâu. API yêu cầu key, vì vậy không được nhúng key trong `app.js`. Chỉ bật qua backend/proxy nếu dự án cần dữ liệu cấp trading terminal.

## Kiến trúc

```text
GitHub Pages
│
├─ index.html
├─ styles.css
├─ bootstrap.js   ── CMC live → fallback snapshot
└─ app.js
   │
   ├─ CoinMarketCap Keyless → Top 100 + Global Metrics
   └─ DEX Screener Public API → DEX realtime

GitHub Actions (mỗi ~30 phút)
│
└─ tạo snapshot CMC
   ├─ data/cmc-top100.json
   └─ data/cmc-global.json
```

DEX được tải trực tiếp từ trình duyệt và làm mới mỗi 60 giây. CMC được thử live trước; nếu browser/network chặn request, `bootstrap.js` chuyển sang snapshot mới nhất do workflow Pages tạo.

## Chạy local

Không mở bằng `file://` nếu trình duyệt chặn request. Dùng HTTP server đơn giản:

```bash
python -m http.server 8080
```

Sau đó mở `http://localhost:8080`.

## GitHub Pages

Workflow `.github/workflows/pages.yml` dùng GitHub Pages Actions và tự tạo snapshot dữ liệu trước khi deploy. Trong repository, vào **Settings → Pages** và chọn **GitHub Actions** làm Source nếu Pages chưa được bật cho repo.

URL mặc định sau khi Pages được kích hoạt:

```text
https://xulytiengviet.github.io/token/
```

## Bảo mật API key

Không làm:

```js
const API_KEY = 'secret-key';
```

trong GitHub Pages. Mọi JavaScript của site public đều đọc được bởi người dùng. CoinGecko/CoinAPI/CMC authenticated nên đi qua proxy hoặc workflow sử dụng GitHub Actions Secrets.

## Thiết kế dữ liệu mở rộng

Các provider tương lai nên chuẩn hóa về schema chung:

```js
{
  source, id, rank, name, symbol, image,
  type, chain, price,
  change1h, change24h, change7d,
  marketCap, volume24h, liquidity, fdv,
  url
}
```

Nhờ vậy UI không phụ thuộc vào một nhà cung cấp duy nhất.

## Lưu ý

Dữ liệu có thể có độ trễ, sai lệch giữa nguồn hoặc thay đổi theo API upstream. TokenNgo phục vụ quan sát/nghiên cứu dữ liệu thị trường, **không phải khuyến nghị đầu tư**.
