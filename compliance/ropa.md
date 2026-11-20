> **BẢN SOẠN SẴN — không qua luật sư** (chủ sở hữu quyết định 2026-11-20). Chưa có giá trị pháp lý cho tới khi ký. Điền các ô `[…]`, tự đối chiếu Công báo và xử lý các điểm `[CẦN XÁC NHẬN]` trước khi ký, nộp hoặc công bố. Bản Word/PDF: thư mục `export/` (README §6).

# Danh mục hoạt động xử lý dữ liệu cá nhân (RoPA)

Nguồn sự kiện: khảo sát chỉ-đọc mã nguồn, schema, migration và tài liệu của các repo DiLiM ngày 2026-11-19
(không mở `.env`, secret hay dữ liệu thật). Danh mục này là đầu vào cho mục 3.c của báo cáo DPIA (Mẫu số 10,
NĐ 356/2025 Điều 19.3) và TIA (Mẫu số 09, Điều 18.3). Cập nhật mỗi khi thêm app, bảng chứa DLCN, mục đích
hoặc nhà cung cấp — hồ sơ đã nộp phải cập nhật định kỳ 06 tháng / trong 10 ngày (Luật 91/2025 Điều 22;
NĐ 356 Điều 20).

## 0. Bên kiểm soát và quy ước

| Mục | Nội dung |
|---|---|
| Bên kiểm soát dữ liệu | Công ty cổ phần DiLi Supplement, MST 0317563019, địa chỉ 50 đường số T21, Khu The Manhattan Glory — Dự án Khu dân cư và công viên Phước Thiện, Phường Long Bình, Thành phố Thủ Đức, Thành phố Hồ Chí Minh, Việt Nam — **chủ sở hữu xác nhận** pháp nhân nào là bên kiểm soát cho từng app (một hay nhiều công ty trong nhóm). `[CẦN XÁC NHẬN]` quan hệ giữa các pháp nhân (bên kiểm soát chung hay bên xử lý cho nhau). |
| Đầu mối bảo vệ DLCN | Xem `dpo-appointment.md` — `[HỌ TÊN]`, `[EMAIL]` |
| Mã mục đích | Danh mục đóng `PURPOSES` trong `spec/privacy-api.md` §5.1: `customer_care`, `marketing`, `ai_processing`, `cross_border_transfer`, `health_data`, `employment`, `meeting_recording`. Hoạt động không có mã phù hợp ghi `—` kèm mô tả (đề xuất bổ sung mã ở mục 9). |
| Lớp dữ liệu | `DATA_CLASSES` của `@dili-group/privacy`: **D2** DLCN của chính chủ thể · **D3** nhạy cảm (sức khỏe, CCCD, ngân hàng, lương, sinh trắc học). D3 nội bộ rộng hơn danh mục pháp lý NĐ 356 Điều 4.1 (xem `sensitive-data-inventory.md` §1). |
| Cơ sở pháp lý | **ĐY** đồng ý (Luật Điều 9, 11.1) · **ĐY-NC** đồng ý có thông báo là dữ liệu nhạy cảm (NĐ 356 Điều 6.4; với sức khỏe Luật Điều 26.1(a)) · **HĐ** thực hiện thỏa thuận/hợp đồng với chủ thể (Luật Điều 19.1(d)) · **LK** luật khác quy định (Điều 19.1(đ)) kèm luật chuyên ngành. Luật **không có** căn cứ "lợi ích hợp pháp" độc lập. `[CẦN XÁC NHẬN]` việc dùng HĐ/LK cho từng dòng. |
| Ra nước ngoài | **Có** khi dữ liệu được lưu hoặc xử lý trên hạ tầng/nền tảng ngoài Việt Nam (Luật Điều 20.1(c); NĐ 356 Điều 17.1(a) — lưu trên đám mây của nhà cung cấp nước ngoài). Toàn bộ hạ tầng hiện tại ở nước ngoài (DigitalOcean, Cloudflare), nên mọi dòng đều **Có**; cột ghi bên nhận chính. |
| Thời hạn lưu | Mã `R..` trong `retention-schedule.md` (đề xuất). |

