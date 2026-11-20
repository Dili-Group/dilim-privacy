> **BẢN SOẠN SẴN — không qua luật sư** (chủ sở hữu quyết định 2026-11-20). Chưa có giá trị pháp lý cho tới khi ký. Điền các ô `[…]`, tự đối chiếu Công báo và xử lý các điểm `[CẦN XÁC NHẬN]` trước khi ký, nộp hoặc công bố. Bản Word/PDF: thư mục `export/` (README §6).

# Danh mục dữ liệu cá nhân nhạy cảm (issue #15)

## 1. Thế nào là nhạy cảm

**Pháp lý.** DLCN nhạy cảm là dữ liệu thuộc danh mục Chính phủ ban hành (Luật 91/2025 Điều 2.3), tại
NĐ 356/2025 Điều 4.1. Các mục liên quan tới DiLiM:

| NĐ 356 Điều 4.1 | Nội dung | Có ở DiLiM |
|---|---|---|
| (d) | Tình trạng sức khỏe | CRM, mini-app phản hồi, linh-ai-os, Office (nghỉ ốm, TNLĐ), câu hỏi gửi Agent OS |
| (đ) | Dữ liệu sinh trắc học | Office: vector khuôn mặt chấm công |
| (h) | Vị trí xác định qua dịch vụ định vị | Office: GPS chấm công |
| (i) | **Hình ảnh** thẻ căn cước/CCCD/CMND | Mini-app hợp đồng đại lý (ảnh 2 mặt); có thể trong `employee_documents` của Office |
| (k) | Thông tin tài khoản/thẻ ngân hàng, tài chính khách hàng tại tổ chức tín dụng | Số tài khoản trong Office, mini-app, linh-ai-os — `[CẦN XÁC NHẬN]` điểm (k) có áp dụng cho số tài khoản do người sử dụng lao động/đối tác giữ không |

Ngược lại, **số** định danh cá nhân (số CCCD), SĐT, hình ảnh cá nhân là dữ liệu cơ bản (NĐ 356 Điều 3.6,
3.7). Lương không có trong danh mục Điều 4.1 `[CẦN XÁC NHẬN]`. Giọng nói/ghi âm họp chỉ là sinh trắc
học khi dùng để nhận dạng (Luật Điều 31.2) `[CẦN XÁC NHẬN]`.

**Nội bộ.** Lớp `D3` của `@dili-group/privacy` rộng hơn: sức khỏe, CCCD (số và ảnh), ngân hàng, lương, sinh
trắc học, vị trí. Áp dụng D3 cho mọi thứ trên giữ an toàn bất kể cách hiểu pháp lý nào được chọn.

**Nghĩa vụ riêng khi xử lý nhạy cảm**
- Thông báo cho chủ thể rằng dữ liệu là nhạy cảm khi xin đồng ý (NĐ 356 Điều 6.4); đồng ý theo từng mục đích,
  không mặc định (Luật Điều 9.4; NĐ 356 Điều 6.3).
- Sức khỏe: cần đồng ý để thu thập, xử lý (Luật Điều 26.1(a)). Tổ chức hoạt động trong lĩnh vực sức khỏe không
  được cung cấp dữ liệu cho bên cung cấp dịch vụ y tế, bảo hiểm sức khỏe/nhân thọ thứ ba trừ khi chủ thể yêu cầu
  bằng văn bản (Điều 26.2) — `[CẦN XÁC NHẬN]` DiLiM có thuộc "lĩnh vực sức khỏe" không.
- Quy định phân quyền hạn chế truy cập, quy trình xử lý và biện pháp bảo mật (NĐ 356 Điều 4.2).
- Khi chuyển dữ liệu nhạy cảm: bảo đảm an ninh vật lý, mã hóa, ẩn danh hóa (NĐ 356 Điều 7.2).
- Xử lý trực tiếp dữ liệu nhạy cảm làm **mất miễn trừ** DPIA và DPO cho doanh nghiệp nhỏ/khởi nghiệp/siêu nhỏ
  (Luật Điều 38.2–3) — xem `dpo-appointment.md` §1.
- Chế tài: thu thập nhạy cảm không có đồng ý 50–80 triệu (NĐ 330 Điều 48.4); quảng cáo dùng dữ liệu nhạy cảm
  không đồng ý 50–70 triệu (Điều 63); mức cho tổ chức.

## 2. Nơi có dữ liệu nhạy cảm, kiểm soát hiện tại, khoảng trống

