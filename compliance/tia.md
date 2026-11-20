> **BẢN SOẠN SẴN — không qua luật sư** (chủ sở hữu quyết định 2026-11-20). Chưa có giá trị pháp lý cho tới khi ký. Điền các ô `[…]`, tự đối chiếu Công báo và xử lý các điểm `[CẦN XÁC NHẬN]` trước khi ký, nộp hoặc công bố. Bản Word/PDF: thư mục `export/` (README §6).

# Hồ sơ đánh giá tác động chuyển dữ liệu cá nhân xuyên biên giới (TIA) — bản soạn sẵn (issue #14)

## 0. Khung pháp lý

| Điểm | Quy định | Căn cứ |
|---|---|---|
| Thế nào là chuyển xuyên biên giới | (a) chuyển dữ liệu lưu tại VN ra nơi lưu ở nước ngoài; (b) tổ chức VN chuyển cho tổ chức/cá nhân nước ngoài; (c) **dùng nền tảng ở ngoài lãnh thổ VN để xử lý dữ liệu thu thập tại VN**; lưu trên dịch vụ đám mây của nhà cung cấp nước ngoài | Luật 91/2025 Điều 20.1; NĐ 356 Điều 17.1(a) |
| Áp dụng cho DiLiM | Toàn bộ hạ tầng (DigitalOcean, Cloudflare) và mọi API AI đều ở nước ngoài ⇒ **mọi luồng là chuyển xuyên biên giới**. `[CẦN XÁC NHẬN]` gọi API AI (gửi prompt, nhận kết quả) thuộc Điều 20.1(c) — hồ sơ này giả định **có** | |
| Hồ sơ | Báo cáo **Mẫu số 09** + bản sao hợp đồng chuyển + chính sách nội bộ; văn bản gửi kèm **Mẫu 01a** | NĐ 356 Điều 18.2–3; Điều 18 (sửa bởi NĐ 392/2026 Điều 43) |
| Thời hạn | Gửi 01 bản chính trong 60 ngày kể từ ngày đầu chuyển; 01 lần cho suốt thời gian hoạt động, cập nhật theo Điều 22; kết quả trong 11 ngày làm việc; bổ sung trong 30 ngày | Luật Điều 20.2–3; NĐ 392 Điều 43 |
| Miễn trừ | Lưu dữ liệu **người lao động của chính tổ chức** trên dịch vụ điện toán đám mây (Luật Điều 20.6(b)); quản lý nhân sự xuyên biên giới theo nội quy, thỏa ước (NĐ 356 Điều 17.3(d)). **Không có miễn trừ cho doanh nghiệp nhỏ** (Luật Điều 38.2–3 không nhắc Điều 20) | |
| Đình chỉ | A05 có thể yêu cầu dừng chuyển vì an ninh quốc gia | Luật Điều 20.5; NĐ 356 Điều 17.2 |
| Chế tài | Không lập/nộp/hoàn thiện/cập nhật TIA: 30–50 triệu (NĐ 330 Điều 56.1); không có hợp đồng chuyển, không đồng ý/thông báo việc chuyển, bảo mật không đủ: 50–100 triệu (56.2); gây lộ dữ liệu của 10.000–100.000 / 100.000–1 triệu / ≥ 1 triệu công dân: 1–2% / 2–3% / 3–5% doanh thu tại VN (56.3–4); trần chung 5% doanh thu năm trước cho vi phạm chuyển xuyên biên giới (Luật Điều 8; NĐ 330 Điều 7.4) | |

**Dữ liệu nhân viên.** Miễn trừ Điều 20.6(b) nói về "lưu trữ" trên đám mây. Gửi audio họp, ảnh KPI, câu hỏi
nhân viên tới AI nước ngoài là xử lý, không chỉ lưu ⇒ hồ sơ này **đưa vào TIA**. `[CẦN XÁC NHẬN]`.

**Biện pháp chung cho mọi luồng** (NĐ 356 Điều 7.2, 12.4): mã hóa khi truyền (TLS) và khi lưu; che
định danh bằng `@dili-group/privacy` `maskForAI` trước AI (không làm dữ liệu thành ẩn danh — README gói);
đồng ý `cross_border_transfer` + `ai_processing` (+ `health_data`) trong sổ đồng ý; DPA với nhà cung cấp;
chỉ dùng gói trả phí/không huấn luyện.

