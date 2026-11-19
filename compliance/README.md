> **BẢN NHÁP — chờ luật sư duyệt.** Chưa có giá trị pháp lý. Cập nhật: 2026-11-19.

# Hồ sơ tuân thủ bảo vệ dữ liệu cá nhân — DiLiM

Bộ bản nháp cho luật sư rà soát (issue #3, Phase 3). Chưa nộp, chưa công bố. Thông tin về hệ thống lấy từ khảo
sát chỉ-đọc các repo DiLiM ngày 2026-11-19 (không mở secret hay dữ liệu thật); trích dẫn pháp luật lấy từ bản
hợp nhất trên luatvietnam.vn — **phải đối chiếu Công báo** trước khi dùng.

## 1. Danh mục

| Tệp | Nội dung | Issue | Ai duyệt / hành động |
|---|---|---|---|
| [`ropa.md`](ropa.md) | Danh mục hoạt động xử lý theo app × hoạt động × mục đích × dữ liệu × bên nhận × cơ sở pháp lý | #3 | DPO giữ; chủ sở hữu xác nhận pháp nhân, region; luật sư duyệt cơ sở pháp lý |
| [`sensitive-data-inventory.md`](sensitive-data-inventory.md) | Nơi có dữ liệu nhạy cảm (sức khỏe, CCCD, ngân hàng, lương, sinh trắc, vị trí), kiểm soát, khoảng trống, việc theo app | #15 | Luật sư (phân loại); trưởng kỹ thuật từng app (sub-issue) |
| [`dpia.md`](dpia.md) | Hồ sơ đánh giá tác động xử lý (nội dung Mẫu số 10) | #14 | Luật sư; ban giám đốc ký; DPO nộp A05 |
| [`tia.md`](tia.md) | Đánh giá chuyển dữ liệu ra nước ngoài theo nhà cung cấp (nội dung Mẫu số 09) | #14 | Luật sư; chủ sở hữu (region, cấu hình nhà cung cấp); DPO nộp A05 |
| [`dpo-appointment.md`](dpo-appointment.md) | Phân tích nghĩa vụ + miễn trừ, mẫu quyết định chỉ định, đào tạo | #16 | Luật sư; ban giám đốc ký quyết định |
| [`incident-response.md`](incident-response.md) | Quy trình sự cố, báo A05 trong 72 giờ, mẫu thông báo, nhật ký, diễn tập | #17 | Luật sư; ban giám đốc chỉ định vai trò; DPO tổ chức diễn tập |
| [`processors-dpa.md`](processors-dpa.md) | Nhà cung cấp × DPA × region × lưu/huấn luyện × việc cần ký/cấu hình | #18 | Luật sư; chủ sở hữu từng tài khoản nhà cung cấp |
| [`privacy-notice.md`](privacy-notice.md) | Chính sách quyền riêng tư công khai (`notice_version: 2026-11-19`) + thông báo nhân viên | #19 | Luật sư; ban giám đốc; kỹ thuật hiển thị ở từng app |
| [`retention-schedule.md`](retention-schedule.md) | Thời hạn lưu đề xuất × căn cứ × hành động × khóa cấu hình | #20 | Luật sư (thời hạn luật chuyên ngành); kỹ thuật (job xóa) |

Liên quan: `spec/privacy-api.md` (hợp đồng kỹ thuật: mục đích §5.1, DSAR §6, retention §7, che văn bản tự do §8);
sổ đồng ý #12; quyền chủ thể #13; che tên/địa chỉ #21. Theo dõi chung: Dili-Group/dilim-office-os#210.

## 2. Khung pháp lý

| Văn bản | Hiệu lực | Ghi chú |
|---|---|---|
| Luật Bảo vệ dữ liệu cá nhân số **91/2025/QH15** | 01/01/2026 | Luật gốc |
| Nghị định **356/2025/NĐ-CP** (31/12/2025) quy định chi tiết Luật | 01/01/2026 | Biểu mẫu Mẫu 01a–10; thay thế NĐ 13/2023/NĐ-CP (NĐ 356 Điều 42.2) |
| Nghị định **392/2026/NĐ-CP** (20/10/2026) | 15/11/2026 | Điều 42–47 sửa NĐ 356 Điều 17, 18, 19, 20, 25, 26: nộp qua Cổng dịch vụ công quốc gia, Công an tỉnh thụ lý, thẩm định 11 ngày làm việc |
| Nghị định **330/2026/NĐ-CP** (19/08/2026) xử phạt VPHC an ninh mạng và bảo vệ DLCN | 19/08/2026 | Chương II Mục 6, Điều 39–71 |
| Luật Kế toán 88/2015/QH13 | | Điều 41.5: thời hạn lưu tài liệu kế toán |

### Kết luận chính

| Chủ đề | Kết luận | Căn cứ |
|---|---|---|
| Đồng ý | Tự nguyện, biết rõ loại dữ liệu, mục đích, bên kiểm soát, quyền; rõ ràng, in/sao được hoặc kiểm chứng được; **theo từng mục đích**; **im lặng không phải đồng ý**; xin **trước khi thu thập**; không mặc định đồng ý; bên kiểm soát chứng minh; dữ liệu nhạy cảm phải báo là nhạy cảm; rút được, không hồi tố | Luật Điều 9.2–4, 10, 11.1; NĐ 356 Điều 6.1–4 |
| Không cần đồng ý | Khẩn cấp bảo vệ tính mạng, sức khỏe; an ninh; cơ quan nhà nước; **thực hiện thỏa thuận với chủ thể**; luật khác quy định. Không có căn cứ "lợi ích hợp pháp" | Luật Điều 19.1 |
| Quyền chủ thể | Biết; đồng ý/rút; xem, sửa; yêu cầu cung cấp, xóa, hạn chế, phản đối; khiếu nại, bồi thường; yêu cầu biện pháp bảo vệ | Luật Điều 4.1 |
| Thời hạn trả lời | **Phản hồi 02 ngày làm việc**; hoàn thành: xem/sửa/cung cấp 10 ngày (15 nếu cần bên xử lý), rút đồng ý/hạn chế/phản đối 15 ngày (20), xóa 20 ngày (30); gia hạn 1 lần, tối đa 10 / 15 / 20 ngày tương ứng | NĐ 356 Điều 5.1–5 |
| Dữ liệu nhạy cảm | Gồm sức khỏe, sinh trắc học, vị trí định vị, **ảnh** CCCD, thông tin tài khoản/thẻ ngân hàng; **số** CCCD là dữ liệu cơ bản; phải phân quyền, quy trình, bảo mật riêng | NĐ 356 Điều 3.7, 4.1–2 |
| DPIA | Lập, lưu và gửi A05 **trong 60 ngày** từ ngày bắt đầu xử lý; 01 lần, cập nhật 06 tháng/10 ngày; Mẫu 02a + Mẫu 10 | Luật Điều 21, 22; NĐ 356 Điều 19, 20 (sửa bởi NĐ 392 Điều 44–45) |
| TIA | Gọi nền tảng ở nước ngoài để xử lý dữ liệu thu tại VN = chuyển xuyên biên giới; gửi A05 **trong 60 ngày** từ lần chuyển đầu; Mẫu 01a + Mẫu 09; **không có miễn trừ cho doanh nghiệp nhỏ** | Luật Điều 20; NĐ 356 Điều 17–18 (sửa bởi NĐ 392 Điều 43) |
| Sự cố | Báo A05 **chậm nhất 72 giờ từ khi phát hiện** (Mẫu 08); bên xử lý báo bên kiểm soát kịp thời; báo chủ thể trong 72 giờ khi sự cố vị trí/sinh trắc học | Luật Điều 23; NĐ 356 Điều 28–29 |
| DPO | Phải chỉ định bộ phận/nhân sự đủ điều kiện (cao đẳng + 02 năm kinh nghiệm + đào tạo) hoặc thuê ngoài | Luật Điều 33.2; NĐ 356 Điều 13–16 |
| Miễn trừ DN nhỏ | DN nhỏ/khởi nghiệp được chọn không làm DPIA, cập nhật, DPO trong 05 năm; siêu nhỏ/hộ kinh doanh được miễn — **trừ khi trực tiếp xử lý dữ liệu nhạy cảm**, kinh doanh dịch vụ xử lý, hoặc xử lý ≥ 100.000 chủ thể. **DiLiM xử lý dữ liệu sức khỏe ⇒ không được miễn** | Luật Điều 38.2–3; NĐ 356 Điều 41 |
| Bên xử lý | Chỉ nhận dữ liệu sau khi có hợp đồng; hợp đồng có mục đích, loại dữ liệu, thời hạn, xóa, trách nhiệm, quyền chủ thể, phối hợp sự cố; hợp đồng đám mây có điều khoản riêng, mã hóa nghỉ + truyền | Luật Điều 37; NĐ 356 Điều 7.1, 12.2–4 |
| Chế tài | Trần 3 tỷ đồng; vi phạm chuyển xuyên biên giới tới 5% doanh thu năm trước. Ví dụ: không nộp DPIA 20–30 triệu + **buộc dừng xử lý**; không nộp TIA 30–50 triệu; báo sự cố quá 72 giờ 40–60 triệu; xử lý không đồng ý 30–50 triệu, dữ liệu nhạy cảm 50–80 triệu | Luật Điều 8; NĐ 330 Điều 7.4, 43, 48, 54, 55, 56 |
| Chuyển tiếp | Đồng ý theo NĐ 13 vẫn hiệu lực; hồ sơ đã nộp vẫn hiệu lực. **Không có thời gian ân hạn** cho bên chưa nộp | Luật Điều 39 |

## 3. Trạng thái

| Hạng mục | Trạng thái | Việc tiếp theo |
|---|---|---|
| Bộ bản nháp | Xong bản nháp 2026-11-19 | Gửi luật sư |
| Đồng ý của khách | **Chưa có ở app nào** | Sổ đồng ý #12; thông báo #19 |
| DPIA, TIA | Chưa nộp; hạn 60 ngày đã qua | Hoàn thiện + nộp sớm nhất (#14) |
| DPO | Chưa chỉ định | Quyết định (#16) |
| Quy trình sự cố | Chưa có | Duyệt + diễn tập (#17) |
| DPA | DPA chuẩn tự động ở đa số nhà cung cấp; DeepSeek không có; 9 nhà cung cấp chưa rà (gồm Forge chưa xác định) | #18 |
| Thời hạn lưu | Một phần (Agent OS, log CRM); job Office đang tắt; backup không xóa, không mã hóa | #20 |

## 4. Việc của chủ sở hữu (không xác định được từ mã nguồn)

1. Pháp nhân là bên kiểm soát cho từng app; số liệu quy mô doanh nghiệp (lao động, doanh thu).
2. **Region** của các cluster DigitalOcean `crm`, `office`, `disc`, `dili` và các VPS ngoài `vps-ai` (`sgp1`); nơi lưu backup DB managed.
3. Tên và quyền công khai của bucket R2 CRM (`R2_BUCKET`, `R2_PUBLIC_URL`) — tệp sức khỏe có truy cập công khai không.
4. Khóa Gemini thuộc dự án có billing (gói trả phí) không; developer logs.
5. Đã bật opt-out huấn luyện của Voyage AI chưa.
6. Google Drive/Sheets là Workspace công ty (có DPA) hay Gmail cá nhân.
7. Quyết định về DeepSeek (Trung Quốc) cho Agent OS.
8. Nhà cung cấp "Forge" của DISC; điều khoản ElevenLabs, AssemblyAI, OpenAI, Meta, Pancake, Resend, Sentry, ipapi/ipqualityscore.
9. Số chủ thể: khách (đã khử trùng), khách có dữ liệu sức khỏe, nhân viên, đại lý.
10. Giá trị thực tế của `*_RETENTION_MODE` trong Doppler prd của Office OS.
11. `timmach_lead.quiz` chứa gì; ảnh CCCD có được tải lên `employee_documents` không.

## 5. Điểm cần luật sư xác nhận

Mỗi điểm `[CẦN LUẬT SƯ XÁC NHẬN]` có đánh dấu tại tệp nêu ở cột cuối (L01, L22 chỉ nêu ở đây). Mã rủi ro
`R1`–`R11` trong `dpia.md` §7 khác mã thời hạn lưu `R01`–`R26`.

| # | Câu hỏi | Tệp |
|---|---|---|
| L01 | Đối chiếu mọi trích dẫn với Công báo (nguồn đọc: bản hợp nhất luatvietnam.vn); tên đầy đủ NĐ 356; Nghị quyết 22/2026/NQ-CP về Công an tỉnh tiếp nhận hồ sơ (chỉ thấy qua chú thích) | README, dpia, dpo-appointment |
| L02 | Gọi API AI/STT/embedding ở nước ngoài có là chuyển xuyên biên giới theo Luật Điều 20.1(c) (bản nháp giả định có) | tia |
| L03 | Hồ sơ DPIA/TIA nộp muộn (xử lý bắt đầu trước 2026): thực tiễn A05/Công an tỉnh; nguy cơ buộc dừng xử lý (NĐ 330 Điều 55.3(b)) | dpia |
| L04 | DiLiM (bán thực phẩm bảo vệ sức khỏe, có "bác sĩ" tư vấn trên CRM) có thuộc "hoạt động trong lĩnh vực sức khỏe" theo Luật Điều 26.2 không | sensitive-data-inventory, dpia |
| L05 | Số tài khoản ngân hàng do người sử dụng lao động/đối tác giữ có thuộc NĐ 356 Điều 4.1(k) không; lương có là dữ liệu nhạy cảm không | sensitive-data-inventory |
| L06 | Ghi âm/bản chép lời có là dữ liệu sinh trắc học khi không dùng nhận dạng (Luật Điều 31.2) | sensitive-data-inventory |
| L07 | Miễn trừ TIA cho dữ liệu người lao động (Luật Điều 20.6(b); NĐ 356 Điều 17.3(d)) có áp dụng khi gửi audio họp, ảnh KPI, câu hỏi nhân viên tới AI nước ngoài | tia |
| L08 | Bên kiểm soát là pháp nhân nào; quan hệ giữa các pháp nhân trong nhóm (bên kiểm soát chung/bên xử lý), Portal; mỗi pháp nhân một hồ sơ | ropa, dpia, processors-dpa |
| L09 | Phân loại DN nhỏ/siêu nhỏ (NĐ 80/2021) — kết luận mất miễn trừ do dữ liệu nhạy cảm vẫn đứng | dpo-appointment |
| L10 | Cơ sở pháp lý từng hoạt động: dùng Điều 19.1(d) (thỏa thuận) cho đơn hàng, HĐLĐ, trợ lý AI nội bộ, ghi chú quan sát, cuộc gọi bán hàng; Điều 19.1(đ) cho nghĩa vụ kế toán, BHXH; tin nhắn khách chủ động gửi; khách của sale trên Zalo cá nhân | ropa |
| L11 | Có nghĩa vụ báo chủ thể khi sự cố dữ liệu sức khỏe/CCCD/ngân hàng không (luật chỉ bắt buộc với vị trí/sinh trắc học) | incident-response |
| L12 | Có được gửi thông báo A05 ban đầu và bổ sung sau; T0 khi bên xử lý báo sự cố; địa chỉ/kênh tiếp nhận hiện hành của A05 | incident-response |
| L13 | Thời hạn lưu theo BLLĐ 2019, Luật BHXH, Luật Quản lý thuế, Luật Bảo vệ quyền lợi người tiêu dùng 2023, thời hiệu hợp đồng; dữ liệu đơn trong CRM có là chứng từ kế toán; thời hạn sổ đồng ý, văn bản ủy quyền; backup 35 ngày | retention-schedule |
| L14 | DPA chuẩn (GDPR/CCPA) của nhà cung cấp có đáp ứng Luật Điều 37, NĐ 356 Điều 7.1, 12.2 không, hay cần phụ lục riêng; Cloudflare DPA chỉ nêu dữ liệu châu Âu/CCPA | processors-dpa |
| L15 | Tiếp tục dùng DeepSeek (Trung Quốc, không DPA) có được không | tia, processors-dpa |
| L16 | Zalo: nếu dữ liệu lưu tại VN thì không là chuyển xuyên biên giới; rủi ro dùng `zca-js` (vi phạm Điều 4.4, 4.7 điều khoản Zalo) | tia, processors-dpa |
| L17 | Nghĩa vụ AI (Luật Điều 30.4; NĐ 356 Điều 10.3, 10.5(đ)): phân loại rủi ro, giải thích nguyên tắc thuật toán, cho từ chối, đánh giá hằng năm — áp dụng thế nào cho trợ lý nội bộ và gợi ý chăm sóc khách | dpia, privacy-notice |
| L18 | Giám sát nhân viên (khuôn mặt, GPS, IP, camera): chỉ cần người lao động biết rõ (Luật Điều 25.3(a)) hay cần đồng ý riêng vì là dữ liệu nhạy cảm | privacy-notice |
| L19 | Học viên LMS/khách có thể là trẻ em (Luật Điều 24); độ tuổi tối thiểu trong chính sách | ropa, privacy-notice |
| L20 | Nhân sự kiêm nhiệm có đủ điều kiện DPO; chứng nhận "được đào tạo" do ai cấp | dpo-appointment |
| L21 | MFA bắt buộc (NĐ 356 Điều 9.3(b), xử lý dữ liệu lớn) có áp dụng cho DiLiM | dpia |
| L22 | Phí xử lý yêu cầu chủ thể: không thấy quy định trong Luật và NĐ 356 — xác nhận không được thu | README |
| L23 | Meta CAPI/Custom Audiences (SĐT băm) là quảng cáo theo hành vi (Luật Điều 28.8) — mức đồng ý cần có | tia, ropa |
