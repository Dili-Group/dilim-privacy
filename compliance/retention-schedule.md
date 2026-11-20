> **BẢN SOẠN SẴN — không qua luật sư** (chủ sở hữu quyết định 2026-11-20). Chưa có giá trị pháp lý cho tới khi ký. Điền các ô `[…]`, tự đối chiếu Công báo và xử lý các điểm `[CẦN XÁC NHẬN]` trước khi ký, nộp hoặc công bố. Bản Word/PDF: thư mục `export/` (README §6).

# Bảng thời hạn lưu trữ (issue #20)

## 0. Nguyên tắc và căn cứ

- DLCN chỉ lưu trong thời gian phù hợp mục đích (Luật 91/2025 Điều 3.3); xóa/hủy khi đã hoàn thành mục đích,
  hết thời hạn lưu theo luật, theo yêu cầu chủ thể, theo thỏa thuận (Điều 14.1); xóa bằng biện pháp an toàn,
  không khôi phục được, và yêu cầu bên xử lý cùng xóa (Điều 14.3).
- Người lao động: xóa dữ liệu ứng viên không trúng tuyển trừ khi có thỏa thuận khác (Điều 25.1(c)); lưu theo
  thời hạn luật định/thỏa thuận (25.2(b)); **xóa khi chấm dứt hợp đồng**, trừ khi có thỏa thuận hoặc luật khác
  quy định (25.2(c)).
- Quảng cáo theo hành vi: phải xác định thời hạn lưu và xóa khi không còn cần (Điều 28.8(b)).
- Kế toán: chứng từ dùng trực tiếp ghi sổ và lập báo cáo tài chính, sổ kế toán, báo cáo tài chính năm lưu
  **ít nhất 10 năm** (Luật Kế toán 88/2015/QH13 Điều 41.5(b)); tài liệu kế toán dùng cho quản lý, điều hành
  lưu ít nhất 05 năm (Điều 41.5(a)).
- Chế tài lưu quá thời gian cần thiết: 20–40 triệu (NĐ 330 Điều 39.1(c)); với người lao động 50–70 triệu
  (Điều 61.2).
- Yêu cầu xóa của chủ thể: phản hồi trong 02 ngày làm việc, hoàn thành trong 20 ngày (30 ngày nếu cần bên xử
  lý), gia hạn một lần tối đa 20 ngày (NĐ 356 Điều 5.4) — độc lập với bảng này.
- Hạn DSAR trong service (spec §6) tách theo loại, tính theo ngày lịch: `PRIVACY_DSAR_DUE_DAYS_LOOKUP` = **10**,
  `PRIVACY_DSAR_DUE_DAYS_EXPORT` = **10** (xem/cung cấp, NĐ 356 Điều 5.3), `PRIVACY_DSAR_DUE_DAYS_ERASE` = **20**
  (Điều 5.4). Service chưa có loại yêu cầu sửa (Điều 5.2, 15 ngày).

**Mọi thời hạn dưới đây là ĐỀ XUẤT.** Căn cứ ngoài Luật BVDLCN và Luật Kế toán (lao động, BHXH, thuế, bảo vệ
người tiêu dùng, thời hiệu khởi kiện) **chưa đối chiếu văn bản** ⇒ `[CẦN XÁC NHẬN]`.

**Cấu hình.** Theo spec §7, mỗi app đọc thời hạn từ config, không hard-code: `PRIVACY_RETENTION_ENABLED`
(mặc định `false`), `PRIVACY_RETENTION_DRY_RUN` (mặc định `true`) và một khóa số ngày cho mỗi loại:
`PRIVACY_RETENTION_<CATEGORY>_DAYS`. Khóa đã có trong app được giữ và ghi kèm. "Xóa" = `deleted`; "ẩn danh" =
`anonymized` (tên ⇒ `"Đã xóa"`, SĐT/email/địa chỉ/ghi chú tự do ⇒ `null`); "giữ" = `retained` kèm
`legal_basis` (spec §4).

## 1. Bảng thời hạn