## 1. Đánh giá theo nhà cung cấp

Ngày kiểm tra điều khoản: 2026-11-19. Điều khoản có thể thay đổi — kiểm tra lại khi cập nhật hồ sơ 06 tháng.

### 1.1 Anthropic (Claude API)

| Mục | Nội dung |
|---|---|
| App, luồng | dilim-office-os (trợ lý, coach, phân tích họp — prompt đã `maskForAI`); dilim-linh-ai-os (LLM mặc định; transcript tư vấn **có tên**, chấm CV); dilim-disc (trợ lý trợ giúp — chưa có khóa) |
| Dữ liệu | Văn bản nội bộ đã che; transcript sức khỏe (linh-ai-os, **không che tên**); CV ứng viên |
| Nơi xử lý/lưu | Xử lý: `inference_geo` mặc định "global", tùy chọn "us"; lưu khi nghỉ chỉ ở **Hoa Kỳ** ([data residency](https://platform.claude.com/docs/en/manage-claude/data-residency)) |
| Lưu, huấn luyện | Không huấn luyện trên dữ liệu API ([Commercial Terms §B](https://www.anthropic.com/legal/commercial-terms)); xóa trong 30 ngày, ZDR theo thỏa thuận; nội dung bị gắn cờ vi phạm có thể lưu tới 2 năm ([API data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)) |
| DPA | [DPA](https://www.anthropic.com/legal/data-processing-addendum) tự động thuộc Commercial Terms; [bên xử lý phụ](https://www.anthropic.com/subprocessors) |
| Rủi ro | Trung bình; cao ở linh-ai-os do gửi sức khỏe kèm tên |
| Biện pháp | Che tên ở linh-ai-os; đồng ý `health_data`; cân nhắc yêu cầu ZDR |

### 1.2 Google — Gemini API

| Mục | Nội dung |
|---|---|
| App, luồng | dilim-crm (≈15 tính năng AI qua endpoint tương thích OpenAI; **`healthIssues`, `familyInfo`, ghi chú gửi nguyên văn**); dilim-office-os (**audio họp thô** để chép lời, Gemini Live, ảnh KPI, prompt đã che); dilim-agent-os (đọc ảnh/tệp — tắt mặc định, đồng ý từng người); dilim-linh-ai-os |
| Dữ liệu | D2/D3 khách (sức khỏe), giọng nói và nội dung họp, ảnh |
| Nơi xử lý/lưu | Gemini Developer API không có tùy chọn ghim region; Google xử lý ở bất kỳ cơ sở nào ([processor terms](https://business.safety.google/processorterms/)). Vertex AI cho phép endpoint khu vực, có `asia-southeast1` cho một số model ([Vertex data residency](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/data-residency)) |
| Lưu, huấn luyện | **Gói miễn phí**: dùng prompt để cải thiện sản phẩm, người duyệt có thể đọc, Google yêu cầu không gửi dữ liệu cá nhân. **Gói trả phí** (dự án Cloud có billing): không dùng để cải thiện ([Gemini API terms](https://aistudio.google.com/docs/terms)). Lưu 55 ngày để giám sát lạm dụng ([usage policies](https://aistudio.google.com/docs/usage-policies)); log developer mặc định bật cho dự án tạo từ 26/10/2026, giữ 55 ngày ([logs policy](https://aistudio.google.com/docs/logs-policy)); không có ZDR, Google hướng sang Vertex AI ([ZDR](https://aistudio.google.com/docs/zdr)) |
| DPA | Processor terms (áp dụng khi chấp nhận); Vertex AI theo [Cloud DPA](https://cloud.google.com/terms/data-processing-addendum) |
| Rủi ro | **Cao**: sức khỏe không che; audio không che được; chưa biết đang dùng gói nào |
| Biện pháp | **Chủ sở hữu xác nhận** mọi khóa Gemini thuộc dự án có billing; tắt developer logs; cân nhắc Vertex AI `asia-southeast1` + cấu hình ZDR; che hoặc bỏ trường sức khỏe khỏi prompt CRM |

### 1.3 DeepSeek

| Mục | Nội dung |
|---|---|
| App, luồng | dilim-agent-os — **LLM chính ở prd** (`deepseek-v4-flash`, `llm/deepseek-llm.adapter.ts`) |
| Dữ liệu | Câu hỏi đã `redactPII` (còn tên, địa chỉ, nội dung sức khỏe), lịch sử hội thoại, đoạn tri thức |
| Nơi xử lý/lưu | **Cộng hòa Nhân dân Trung Hoa** ([privacy policy](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html)); điều khoản nền tảng theo luật Trung Quốc ([Open Platform ToS](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html)) |
| Lưu, huấn luyện | Chính sách nêu dùng dữ liệu đầu vào để huấn luyện và cho quyền từ chối; lưu "khi còn tài khoản". Chưa xác minh được điều khoản riêng cho API — **UNVERIFIED** |
| DPA | Không tìm thấy DPA |
| Rủi ro | **Cao**: không DPA, có thể huấn luyện, pháp luật nước nhận khác biệt lớn |
| Biện pháp | Đề xuất: không gửi dữ liệu khách/sức khỏe tới DeepSeek; chuyển LLM chính sang nhà cung cấp có DPA và cam kết không huấn luyện, hoặc chỉ dùng DeepSeek cho nội dung không có DLCN. `[CẦN XÁC NHẬN]` có được tiếp tục dùng không |

### 1.4 Voyage AI (MongoDB)

| Mục | Nội dung |
|---|---|
| App, luồng | dilim-agent-os — embedding câu hỏi (đã che) và đoạn tri thức (`embedding/voyage.ts`) |
| Nơi xử lý/lưu | Không ghim region; có thể xử lý tại Hoa Kỳ; bên xử lý phụ AWS, Google, Baseten ([DPA](https://www.voyageai.com/dpa)) |
| Lưu, huấn luyện | **Mặc định được dùng để huấn luyện** ([ToS §3](https://www.voyageai.com/tos)); tắt bằng Dashboard › Organization › Terms of Service (cần phương thức thanh toán, chỉ áp dụng dữ liệu gửi sau khi tắt); sau khi tắt: xóa ngay ([FAQ](https://docs.voyageai.com/docs/faq)) |
| DPA | Tự động thuộc ToS §6 |
| Rủi ro | Trung bình — tới khi xác nhận đã opt-out |
| Biện pháp | **Chủ sở hữu bật opt-out ngay** và lưu ảnh chụp màn hình làm bằng chứng; ghi ngày opt-out vào hồ sơ |

### 1.5 OpenAI

| Mục | Nội dung |
|---|---|
| App, luồng | dilim-linh-ai-os — LLM thay thế, chấm CV, **chép lời ghi âm tư vấn** |
| Lưu, huấn luyện | Không huấn luyện trên dữ liệu API trừ khi opt-in; log giám sát lạm dụng tới 30 ngày; ZDR cần OpenAI duyệt ([your data](https://developers.openai.com/api/docs/guides/your-data)) |
| Nơi xử lý | Có tùy chọn data residency (chưa rà chi tiết) |
| DPA | Chưa rà — hành động |
| Rủi ro | Cao (audio sức khỏe) |
| Biện pháp | Đồng ý ghi âm + `health_data`; ký DPA; xóa audio sau chép lời |

### 1.6 ElevenLabs (Scribe), AssemblyAI

| Mục | Nội dung |
|---|---|
| App, luồng | ElevenLabs: linh-ai-os chép lời tư vấn. AssemblyAI: office-os chép lời họp (tùy chọn) |
| Dữ liệu | **Audio thô** (giọng nói, nội dung sức khỏe/họp) — không che được |
| Điều khoản | **Chưa rà** (region, lưu, huấn luyện, DPA) — hành động bắt buộc trước khi nộp |
| Rủi ro | Cao |

### 1.7 Cloudflare (Pages, Workers, Workers AI, D1, R2, Email, Turnstile, Access)

| Mục | Nội dung |
|---|---|
| App, luồng | Mọi app: frontend, mini-apps (D1 + R2 chứa CCCD, ngân hàng, sức khỏe), tệp CRM/Office (R2), backup DB (R2 `dili-pg-backups`), Workers AI (embedding dự phòng, LLM Office), email |
| Nơi xử lý/lưu | Mạng biên toàn cầu; R2 có jurisdiction `eu`/`us`/`fedramp` (cố định khi tạo bucket) và gợi ý vị trí `apac` (không bảo đảm) ([R2 data location](https://developers.cloudflare.com/r2/reference/data-location/)); DiLiM **không đặt jurisdiction/gợi ý** nào. Data Localization Suite chỉ có ở gói Enterprise |
| Lưu, huấn luyện | Workers AI không dùng dữ liệu để huấn luyện và không lưu ngoài thời gian xử lý ([Workers AI privacy](https://developers.cloudflare.com/workers-ai/platform/privacy/)) |
| DPA | [Customer DPA](https://www.cloudflare.com/cloudflare-customer-dpa/) tự động thuộc Self-Serve Subscription Agreement; phạm vi ghi cho dữ liệu châu Âu/CCPA, không nhắc VN |
| Rủi ro | Trung bình — chứa nhiều D3, backup chưa mã hóa |
| Biện pháp | Mã hóa backup; URL ký có hạn; kiểm tra quyền công khai bucket CRM |

### 1.8 DigitalOcean (VPS, Managed PostgreSQL)

| Mục | Nội dung |
|---|---|
| App, luồng | CRM, Office OS, Agent OS, DISC, SSO, linh-ai-os — DB chính và máy chủ ứng dụng |
| Nơi xử lý/lưu | VPS `vps-ai` ở `sgp1` (Singapore) theo tài liệu dilim-agent-os; `vps-office` cùng VPC nên rất có thể `sgp1`. **Region của các cluster DB `crm`, `office`, `disc`, `dili` và VPS khác: chưa xác định** ⇒ hành động chủ sở hữu (DO console › Databases). DO có quyền chuyển dữ liệu sang region khác trừ khi thỏa thuận bằng văn bản ([ToS §4.7](https://www.digitalocean.com/legal/terms-of-service-agreement)); bên xử lý phụ AWS (Hoa Kỳ) cho sao lưu hạ tầng ([subprocessors](https://www.digitalocean.com/trust/subprocessors)) — nơi lưu bản sao lưu DB managed **UNVERIFIED** |
| Lưu, huấn luyện | Chỉ dùng nội dung để cung cấp dịch vụ; không có điều khoản huấn luyện AI |
| DPA | [DPA](https://www.digitalocean.com/legal/data-processing-agreement) tự động thuộc ToS |
| Rủi ro | Trung bình |
| Biện pháp | Xác nhận region; ghi vào sơ đồ; mã hóa trường D3 |

### 1.9 Google Workspace / Drive, Google OAuth, Google Sheets (Apps Script)

| Mục | Nội dung |
|---|---|
| App, luồng | Agent OS nạp tri thức từ Drive; Office/CRM kiểm kê tệp; linh-ai-os lưu ghi âm tư vấn + backup video trên Drive; mini-apps đẩy dữ liệu form (có CCCD) sang Google Sheets; đăng nhập Google OAuth |
| Điều khoản | Workspace dùng [Cloud DPA](https://cloud.google.com/terms/data-processing-addendum), super admin chấp nhận tại Admin console › Account › Legal and compliance ([hướng dẫn](https://support.google.com/a/answer/2888485)); **tài khoản Gmail cá nhân không có DPA** |
| Hành động | Chủ sở hữu xác nhận Drive/Sheets thuộc Workspace của công ty và đã chấp nhận DPA; chuyển ghi âm khỏi Drive cá nhân |

### 1.10 Meta (Facebook CAPI, Custom Audiences, Lead Ads)

| Mục | Nội dung |
|---|---|
| App, luồng | CRM (SĐT băm, sự kiện mua, fbp/fbc), linh-ai-os (CAPI cho lead tim mạch) |
| Rủi ro | SĐT băm vẫn là DLCN; sự kiện gắn với lead tim mạch có thể suy ra sức khỏe; quảng cáo theo hành vi cần đồng ý (Luật Điều 28.8) `[CẦN XÁC NHẬN]` mức đồng ý. CRM đã có cổng chặn thuật ngữ sức khỏe (`docs/meta-capi.md`) |
| Điều khoản | Chưa rà Meta Business Tools Terms/Data Processing Terms — hành động |
| Biện pháp | Chỉ gửi khi có đồng ý `marketing` + `cross_border_transfer`; không gửi sự kiện từ luồng sức khỏe |

### 1.11 Các bên khác

| Bên | Luồng | Trạng thái |
|---|---|---|
| Resend | Email thông báo Agent OS, dự phòng email mini-apps, báo cáo backup | Chưa rà DPA — hành động |
| Sentry | Lỗi CRM, Office (`sendDefaultPii:false`, `beforeSend`) | Chưa rà DPA/region — hành động |
| OpenRouter, Ollama | Adapter thay thế ở Agent OS (không bật prd) | Ghi chú: bật OpenRouter = thêm bên nhận ⇒ cập nhật TIA |
| ipapi / ipqualityscore | IP chấm công Office | Chưa rà — hành động |
| Forge (storage + LLM) | DISC lưu PDF, LLM chưa cấu hình prd | Nhà cung cấp và region **chưa xác định** — hành động |
| Doppler | Secret (không phải DLCN) | [DPA](https://www.doppler.com/legal/dpa) tự động; ghi để đầy đủ |
| GitHub | Mã nguồn (không có DLCN theo quy tắc) | [GitHub DPA](https://github.com/customer-terms/github-data-protection-agreement) áp dụng gói Team/Enterprise; gói Free **UNVERIFIED** |
| Zalo (VNG) | Kênh Zalo Agent OS, linh-ai-os bot, ZNS qua Portal | Pháp nhân VN; nơi lưu **không công bố** ([điều khoản](https://zalo.vn/dieukhoan/)); không có DPA cho nhà phát triển. Nếu dữ liệu lưu tại VN thì không phải chuyển xuyên biên giới `[CẦN XÁC NHẬN]`. `zca-js` vi phạm Điều 4.4, 4.7 điều khoản Zalo — xem `processors-dpa.md` |
| Pancake | Hộp thư Fanpage CRM | Pháp nhân, region chưa xác định — hành động |

## 2. Nội dung báo cáo Mẫu số 09 (NĐ 356 Điều 18.3) — ánh xạ

| Nội dung bắt buộc | Nguồn trong bộ hồ sơ |
|---|---|
| Thông tin bên chuyển, bên nhận, đầu mối DPO hai bên | `dpia.md` §1–2; `processors-dpa.md` |
| Mục đích, loại dữ liệu, sơ đồ luồng | `ropa.md`; `dpia.md` §3 |
| Đồng ý, thời hạn lưu | `privacy-notice.md`; `retention-schedule.md` |
| Biện pháp bảo mật sau khi chuyển; sơ đồ hệ thống bên nhận | §1 từng nhà cung cấp; tài liệu bảo mật của nhà cung cấp (đính kèm) |
| Chuyển tiếp cho bên thứ ba (bên xử lý phụ) | Link danh sách bên xử lý phụ ở §1 |
| Kết quả tự đánh giá; mức bảo vệ của nước nhận; rủi ro và giảm thiểu | §0, §1, `dpia.md` §7 |

## 3. Hành động chủ sở hữu trước khi nộp

1. Xác nhận region mọi cluster DB và VPS DigitalOcean; nơi lưu backup DB managed.
2. Xác nhận khóa Gemini thuộc dự án có billing; tắt developer logs.
3. Bật opt-out huấn luyện Voyage AI; lưu bằng chứng.
4. Quyết định về DeepSeek.
5. Rà điều khoản ElevenLabs, AssemblyAI, OpenAI DPA, Meta, Resend, Sentry, Pancake, ipapi/ipqualityscore, Forge.
6. Xác nhận Google Drive/Sheets thuộc Workspace có DPA.
7. Đếm số chủ thể (cho Mẫu 09/10 và ngưỡng chế tài Điều 56.3).