| App | Dữ liệu D3 (nơi lưu) | Kiểm soát hiện có | Khoảng trống |
|---|---|---|---|
| **dilim-crm** | Sức khỏe: `customers.healthIssues`, `healthInfo`, `healthDocUrl` (tệp R2), `customer_notes` type `health`, tự do trong `care_logs`, `messages`, `conversations`, `chatbot_questions`/`chatbot_messages` (chuyển "bác sĩ"). Hoa hồng: `commission_*`, `sales_revenue_entries` | CASL/role guard; `PiiMaskSession` (`@dili-group/privacy`) che định danh trước LLM; pino redaction; Sentry `beforeSend` | Không có đồng ý (chung hay riêng); lưu **văn bản rõ**; `healthIssues`/`familyInfo`/ghi chú gửi **nguyên văn** cho Gemini (`customer-disc.service.ts:98`, `care-logs-suggest.service.ts:119`); `healthDocUrl` dựng từ `R2_PUBLIC_URL` — **có thể truy cập công khai**, cần kiểm tra; `webhook_logs` lưu nguyên body; không có thời hạn lưu cho dữ liệu khách |
| **dilim-mini-apps** | Ảnh 2 mặt + số CCCD, ngân hàng (`dealer.contracts.data_json`, R2 `dealer-contracts`); CCCD, BHXH, ngân hàng, lương/KPI (`contract.contracts.data`, R2 `dilim-contract-docs`); CCCD người đăng ký sale; phản hồi khách có thể có sức khỏe | Bucket riêng tư sau `ADMIN_TOKEN`/Cloudflare Access; IP lưu dạng băm có salt; allowlist Zod; trường lương chỉ admin | Không có đồng ý/thông báo trên form; **không mã hóa trường**; dữ liệu đẩy sang Google Sheets và email BCC (tạo thêm bản sao ngoài kiểm soát); không có thời hạn lưu; ảnh CCCD giữ vô thời hạn |
| **dilim-office-os** | CCCD (số; ảnh có thể trong `employee_documents`), CCCD/MST người phụ thuộc; ngân hàng, MST, BHXH, lương (`employee_profiles`, `payroll_*`, `payslips`); sức khỏe: `leave_requests.reason` (ốm), `occupational_accident`, `social_insurance_benefits`; sinh trắc học: `employee_face_profiles`, selfie R2; vị trí: GPS `attendance_events`; audio/transcript họp | RBAC; vector khuôn mặt mã hóa AES-256-GCM; đồng ý đăng ký khuôn mặt; thông báo + `consent_status` khi ghi âm; `maskForAI` fail-closed; API cho agent loại lương/CCCD; job xóa ảnh chấm công/audio/KPI (mặc định `off`) | Ngân hàng/MST/BHXH/lương **văn bản rõ**; hành động super-admin không được audit; ảnh KPI gửi AI không che; **audio thô** gửi Gemini/AssemblyAI; job xóa chưa bật; không có thông báo xử lý dữ liệu cho nhân viên; cột `extra` jsonb nhận mọi cột bảng tính (có thể chứa D3 không kiểm soát) |
| **dilim-agent-os** | Câu hỏi sức khỏe của nhân viên/khách gián tiếp (đã `redactPII` định danh; nội dung sức khỏe giữ nguyên); payload sự kiện (phiếu lương) trong `event_log`/`notify_*` | `redactPII` (`@dili-group/privacy`) trước LLM, bộ nhớ và audit; phân lớp D3/D4 giữ chủ đề sức khỏe khỏi nhóm chat; đính kèm mã hóa, TTL 24 h; Gemini đọc ảnh cần đồng ý từng người | `audit_ask_log` append-only, **không có hạn xóa**; câu hỏi gửi DeepSeek (Trung Quốc); không che tên/địa chỉ; `event_log` không có hạn xóa |
| **dilim-linh-ai-os** | Transcript tư vấn khách (`ghi_am.ban_ghi` — "BỆNH ÁN"), ghi âm trên Google Drive, `timmach_lead.quiz`, `thcnpro_tu_van.van_de`, `hoa_hong_chi` (ngân hàng) | Chỉ regex `core/che_pii.py` (SĐT, email, token) | **Rủi ro cao nhất**: không đồng ý; transcript sức khỏe gửi LLM **kèm tên** (`scripts/rut_bai_hoc_sale.py`, chủ sở hữu chấp nhận rủi ro 06/09 — không thay được nghĩa vụ đồng ý); STT nước ngoài (ElevenLabs, OpenAI); `ho_so_da_xoa` giữ bản sao dữ liệu đã xóa; chưa dùng `dilim-privacy` |
| **dilim-disc** | Không có D3 | `maskForAI`; log redactor | — |
| **dilim-sso** | Không có D3 (MFA secret mã hóa) | — | — |
| **Sao lưu** (`backup-restore`) | Bản dump chứa toàn bộ D3 của các DB trên | Bucket R2 riêng tư | Mã hóa `age` **tắt**; xóa bản cũ **tắt**; dữ liệu đã xóa ở DB vẫn còn trong backup vô thời hạn |

## 3. Kiểm soát bắt buộc (áp dụng cho mọi nơi có D3)