Hạ tầng chung: DigitalOcean (VPS + Managed PostgreSQL; VPS `vps-ai` ở `sgp1` Singapore theo
dilim-agent-os `docs/06`; **region của các cluster DB `crm`, `office`, `disc` chưa xác định** — việc của
chủ sở hữu), Cloudflare (Pages, Workers, D1, R2, Email, Turnstile, Access), Doppler (secret), GitHub
(mã nguồn, CI, GHCR). Sao lưu: worker `backup-restore` (dilim-mini-apps) dump hằng đêm các DB `dili` (Portal, cluster
`dili` — region chưa xác định), `crm`, `office`, `ai`, `disc`, `studio`, `profit` vào R2 `dili-pg-backups`; **chưa bật mã hóa và chưa bật xóa bản cũ**.

## 1. dilim-crm — CRM bán hàng và chăm sóc khách

| ID | Hoạt động | Mục đích | Dữ liệu (bảng chính) | Lớp | Chủ thể | Bên nhận | Ra NN | Lưu | Cơ sở |
|---|---|---|---|---|---|---|---|---|---|
| CRM-01 | Quản lý hồ sơ khách, đơn hàng, chăm sóc sau bán | `customer_care` | Họ tên, SĐT, email, tuổi, giới tính, địa chỉ, ngày sinh, Facebook/Zalo, người thân (`customers`, `crm_orders.customer_snapshot`, `portal_orders`) | D2 | Khách hàng, người thân khách | DO Managed PG (cluster `crm`), Portal (đơn, ZNS) | Có | R01, R04 | HĐ (mua hàng); ĐY cho phần ngoài đơn hàng |
| CRM-02 | Ghi nhận tình trạng sức khỏe, tài liệu sức khỏe, ghi chú sức khỏe, câu hỏi chuyển "bác sĩ" | `health_data`, `customer_care` | `customers.healthIssues`, `healthInfo`, `healthDocUrl` (tệp trên R2), `customer_notes` (type `health`), tự do trong `care_logs`, `messages`, `chatbot_questions` | **D3** | Khách hàng | DO PG, Cloudflare R2 (bucket theo Doppler, có `R2_PUBLIC_URL`) | Có | R02 | ĐY-NC (Luật Điều 26.1(a)) — **chưa thu** |
| CRM-03 | Gợi ý chăm sóc, phân tích DISC khách, hỏi đáp phiên, trợ lý, đọc nhanh đơn bằng AI | `ai_processing`, `cross_border_transfer` | Prompt gồm dữ liệu CRM-01/02 (đã che định danh bằng `PiiMaskSession`; **`healthIssues`, `familyInfo`, ghi chú tự do gửi nguyên văn**) | D2/**D3** | Khách hàng | Google (Gemini qua endpoint tương thích OpenAI) | Có | Theo nhà cung cấp (`tia.md`) | ĐY + ĐY-NC — **chưa thu** |
| CRM-04 | Quảng cáo, đo chuyển đổi, tệp đối tượng | `marketing` | SĐT băm, fbp/fbc, sự kiện mua (`modules/commerce/meta-capi`, `meta-audiences`), Lead Ads | D2 | Khách hàng, khách tiềm năng | Meta (Facebook) | Có | R19 | ĐY (Luật Điều 28.3, 28.8) — hiện chỉ có opt-out; `[CẦN XÁC NHẬN]` SĐT băm gửi Meta là quảng cáo theo hành vi |
| CRM-05 | Hộp thư Fanpage, tin nhắn Zalo của sale với khách | `customer_care` | Nội dung hội thoại, tên hiển thị, ID Facebook/Zalo | D2 (có thể D3 trong nội dung) | Khách hàng | Pancake, DiLiM Agent OS (Zalo) | Có | R03, R07 | ĐY (khách chủ động nhắn: `[CẦN XÁC NHẬN]`) |
| CRM-06 | Hoa hồng, doanh số nhân viên/đại lý | `employment` | `commission_lines`, `commission_runs`, `sales_revenue_entries` | D3 (lương) | Nhân viên sale, đại lý | DiLiM Office OS | Có | R16 | HĐ; LK (Luật Kế toán) |
| CRM-07 | Ủy quyền dùng tài khoản Zalo cá nhân của sale | — (đề xuất `account_delegation`) | Ảnh chữ ký, PDF, IP, user agent (`zalo_account_consents`) | D2 | Nhân viên sale | DO PG, Agent OS | Có | R26 | ĐY (đã có văn bản ký) |
| CRM-08 | Tài khoản, phiên, thiết bị, nhật ký bảo mật | — (vận hành) | `users`, `user_sessions`, `known_devices`, `security_audit_events`, `audit_logs` (IP, UA) | D2 | Nhân viên | DO PG, Sentry (đã lọc PII), Google OAuth | Có | R08, R18 | HĐ (HĐLĐ) |
| CRM-09 | Nhật ký webhook | — (vận hành) | `webhook_logs` lưu **nguyên body** request/response (chứa dữ liệu khách) | D2/D3 | Khách hàng | DO PG | Có | R08 | — (cần giảm thiểu) |

## 2. dilim-mini-apps — biểu mẫu công khai trên Cloudflare Workers

| ID | Hoạt động | Mục đích | Dữ liệu (D1/R2) | Lớp | Chủ thể | Bên nhận | Ra NN | Lưu | Cơ sở |
|---|---|---|---|---|---|---|---|---|---|
| MINI-01 | Phản hồi/khiếu nại của khách | `customer_care` | Tên, SĐT, mã đơn, nội dung tự do (**có thể có sức khỏe**), tối đa 5 ảnh, IP băm (`dilim-customer-responses` + R2 `…-uploads`) | D2/**D3** | Khách hàng | Cloudflare D1/R2, Google Apps Script/Sheets, Agent OS (tin Zalo nội bộ: tên, SĐT, nội dung), Cloudflare Email/Resend | Có | R05 | ĐY (+ĐY-NC nếu có sức khỏe) — **chưa thu** |
| MINI-02 | Đăng ký cộng tác viên/sale | — (đề xuất `partner_onboarding`) | Tên, email, SĐT, **số CCCD**, ảnh chữ ký tay, PDF đã ký, UA (`dilim-sale-registration` + R2) | D2/D3 | Người đăng ký | Cloudflare, Google Sheets, email | Có | R15 | HĐ; ĐY |
| MINI-03 | Hợp đồng đại lý | — (đề xuất `partner_onboarding`) | **Số và ảnh 2 mặt CCCD**, ngày sinh, giới tính, địa chỉ, MST, **tài khoản ngân hàng**, DOCX đã ký (`dealer-registration` + R2 `dealer-contracts`) | **D3** | Đại lý | Cloudflare, email (BCC nội bộ), Portal | Có | R15 | HĐ; ĐY-NC cho ảnh CCCD (NĐ 356 Điều 4.1(i)) |
| MINI-04 | Hợp đồng lao động điện tử | `employment` | CCCD, ngày sinh, địa chỉ, MST, số BHXH, **ngân hàng, lương/KPI** (`dilim-contract` + R2) | **D3** | Nhân viên | Cloudflare | Có | R11, R12 | HĐ (HĐLĐ); LK |

## 3. dilim-office-os — nhân sự, lương, chấm công, KPI, họp AI

| ID | Hoạt động | Mục đích | Dữ liệu (`packages/db/src/schema`) | Lớp | Chủ thể | Bên nhận | Ra NN | Lưu | Cơ sở |
|---|---|---|---|---|---|---|---|---|---|
| OFF-01 | Hồ sơ nhân sự | `employment` | `employee_profiles`, `employee_registrations`: CCCD (số, ngày/nơi cấp), MST, BHXH, liên hệ khẩn cấp, Zalo UID, cột `extra` (jsonb tùy ý); `employee_documents` (tệp R2 `dilim-documents`) | D2/D3 | Nhân viên, người liên hệ khẩn cấp | DO PG (cluster `office`), R2 | Có | R11, R12 | HĐ; LK (BLLĐ, BHXH, thuế) |
| OFF-02 | Lương, phiếu lương, chi trả, hoa hồng, người phụ thuộc | `employment` | `payroll_*`, `payslips`, `payroll_payment_items` (ngân hàng), `payroll_employee_dependents` (CCCD, MST người phụ thuộc), `sales_comp_*`, `external_commission_*` | **D3** | Nhân viên, người phụ thuộc | DO PG, Agent OS (gửi phiếu lương qua Zalo), Cloudflare Email | Có | R16 | HĐ; LK (Luật Kế toán, thuế TNCN) |
| OFF-03 | Nghỉ phép, tai nạn lao động, chế độ BHXH | `employment` | `leave_requests.reason` (loại `sick`, tự do), `employee_profiles.occupational_accident`, `social_insurance_benefits` | **D3** (sức khỏe) | Nhân viên | DO PG | Có | R11, R12 | LK (BLLĐ, Luật BHXH); đề xuất thêm ĐY-NC cho lý do nghỉ ốm tự do `[CẦN XÁC NHẬN]` |
| OFF-04 | Chấm công bằng khuôn mặt, GPS, IP | `employment` | `employee_face_profiles.descriptor_encrypted` (AES-256-GCM), ảnh selfie (R2), điểm khớp, GPS `attendance_events`, IP, `attendance_ip_risk_checks` | **D3** (sinh trắc học, vị trí — NĐ 356 Điều 4.1(đ),(h)) | Nhân viên | DO PG, R2, ipapi/ipqualityscore (IP), camera Imou | Có | R14 | ĐY-NC (Luật Điều 25.3(a), 31) — có đồng ý đăng ký khuôn mặt |
| OFF-05 | Ghi âm, chép lời, phân tích cuộc họp | `meeting_recording`, `ai_processing`, `cross_border_transfer` | Audio `meeting_media`, `meeting_audio_chunks` (R2), `meeting_transcripts`, `…_segments`; không lưu voiceprint | D2 (có thể D3 theo nội dung) | Nhân viên, khách mời họp | **Audio thô** → Google Gemini (transcribe/Live), AssemblyAI (tùy chọn); transcript (đã che) → Gemini/Anthropic/Workers AI | Có | R09 | ĐY (đã lưu `recording_notice`, `consent_status` theo người tham gia) |
| OFF-06 | Trợ lý AI, coach, KPI bằng chứng hình ảnh | `ai_processing`, `cross_border_transfer` | Prompt đã `maskForAI` (fail-closed); **ảnh bằng chứng KPI gửi không che** (`kpi-evidence-vision.service.ts`); `ai_assistant_queries` | D2 | Nhân viên | Gemini, Anthropic, Cloudflare Workers AI | Có | R06 | ĐY `[CẦN XÁC NHẬN]` (HĐ có đủ không) |
| OFF-07 | Tuyển dụng | `employment` | Ứng viên, phỏng vấn, kết quả DISC (`recruitment.ts`), email ứng viên | D2 | Ứng viên | DO PG, DISC, Cloudflare Email | Có | R13 | ĐY (Luật Điều 25.1) |
| OFF-08 | Cuộc gọi bán hàng | `customer_care` | `sales_calls` | D2 | Khách hàng, nhân viên | DO PG | Có | R03 | `[CẦN XÁC NHẬN]` |
| OFF-09 | Tài khoản, phiên, nhật ký kiểm toán | — (vận hành) | `users.password_hash` (argon2id), `user_sessions`, `audit_logs` | D2 | Nhân viên | DO PG, Sentry (`sendDefaultPii:false`) | Có | R08, R18 | HĐ |

## 4. dilim-agent-os — DiLiM AI Platform (hỏi đáp tri thức, kênh Zalo)

| ID | Hoạt động | Mục đích | Dữ liệu (`platform/migrations`) | Lớp | Chủ thể | Bên nhận | Ra NN | Lưu | Cơ sở |
|---|---|---|---|---|---|---|---|---|---|
| AGT-01 | Hỏi đáp tri thức (`POST /v1/ask`) cho app và nhân viên | `ai_processing`, `cross_border_transfer` | Câu hỏi **đã `redactPII`** (không che tên/địa chỉ), lịch sử, đoạn tri thức; `audit_ask_log` (append-only), `knowledge_unresolved_interactions` | D2 (câu hỏi sức khỏe có thể D3) | Nhân viên; khách gián tiếp | **DeepSeek** (LLM prd), Voyage AI (embedding câu hỏi), Cloudflare Workers AI (dự phòng), OpenRouter/Ollama (tùy chọn) | Có | R06 | ĐY `[CẦN XÁC NHẬN]` |
| AGT-02 | Kênh Zalo (DM, nhóm), bộ nhớ hội thoại | `customer_care`, `ai_processing` | `channel_inbox` (văn bản đã che + Zalo UID, xóa sau 24 h), `channel_conversations`, `conversation_threads` (180 ngày), `channel_bindings`, phiên Zalo trong volume Docker | D2 | Nhân viên; khách/đại lý trong nhóm được ủy quyền | Zalo (VNG) qua `zca-js`, DeepSeek | Có | R07 | ĐY |
| AGT-03 | Tài khoản Zalo cá nhân của sale (P3) | `customer_care` | `zalo_accounts` (UID, tên, avatar), `zalo_account_messages` (**SĐT khách băm sha256**), `zalo_phone_uid_memo`, `zalo_directory_people` | D2 | Nhân viên sale, khách của sale | Zalo, CRM | Có | R07 | ĐY (sale đã ký — CRM-07); khách: `[CẦN XÁC NHẬN]` |
| AGT-04 | Đọc ảnh/tệp đính kèm bằng AI | `ai_processing`, `cross_border_transfer` | `attachments` (mã hóa AES-GCM, TTL ≤ 24 h), `attachment_external_consents`, `…_reads` | D2/D3 (nội dung ảnh) | Người gửi | Google Gemini — **tắt mặc định**, cần đồng ý từng người (`/accept-handle-image`) | Có | R24 | ĐY (đã có cơ chế) |
| AGT-05 | Đồ thị định danh, liên kết tài khoản Office/CRM/DISC | — (vận hành) | `persons`, `linked_identities`, `application_accounts`, `identity_links`, `identity_events` (CHECK chặn SĐT/email trong `subject_ref`) | D2 | Nhân viên | DO PG (DB `ai` trên cluster `office`) | Có | R25 | HĐ |
| AGT-06 | Thông báo, sự kiện từ các app | `customer_care`, `employment` | `notify_*`, `notify_web_inbox` (90 ngày), `event_log`, `event_inbox` (payload sự kiện, gồm phiếu lương, phản hồi khách) | D2/D3 | Nhân viên, khách | Zalo, Resend (email) | Có | R07, R08 | HĐ |
| AGT-07 | Nạp tri thức từ Google Drive | — | Tài liệu nội bộ (Markdown trên R2); có thể lẫn DLCN nếu tài liệu chứa | D1 (mục tiêu) | — | Google Drive, Cloudflare R2, Voyage AI | Có | — | — (cần quy tắc: không nạp tài liệu chứa DLCN) |

## 5. dilim-linh-ai-os — Brain, bot Zalo, LMS THCN, tuyển dụng, quảng cáo

| ID | Hoạt động | Mục đích | Dữ liệu | Lớp | Chủ thể | Bên nhận | Ra NN | Lưu | Cơ sở |
|---|---|---|---|---|---|---|---|---|---|
| LINH-01 | Ghi âm, chép lời buổi tư vấn khách | `health_data`, `ai_processing`, `cross_border_transfer` | `ghi_am.ban_ghi` (mã gọi là "BỆNH ÁN"), `transcripts`, thư mục ghi âm Google Drive | **D3** | Khách hàng | ElevenLabs Scribe, OpenAI STT, Anthropic/OpenAI/Gemini (`scripts/rut_bai_hoc_sale.py` gửi **kèm tên**), Google Drive | Có | R10 | ĐY-NC — **chưa thu** |
| LINH-02 | Khách tiềm năng tim mạch, tư vấn | `marketing`, `health_data` | `timmach_lead` (tên, SĐT, `quiz` jsonb, fbp/fbc), `timmach_do`, `thcnpro_tu_van.van_de` | **D3** | Khách tiềm năng | Facebook CAPI, LLM | Có | R19 | ĐY-NC — **chưa thu** |
| LINH-03 | Quảng cáo, khách hàng tiềm năng, cuộc gọi | `marketing` | `ads_leads`, `ads_call_logs`, `fb_psid_phone`, `hoi_thoai_nguoi_that` | D2 | Khách tiềm năng | Meta, Zalo (`zca-js`) | Có | R19 | ĐY (Luật Điều 28) `[CẦN XÁC NHẬN]` mức đồng ý cho quảng cáo theo hành vi |
| LINH-04 | Học viên LMS THCN | — (đề xuất `education`) | `hv_nguoi` (ngày sinh, giới tính, quê, SĐT, email), Supabase `profiles`, `legacy_password_hashes`, `coaching_reports`, `disc_results`, `lesson_recordings` | D2 | Học viên (`[CẦN XÁC NHẬN]` có trẻ em không — Luật Điều 24) | Supabase tự host trên VPS, SMTP | Có | R20 | HĐ |
| LINH-05 | Tuyển dụng, chấm CV bằng AI | `employment`, `ai_processing` | `ung_vien_*`, `pv_bien_ban`, `hr_zalo_tin`, `ho_so_da_xoa` (**bản sao đầy đủ hồ sơ đã "xóa"**) | D2 | Ứng viên | Anthropic/OpenAI (`apps/recruitment/ai_engine.py`) | Có | R13 | ĐY (Luật Điều 25.1) |
| LINH-06 | Chi hoa hồng affiliate | `employment` | `hoa_hong_chi` (tài khoản ngân hàng, chủ TK) | **D3** | Cộng tác viên | — | Có (hosting) | R16 | HĐ; LK |

Lưu trữ: PostgreSQL tự host trong Docker trên VPS DigitalOcean (DB `linh_ai_studio`, `dilim_profit`; region
chưa xác nhận), R2, Google Drive. Che PII: chỉ regex `core/che_pii.py` (SĐT, email, token) — **chưa dùng
`dilim-privacy`**.

## 6. dilim-disc — trắc nghiệm DISC, LMS

| ID | Hoạt động | Mục đích | Dữ liệu (`drizzle/schema.ts`) | Lớp | Chủ thể | Bên nhận | Ra NN | Lưu | Cơ sở |
|---|---|---|---|---|---|---|---|---|---|
| DISC-01 | Bài DISC của ứng viên/nhân viên | `employment` | `assessments` (tên, email, SĐT, ngày sinh, giới tính, kinh nghiệm, vị trí, câu trả lời, điểm) | D2 | Ứng viên, nhân viên sale, học viên | DO PG (cluster `disc`), Forge storage (PDF), API đối tác (`X-API-Key`: LMS, CRM, n8n), Agent OS | Có | R13, R23 | ĐY (form công khai **chưa có** đồng ý) |
| DISC-02 | Ghi chú quan sát của quản lý | `employment`, `ai_processing` | `observationSessions.conversation` (tự do) | D2 | Nhân viên | Forge API (LLM — chưa cấu hình prd), `maskForAI` | Có | R23 | HĐ `[CẦN XÁC NHẬN]` |
| DISC-03 | Trợ lý trợ giúp | `ai_processing` | `helpQuestions` (liên hệ đã che) | D2 | Người dùng | Anthropic (khóa chưa đặt) | Có | R06 | ĐY |

## 7. dilim-sso — định danh tập trung (chưa triển khai)

| ID | Hoạt động | Mục đích | Dữ liệu (`prisma/schema.prisma`) | Lớp | Chủ thể | Bên nhận | Ra NN | Lưu | Cơ sở |
|---|---|---|---|---|---|---|---|---|---|
| SSO-01 | Đăng nhập một lần, MFA | — (vận hành) | `User` (username, email, SĐT, tên, avatar), hash argon2id, `MfaSecret` (mã hóa), `Session`, `RefreshToken`, `LoginHistory` (IP, UA), `AuditLog`, `Device` | D2 | Nhân viên, người dùng các app | DO PG (DB `dilim_sso` trên cluster `disc`), SMTP; dự kiến Google/Microsoft/Zalo | Có | R18 | HĐ |

## 8. Vận hành chung

| ID | Hoạt động | Dữ liệu | Bên nhận | Lưu |
|---|---|---|---|---|
| OPS-01 | Sao lưu DB hằng đêm + thử khôi phục | Toàn bộ DB liệt kê ở §0 (gồm D3) | Cloudflare R2 `dili-pg-backups`, khôi phục thử vào cluster `disc`; báo cáo qua Resend | R17 |
| OPS-02 | Quản lý secret | Chuỗi kết nối, khóa API (không phải DLCN, nhưng mở được DLCN) | Doppler | — |
| OPS-03 | Mã nguồn, CI/CD, image | Không chứa DLCN nếu tuân thủ quy tắc không commit dữ liệu | GitHub | — |

## 9. Khoảng trống phát hiện khi lập danh mục

1. **Chưa thu đồng ý** của khách cho bất kỳ mục đích nào (CRM, mini-app phản hồi, linh-ai-os, DISC form công khai); chỉ có opt-out quảng cáo — vi phạm Luật Điều 9, 11.1; NĐ 330 Điều 43.1, 48.
2. Dữ liệu **sức khỏe** gửi tới LLM nước ngoài **không che** (CRM-03, LINH-01) và chưa có đồng ý riêng.
3. DeepSeek (Trung Quốc) là LLM chính của Agent OS — xem `tia.md` §DeepSeek.
4. Cần thêm mã mục đích (`account_delegation`, `partner_onboarding`, `education`, `security_operations`) — bổ sung vào `PURPOSES` = phiên bản gói mới (spec §5.1).
5. Region DB cluster và R2 chưa xác định; sao lưu chưa mã hóa, không giới hạn thời gian.
