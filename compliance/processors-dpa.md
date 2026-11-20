> **BẢN SOẠN SẴN — không qua luật sư** (chủ sở hữu quyết định 2026-11-20). Chưa có giá trị pháp lý cho tới khi ký. Điền các ô `[…]`, tự đối chiếu Công báo và xử lý các điểm `[CẦN XÁC NHẬN]` trước khi ký, nộp hoặc công bố. Bản Word/PDF: thư mục `export/` (README §6).

# Hợp đồng với bên xử lý dữ liệu (DPA) — rà soát nhà cung cấp (issue #18)

## 0. Yêu cầu pháp lý đối với hợp đồng

- Bên xử lý chỉ được tiếp nhận DLCN **sau khi có thỏa thuận, hợp đồng**, chỉ xử lý theo hợp đồng, chịu trách
  nhiệm bồi thường với bên kiểm soát (Luật 91/2025 Điều 2.8, 37.2(a),(b),(d)); bên kiểm soát phải nêu rõ
  trách nhiệm, quyền, nghĩa vụ các bên và chọn bên xử lý phù hợp (Điều 37.1(a),(đ)).
- Thỏa thuận chuyển/giao dữ liệu cho bên xử lý phải có (NĐ 356 Điều 7.1): (a) mục đích; (b) chủ thể, loại dữ
  liệu; (c) thời hạn xử lý, yêu cầu xóa/hủy sau khi hoàn thành mục đích; (d) căn cứ pháp lý; (đ) trách nhiệm
  bảo vệ; (e) trách nhiệm bảo đảm quyền chủ thể; (g) phối hợp khi có vi phạm.
- Hợp đồng điện toán đám mây phải có (NĐ 356 Điều 12.2): (a) tuân thủ pháp luật VN về bảo vệ DLCN, thông tin
  DPO; (b) luồng dữ liệu, vai trò các bên; (c) biện pháp bảo mật; (d) thông báo ngay thay đổi ảnh hưởng dữ
  liệu; (đ) thời hạn xử lý, xóa; (e) quyền chủ thể; (g) phân quyền truy cập. Dữ liệu trên đám mây phải mã hóa
  khi nghỉ và khi truyền (Điều 12.4). Nhà cung cấp đám mây ràng buộc nhà thầu phụ (Điều 12.3(b)).
- Bản sao hợp đồng xử lý là thành phần hồ sơ DPIA (NĐ 356 Điều 19.2(b)) và TIA (Điều 18).
- Chế tài: hợp đồng chuyển thiếu điều khoản trách nhiệm 20–30 triệu (NĐ 330 Điều 52.1(a)); hợp đồng đám mây
  thiếu luồng dữ liệu/bảo mật 20–50 triệu (Điều 69.1); không mã hóa khi nghỉ và truyền 50–70 triệu (69.2);
  không có hợp đồng chuyển xuyên biên giới 50–100 triệu (56.2).

**Khoảng trống chung.** DPA chuẩn của các nhà cung cấp nước ngoài viết theo GDPR/CCPA (SCC, DPF); **không
nhắc pháp luật VN**, không có thông tin DPO của DiLiM (12.2(a)), không cam kết xóa theo thời hạn DiLiM đặt.
Nhà cung cấp lớn sẽ không ký phụ lục riêng cho khách tự phục vụ. Đề xuất: (1) lưu bản DPA chuẩn (PDF, ngày
tải) làm hợp đồng; (2) lập **"Bảng đối chiếu NĐ 356 Điều 7.1/12.2"** cho từng nhà cung cấp, ghi điều khoản
tương ứng và phần DiLiM tự bù bằng cấu hình (mã hóa, xóa, phân quyền); (3) nêu rõ trong TIA. `[CẦN XÁC NHẬN]`
cách này có đủ hay cần phụ lục ký riêng.

## 1. Bảng nhà cung cấp

Ngày kiểm tra: 2026-11-19. "Tự động" = DPA được dẫn chiếu vào điều khoản dịch vụ, không cần ký riêng.