1. **Đồng ý riêng** cho `health_data` (và cho sinh trắc học/vị trí với nhân viên) qua sổ đồng ý (spec §5,
   issue #12): câu chữ nêu rõ "đây là dữ liệu cá nhân nhạy cảm", tách khỏi đồng ý chung, không tích sẵn, rút
   được; lưu `notice_version`. Chưa có đồng ý ⇒ không ghi trường sức khỏe, không gửi AI.
2. **Nhãn D3 tại nguồn**: mỗi bảng/cột D3 khai báo `data_class: "D3"` trong tài liệu category của app (spec §4)
   và trong export DSAR.
3. **Hạn chế truy cập**: quyền đọc D3 tách khỏi quyền đọc hồ sơ thường (CASL/RBAC), cấp theo vai trò cần
   thiết; mọi lượt đọc/xuất D3 ghi audit (ai, khi nào, bản ghi nào — không ghi nội dung).
4. **Không log nội dung**: log, Sentry, webhook log, event payload không chứa giá trị D3; chỉ ID và số đếm.
5. **Mã hóa**: mã hóa ở trạng thái nghỉ cấp trường cho ngân hàng, CCCD, lương, sức khỏe (hoặc tối thiểu mã
   hóa đĩa + backup); bắt buộc mã hóa khi lưu/chuyển trên đám mây (NĐ 356 Điều 12.4, 7.2). Tệp R2 chứa D3 chỉ
   qua URL ký có hạn, không public.
6. **Trước khi gửi AI**: `maskForAI` với `known` (tên, địa chỉ, người thân) và `detect` (spec §8); chỉ gửi
   phần sức khỏe khi có `health_data` + `ai_processing` + `cross_border_transfer`; nhà cung cấp phải ở trạng thái
   không huấn luyện (xem `processors-dpa.md`).
7. **Thời hạn lưu ngắn hơn** dữ liệu thường (`retention-schedule.md`), xóa cả bản sao (Sheets, email, Drive,
   backup).
8. **Không sao chép ra công cụ ngoài** (Google Sheets, email BCC, Google Drive cá nhân) trừ khi có trong RoPA
   và DPA.

## 4. Hành động theo app (đề xuất sub-issue)

| App | Hành động | Ưu tiên |
|---|---|---|
| dilim-crm | Thêm luồng đồng ý `health_data`/`ai_processing`/`cross_border_transfer`; chặn ghi trường sức khỏe khi chưa đồng ý | P1 |
| dilim-crm | Không đưa `healthIssues`/`familyInfo`/ghi chú tự do vào prompt nếu chưa đồng ý; khi có thì qua `maskForAI` (detect tên/địa chỉ) | P1 |
| dilim-crm | Kiểm tra `healthDocUrl`/`R2_PUBLIC_URL`: chuyển sang URL ký có hạn, tắt truy cập công khai | P1 |
| dilim-crm | Bỏ body khỏi `webhook_logs` (hoặc che), quyền đọc D3 riêng, mã hóa cột sức khỏe | P2 |
| dilim-mini-apps | Thêm thông báo + đồng ý trên mọi form (phản hồi, đăng ký sale, đại lý, hợp đồng); đồng ý riêng cho ảnh CCCD | P1 |
| dilim-mini-apps | Ngừng đẩy CCCD/ngân hàng sang Google Sheets/email BCC (chỉ gửi ID + link nội bộ) | P1 |
| dilim-mini-apps | Xóa ảnh CCCD sau khi xác minh xong (theo R15); mã hóa `data_json` | P2 |
| dilim-office-os | Thông báo xử lý dữ liệu nhân viên (giám sát GPS/khuôn mặt/IP phải được người lao động biết rõ — Luật Điều 25.3(a)); bật job xóa (`*_RETENTION_MODE`) | P1 |
| dilim-office-os | Mã hóa cấp trường ngân hàng/MST/BHXH/lương; audit hành động super-admin và lượt xem lương/CCCD | P2 |
| dilim-office-os | Che hoặc xin đồng ý trước khi gửi ảnh KPI; đánh giá phương án chép lời không gửi audio ra nước ngoài | P2 |
| dilim-agent-os | Đặt hạn xóa cho `audit_ask_log`, `knowledge_unresolved_interactions`, `event_log`, `zalo_account_messages` | P1 |
| dilim-agent-os | Quyết định về DeepSeek (xem `tia.md`) | P1 |
| dilim-linh-ai-os | Dừng gửi transcript tư vấn có tên tới LLM cho tới khi có đồng ý; dùng `dilim-privacy` `mask_for_ai` | P1 |
| dilim-linh-ai-os | Xin đồng ý ghi âm + `health_data` trước buổi tư vấn; hạn xóa ghi âm/transcript; bỏ `ho_so_da_xoa` | P1 |
| Sao lưu | Bật `BACKUP_ENCRYPTION_ENABLED` và `PRUNE_ENABLED` theo R17 | P1 |