| Mã | Loại dữ liệu | App (bảng) | Thời hạn đề xuất (mốc tính) | Căn cứ | Khi hết hạn | Khóa cấu hình |
|---|---|---|---|---|---|---|
| R01 | Hồ sơ khách hàng | crm (`customers`, `customer_notes` thường), linh-ai-os (`hv_nguoi` ngoài khóa học) | 24 tháng từ tương tác/đơn cuối | Luật Điều 3.3, 14.1(b) — đề xuất | Ẩn danh | `PRIVACY_RETENTION_CUSTOMER_PROFILE_DAYS=730` |
| R02 | **Sức khỏe khách** | crm (`healthIssues`, `healthInfo`, `healthDocUrl` + tệp R2, notes `health`, `chatbot_*`), mini-apps (nội dung phản hồi có sức khỏe) | 12 tháng từ tương tác cuối; **ngay khi rút đồng ý `health_data`** | Luật Điều 14.1(a)–(b); dữ liệu nhạy cảm — đề xuất ngắn hơn R01 | Xóa (cả tệp) | `PRIVACY_RETENTION_HEALTH_DATA_DAYS=365` |
| R03 | Ghi chú chăm sóc, tin nhắn, hội thoại, cuộc gọi | crm (`care_logs`, `messages`, `conversations`), office-os (`sales_calls`) | 24 tháng | Đề xuất | Xóa | `PRIVACY_RETENTION_CONVERSATIONS_DAYS=730` |
| R04 | Đơn hàng, hóa đơn, chứng từ thanh toán | crm (`crm_orders`, `portal_orders`), hệ thống kế toán | 10 năm từ kết thúc kỳ kế toán năm (phần là chứng từ kế toán); thông tin liên hệ trong `customer_snapshot` ngoài chứng từ: 24 tháng | Luật Kế toán Điều 41.5(b). `[CẦN XÁC NHẬN]` dữ liệu đơn trong CRM có phải chứng từ kế toán không | Giữ (`retained`, "accounting records retention") rồi xóa; ẩn danh phần liên hệ | `PRIVACY_RETENTION_ORDER_CONTACT_DAYS=730`, `PRIVACY_RETENTION_ACCOUNTING_DAYS=3653` |
| R05 | Phản hồi, khiếu nại khách | mini-apps (`customer.feedback`, ảnh R2) | 12 tháng từ khi đóng xử lý | Đề xuất; `[CẦN XÁC NHẬN]` Luật Bảo vệ quyền lợi người tiêu dùng 2023 có thời hạn lưu khiếu nại | Xóa ảnh; ẩn danh | `PRIVACY_RETENTION_FEEDBACK_DAYS=365` |
| R06 | Câu hỏi gửi AI, log hỏi đáp | agent-os (`audit_ask_log`, `knowledge_unresolved_interactions`), office-os (`ai_assistant_queries`), disc (`helpQuestions`) | 90 ngày (bản ghi đã che); số đếm tổng hợp giữ | Đề xuất. `audit_ask_log` hiện append-only có trigger chặn — cần sửa thiết kế | Xóa | `PRIVACY_RETENTION_AI_QUERY_LOG_DAYS=90` |
| R07 | Tin nhắn kênh Zalo, bộ nhớ hội thoại | agent-os (`channel_inbox` 24 h — đã có; `channel_conversations` 15' — đã có; `conversation_threads` 180 ngày — đã có; `zalo_account_messages`, `zalo_phone_uid_memo`, `event_log`, `event_inbox`, `notify_*`) | Giữ mức hiện có; bảng chưa có hạn: 90 ngày | Đề xuất | Xóa | Hiện có: `CHANNEL_INBOX_PURGE_AFTER_MS`; mới: `PRIVACY_RETENTION_ZALO_MESSAGES_DAYS=90`, `PRIVACY_RETENTION_EVENT_LOG_DAYS=90` |
| R08 | Log ứng dụng, webhook, audit bảo mật | crm (`webhook_logs` 180 ngày, `audit_logs` 365, `security_audit_events` 180 — đã có), office-os/agent-os (`audit_logs`, `platform_audit`, `admin_audit`), sso (`AuditLog` ≥ 2 năm) | `webhook_logs` (chứa body): **30 ngày**; log ứng dụng: 90 ngày; audit bảo mật: 12 tháng (SSO 24 tháng như thiết kế) | Đề xuất; audit để chứng minh tuân thủ, điều tra sự cố | Xóa | `PRIVACY_RETENTION_WEBHOOK_LOG_DAYS=30`, `PRIVACY_RETENTION_APP_LOG_DAYS=90`, `PRIVACY_RETENTION_AUDIT_LOG_DAYS=365` |
| R09 | Ghi âm, bản chép lời cuộc họp | office-os (`meeting_media`, `meeting_audio_chunks` R2, `meeting_transcripts`, `…_segments`) | Audio: 30 ngày sau khi có bản chép lời; bản chép lời: 12 tháng | Đề xuất | Xóa | Hiện có: `MEETING_RETENTION_MODE` (đang `off`); mới: `PRIVACY_RETENTION_MEETING_AUDIO_DAYS=30`, `PRIVACY_RETENTION_MEETING_TRANSCRIPT_DAYS=365` |
| R10 | **Ghi âm, bản chép lời tư vấn khách** | linh-ai-os (`ghi_am.ban_ghi`, `transcripts`, thư mục Google Drive) | Audio: 30 ngày; bản chép lời: 12 tháng hoặc khi rút đồng ý | Dữ liệu nhạy cảm — đề xuất | Xóa (cả Drive) | `PRIVACY_RETENTION_CONSULT_AUDIO_DAYS=30`, `PRIVACY_RETENTION_CONSULT_TRANSCRIPT_DAYS=365` |
| R11 | Hồ sơ nhân viên đang làm | office-os (`employee_profiles`, `employee_documents`), mini-apps (`contract.contracts`) | Suốt thời gian HĐLĐ | Luật Điều 25.2(b) | — | — |
| R12 | Hồ sơ nhân viên đã nghỉ | office-os, mini-apps | Dữ liệu không thuộc chứng từ (liên hệ khẩn cấp, ảnh, Zalo UID, cột `extra`, ảnh CCCD): **30 ngày** sau nghỉ. HĐLĐ, quyết định nghỉ, BHXH: `[…]` năm. Bảng lương, chứng từ chi lương, thuế TNCN: theo R16 | Luật Điều 25.2(c); BLLĐ 2019, Luật BHXH, Luật Quản lý thuế — `[CẦN XÁC NHẬN]` thời hạn và thời hiệu tranh chấp lao động | Xóa phần không cần; giữ phần luật định | `PRIVACY_RETENTION_FORMER_EMPLOYEE_DAYS=30`, `PRIVACY_RETENTION_EMPLOYMENT_RECORD_DAYS=[…]` |
| R13 | Ứng viên không trúng tuyển | office-os (`recruitment`), linh-ai-os (`ung_vien_*`, `pv_bien_ban`, **`ho_so_da_xoa`**), disc (`assessments` của ứng viên) | 30 ngày sau khi đóng vị trí; 12 tháng nếu ứng viên đồng ý lưu vào nguồn ứng viên | Luật Điều 25.1(c) | Xóa (gồm bỏ bản sao `ho_so_da_xoa`) | `PRIVACY_RETENTION_CANDIDATE_DAYS=30`, `PRIVACY_RETENTION_TALENT_POOL_DAYS=365` |
| R14 | Chấm công: selfie, GPS, IP, vector khuôn mặt | office-os (`attendance_photos` R2, `attendance_events`, `attendance_ip_risk_checks`, `employee_face_profiles`) | Selfie: 90 ngày; GPS/IP: 12 tháng (đối chiếu công, lương); vector khuôn mặt: tới khi nghỉ việc hoặc rút đồng ý, xóa trong 30 ngày | Dữ liệu nhạy cảm (NĐ 356 Điều 4.1(đ),(h)) — đề xuất | Xóa | Hiện có: `ATTENDANCE_PHOTO_RETENTION_MODE` (đang `off`); mới: `PRIVACY_RETENTION_ATTENDANCE_PHOTO_DAYS=90`, `PRIVACY_RETENTION_ATTENDANCE_LOCATION_DAYS=365`, `PRIVACY_RETENTION_FACE_PROFILE_AFTER_EXIT_DAYS=30` |
| R15 | Đăng ký CTV/sale, hợp đồng đại lý | mini-apps (`sale.registrations`, `dealer.contracts`, R2) | **Ảnh CCCD: 30 ngày sau khi xác minh xong**; hợp đồng: thời hạn hợp đồng + `[5]` năm; đăng ký bị từ chối: 30 ngày | Đề xuất; `[CẦN XÁC NHẬN]` thời hiệu hợp đồng dân sự/thương mại | Xóa ảnh; giữ hợp đồng; xóa đăng ký bị từ chối | `PRIVACY_RETENTION_ID_IMAGE_DAYS=30`, `PRIVACY_RETENTION_PARTNER_CONTRACT_AFTER_END_DAYS=[1826]`, `PRIVACY_RETENTION_REJECTED_REGISTRATION_DAYS=30` |
| R16 | Lương, phiếu lương, hoa hồng, chi trả | office-os (`payroll_*`, `payslips`, `sales_comp_*`), crm (`commission_*`, `sales_revenue_entries`), linh-ai-os (`hoa_hong_chi`) | 10 năm (chứng từ kế toán) | Luật Kế toán Điều 41.5(b) | Giữ (`retained`) rồi xóa | `PRIVACY_RETENTION_ACCOUNTING_DAYS=3653` |
| R17 | **Bản sao lưu DB** | mini-apps `backup-restore` → R2 `dili-pg-backups`; backup managed của DigitalOcean | Xoay vòng **35 ngày** (bỏ chính sách giữ 12 bản tháng hiện tại, vì dữ liệu đã xóa sẽ tồn tại thêm 12 tháng) `[CẦN XÁC NHẬN]` | Luật Điều 14.3 — dữ liệu đã xóa không được khôi phục; khi khôi phục backup phải chạy lại các lệnh xóa đã ghi | Xóa bản dump hết hạn | Hiện có: `PRUNE_ENABLED` (đang `false`), `BACKUP_ENCRYPTION_ENABLED` (đang `false`); mới: `PRIVACY_RETENTION_BACKUP_DAYS=35` |
| R18 | Phiên, lịch sử đăng nhập, thiết bị | crm (`user_sessions`, `known_devices`), office-os (`user_sessions`), sso (`Session`, `LoginHistory` 1 năm — đã có, xóa thủ công) | Phiên: hết hạn + 30 ngày; lịch sử đăng nhập: 12 tháng | Đề xuất | Xóa | `PRIVACY_RETENTION_LOGIN_HISTORY_DAYS=365` |
| R19 | Dữ liệu tiếp thị, lead, tệp quảng cáo | crm (fbp/fbc, tệp Meta), linh-ai-os (`ads_leads`, `ads_call_logs`, `timmach_lead`, `fb_psid_phone`) | 12 tháng từ tương tác cuối, hoặc ngay khi rút đồng ý `marketing`. `timmach_lead` (có quiz sức khỏe): như R02 | Luật Điều 28.8(b) | Xóa; gỡ khỏi tệp đối tượng Meta | `PRIVACY_RETENTION_MARKETING_LEAD_DAYS=365` |
| R20 | Học viên LMS | linh-ai-os (Supabase `profiles`, `coaching_reports`, `lesson_recordings`, `disc_results`) | Thời gian khóa học + 24 tháng | Đề xuất | Ẩn danh; xóa ghi âm | `PRIVACY_RETENTION_LEARNER_AFTER_COURSE_DAYS=730` |
| R21 | Sổ đồng ý | dilim-privacy service | Thời gian còn xử lý + 05 năm (để chứng minh đồng ý — NĐ 356 Điều 6.2) | Đề xuất `[CẦN XÁC NHẬN]` | Xóa (yêu cầu xóa của chủ thể: theo spec §6) | `PRIVACY_RETENTION_CONSENT_LEDGER_DAYS=[…]` |
| R22 | Hồ sơ sự cố | dilim-privacy | ≥ 05 năm sau khi khắc phục | NĐ 356 Điều 29 (sự cố vị trí/sinh trắc); áp dụng chung | Xóa | `PRIVACY_RETENTION_INCIDENT_DAYS=1826` |
| R23 | DISC, ghi chú quan sát của nhân viên | disc (`assessments`, `observationSessions`) | Suốt thời gian làm việc; xóa 30 ngày sau nghỉ | Luật Điều 25.2(c) | Xóa | `PRIVACY_RETENTION_FORMER_EMPLOYEE_DAYS=30` |
| R24 | Tệp đính kèm gửi AI | agent-os (`attachments`) | ≤ 24 h; bản ghi kết thúc 7 ngày — đã có | Đã triển khai | Xóa | Hiện có |
| R25 | Định danh, liên kết tài khoản | agent-os (`persons`, `linked_identities`, `identity_*`), sso (`User`) | Tới khi tài khoản đóng + 30 ngày | Đề xuất | Xóa | `PRIVACY_RETENTION_CLOSED_ACCOUNT_DAYS=30` |
| R26 | Văn bản ủy quyền tài khoản Zalo của sale | crm (`zalo_account_consents`) | Thời gian ủy quyền + 05 năm | Đề xuất (bằng chứng đồng ý) `[CẦN XÁC NHẬN]` | Xóa | `PRIVACY_RETENTION_DELEGATION_RECORD_DAYS=[…]` |

## 2. Bản sao ngoài DB (phải xóa theo cùng hạn)

| Nơi | Dữ liệu | Việc cần làm |
|---|---|---|
| Google Sheets (Apps Script của mini-apps) | Dữ liệu form khách/sale | Xóa theo R05/R15, hoặc ngừng đẩy dữ liệu D3 |
| Email (BCC nội bộ, thông báo) | Hợp đồng đại lý, phản hồi | Quy định hộp thư lưu ≤ hạn tương ứng |
| Google Drive | Ghi âm tư vấn, backup video (linh-ai-os) | Theo R10 |
| Log nhà cung cấp AI | Prompt | Theo điều khoản nhà cung cấp (`processors-dpa.md`) |
| Backup | Mọi DB | Theo R17 |

## 3. Triển khai (sub-issue theo app)

Mỗi app: job hằng ngày theo spec §7, bật `PRIVACY_RETENTION_DRY_RUN=true` trước, báo cáo số bản ghi theo loại,
rồi bật thật sau khi bảng này được duyệt. Ưu tiên: R02, R10, R17, R06, R13, R14, R08 (`webhook_logs`).