| Nhà cung cấp | Dịch vụ (app) | Dữ liệu | Region | DPA | Lưu / huấn luyện | DiLiM phải ký / cấu hình |
|---|---|---|---|---|---|---|
| Anthropic | Claude API (office-os, linh-ai-os, disc) | Prompt đã che; transcript, CV (linh-ai-os) | Xử lý global hoặc US; lưu nghỉ US | [DPA](https://www.anthropic.com/legal/data-processing-addendum) — tự động ([Commercial Terms](https://www.anthropic.com/legal/commercial-terms)) | Không huấn luyện; xóa ≤ 30 ngày; ZDR theo thỏa thuận ([retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)) | Lưu bản DPA; cân nhắc yêu cầu ZDR (liên hệ sales); dùng tài khoản tổ chức của công ty |
| Google | Gemini API (crm, office-os, agent-os, linh-ai-os) | Prompt (có sức khỏe không che ở CRM), **audio họp**, ảnh | Không ghim (Developer API); Vertex có `asia-southeast1` | [Processor terms](https://business.safety.google/processorterms/) khi chấp nhận; Vertex: [Cloud DPA](https://cloud.google.com/terms/data-processing-addendum) | Gói **miễn phí**: dùng cải thiện, người duyệt đọc. Gói trả phí: không. Giám sát lạm dụng 55 ngày; developer logs mặc định bật cho dự án mới, 55 ngày ([terms](https://aistudio.google.com/docs/terms), [logs](https://aistudio.google.com/docs/logs-policy)) | **Xác nhận mọi khóa thuộc dự án có billing**; chấp nhận processor terms; tắt developer logs; cân nhắc Vertex AI + ZDR |
| Google | Workspace/Drive, Sheets (Apps Script), OAuth | Tài liệu tri thức, ghi âm tư vấn (linh-ai-os), dữ liệu form mini-apps (CCCD) | Không ghim (Enterprise add-on mới có) | [Cloud DPA](https://cloud.google.com/terms/data-processing-addendum) — super admin chấp nhận ([hướng dẫn](https://support.google.com/a/answer/2888485)) | Theo Workspace | Xác nhận dùng tài khoản Workspace công ty (Gmail cá nhân không có DPA); chấp nhận DPA trong Admin console |
| DeepSeek | LLM chính agent-os | Câu hỏi đã `redactPII` (còn tên, sức khỏe) | **Trung Quốc** | **Không có** | Có thể dùng để huấn luyện; lưu khi còn tài khoản ([privacy](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html)) — API **UNVERIFIED** | Không ký được DPA ⇒ đề xuất **thay thế** cho mọi luồng có DLCN `[CẦN XÁC NHẬN]` |
| Voyage AI (MongoDB) | Embedding agent-os | Câu hỏi đã che, đoạn tri thức | Không ghim; có thể US | [DPA](https://www.voyageai.com/dpa) — tự động ([ToS §6](https://www.voyageai.com/tos)) | **Huấn luyện mặc định bật**; sau opt-out xóa ngay ([FAQ](https://docs.voyageai.com/docs/faq)) | **Bật opt-out** (Dashboard › Organization › Terms of Service), lưu ảnh chụp + ngày |
| OpenAI | LLM, STT (linh-ai-os) | Transcript, **audio tư vấn**, CV | Có tùy chọn residency (chưa rà) | Chưa rà | Không huấn luyện mặc định; log ≤ 30 ngày; ZDR cần duyệt ([your data](https://developers.openai.com/api/docs/guides/your-data)) | Chấp nhận DPA của OpenAI; cân nhắc ZDR |
| ElevenLabs | STT Scribe (linh-ai-os) | **Audio tư vấn** | Chưa rà | Chưa rà | Chưa rà | Rà điều khoản + DPA trước khi dùng tiếp |
| AssemblyAI | STT họp (office-os, tùy chọn) | **Audio họp** | Chưa rà | Chưa rà | Chưa rà | Rà, hoặc tắt nhà cung cấp này |
| Cloudflare | Pages, Workers, Workers AI, D1, R2, Email, Turnstile, Access (mọi app, backup) | Gần như mọi loại, gồm D3 (mini-apps, R2, backup) | Biên toàn cầu; R2 jurisdiction `eu`/`us` chỉ khi tạo bucket | [Customer DPA](https://www.cloudflare.com/cloudflare-customer-dpa/) — tự động ([terms](https://www.cloudflare.com/terms/)); phạm vi ghi cho dữ liệu châu Âu/CCPA | Workers AI không huấn luyện, không lưu ([privacy](https://developers.cloudflare.com/workers-ai/platform/privacy/)) | Lưu DPA; bật mã hóa backup; không bucket công khai cho D3 |
| DigitalOcean | VPS, Managed PostgreSQL (mọi app trừ mini-apps) | Toàn bộ DB | `sgp1` cho `vps-ai`; DB cluster **chưa xác định**; backup có thể ở US (AWS) — UNVERIFIED | [DPA](https://www.digitalocean.com/legal/data-processing-agreement) — tự động ([ToS](https://www.digitalocean.com/legal/terms-of-service-agreement)) | Chỉ dùng để cung cấp dịch vụ; DO có thể chuyển region trừ khi có thỏa thuận viết ([§4.7](https://www.digitalocean.com/legal/terms-of-service-agreement)) | Xác nhận region; lưu DPA; cân nhắc yêu cầu cam kết region bằng văn bản |
| Zalo (VNG) | Kênh Zalo agent-os (`zca-js`), bot linh-ai-os (`zca-js`), ZNS qua Portal, Mini App | Tin nhắn, Zalo UID, tên hiển thị | Không công bố (pháp nhân VN) | **Không có** điều khoản xử lý dữ liệu cho nhà phát triển; [Điều khoản sử dụng](https://zalo.vn/dieukhoan/) | Theo điều khoản người dùng | `zca-js` là client không chính thức: điều khoản Zalo cấm dùng phần mềm bên thứ ba không được phép (Điều 4.7) và dịch ngược (Điều 4.4), chế tài khóa tài khoản (Điều 14.2). Đề xuất lộ trình chuyển sang Zalo OA/ZNS chính thức `[CẦN XÁC NHẬN]` |
| Meta | CAPI, Custom Audiences, Lead Ads (crm, linh-ai-os) | SĐT băm, sự kiện, lead | Chưa rà | Chưa rà (Business Tools / Data Processing Terms) | Chưa rà | Rà, chấp nhận điều khoản xử lý dữ liệu trong Business Manager; chỉ gửi khi có đồng ý `marketing` |
| Pancake | Hộp thư Fanpage (crm) | Hội thoại khách | Chưa rà | Chưa rà | Chưa rà | Rà; ký thỏa thuận xử lý |
| Resend | Email (agent-os, mini-apps) | Email người nhận, nội dung thông báo | Chưa rà | Chưa rà | Chưa rà | Rà DPA |
| Sentry | Lỗi (crm, office-os) | Đã lọc PII | Chưa rà | Chưa rà | Chưa rà | Rà DPA; giữ `sendDefaultPii:false` |
| ipapi / ipqualityscore | Rủi ro IP chấm công (office-os) | IP nhân viên | Chưa rà | Chưa rà | Chưa rà | Rà hoặc thay bằng tra cứu nội bộ |
| Forge | Lưu PDF, LLM (disc) | Báo cáo DISC | **Chưa xác định nhà cung cấp** | Chưa rà | Chưa rà | Xác định nhà cung cấp |
| Doppler | Quản lý secret | Không phải DLCN (nhưng mở được DB) | Không nêu; bên xử lý phụ Cloudflare, Google | [DPA](https://www.doppler.com/legal/dpa) — tự động | Kỳ hạn hợp đồng + 30 ngày | Lưu DPA; MFA cho mọi tài khoản |
| GitHub | Mã nguồn, Actions, GHCR | Không có DLCN (quy tắc repo) | US | [GitHub DPA](https://github.com/customer-terms/github-data-protection-agreement) cho gói Team/Enterprise; gói Free **UNVERIFIED** | Mã private không dùng huấn luyện | Xác nhận gói của org; không commit dữ liệu thật |

## 2. Nội bộ nhóm DiLiM

Portal (DiLiM OS), các app chia sẻ dữ liệu qua API (L1–L22 trong `dilim-ops/ops/docs/SYSTEM-MAP.md`). Nếu
Portal/các app do pháp nhân khác vận hành thì cần thỏa thuận chia sẻ/xử lý dữ liệu giữa các pháp nhân
`[CẦN XÁC NHẬN]` (xem `ropa.md` §0).

## 3. Hành động

| # | Hành động | Ai | Ưu tiên |
|---|---|---|---|
| 1 | Bật opt-out huấn luyện Voyage AI | Chủ sở hữu tài khoản Voyage | P1 |
| 2 | Xác nhận khóa Gemini thuộc dự án có billing; chấp nhận processor terms; tắt developer logs | Chủ sở hữu GCP | P1 |
| 3 | Quyết định thay DeepSeek | Ban giám đốc + kỹ thuật | P1 |
| 4 | Rà điều khoản ElevenLabs, AssemblyAI, OpenAI DPA, Meta, Pancake, Resend, Sentry, ipapi/ipqualityscore, Forge | DPO | P1 |
| 5 | Xác nhận Workspace + chấp nhận Cloud DPA trong Admin console | Super admin Workspace | P1 |
| 6 | Tải và lưu bản PDF mọi DPA (kèm ngày) vào thư mục hồ sơ có kiểm soát truy cập | DPO | P2 |
| 7 | Lập bảng đối chiếu NĐ 356 Điều 7.1/12.2 cho từng nhà cung cấp chính | DPO | P2 |
| 8 | Lộ trình bỏ `zca-js` | Kỹ thuật | P2 |
| 9 | Quy trình: thêm/đổi nhà cung cấp ⇒ cập nhật bảng này, RoPA, TIA (hồ sơ: định kỳ 06 tháng) | DPO | P2 |
