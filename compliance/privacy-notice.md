> **BẢN SOẠN SẴN — không qua luật sư** (chủ sở hữu quyết định 2026-11-20). Chưa có giá trị pháp lý cho tới khi ký. Điền các ô `[…]`, tự đối chiếu Công báo và xử lý các điểm `[CẦN XÁC NHẬN]` trước khi ký, nộp hoặc công bố. Bản Word/PDF: thư mục `export/` (README §6).

# Chính sách quyền riêng tư (thông báo xử lý dữ liệu cá nhân) (issue #19)

```yaml
notice_version: 2026-12-09
status: draft
```

Ghi chú cho người triển khai (không hiển thị cho người dùng):
- Một văn bản gốc này hiển thị ở: mini-app Zalo, kênh Zalo của AI Platform, CRM (khi thu thập), DISC, LMS,
  form mini-apps; phần B cho nhân viên ở Office OS và SSO. Mỗi lần ghi đồng ý, app gửi `notice_version` vào sổ
  đồng ý (spec §5.2). Đổi nội dung = đổi `notice_version` và báo lại người dùng.
- Thông báo phải có trước khi thu thập (Luật 91/2025 Điều 11.1); đồng ý phải theo từng mục đích, không đánh
  dấu sẵn, im lặng không phải đồng ý (Luật Điều 9.4; NĐ 356 Điều 6.3); dữ liệu nhạy cảm phải nói rõ là nhạy cảm
  (NĐ 356 Điều 6.4); xử lý tự động phải được thông báo, giải thích nguyên tắc và cho phép từ chối (NĐ 356
  Điều 10.3) `[CẦN XÁC NHẬN]` mức áp dụng.
- Các ô `[…]` do chủ sở hữu điền. Danh sách nhà cung cấp phải khớp `processors-dpa.md`.
- Văn bản mô tả trạng thái **đích**, chưa đúng với hệ thống hôm nay. Chỉ công bố khi các điều sau đã thật:
  (1) app chặn ghi/gửi sức khỏe khi chưa có đồng ý `health_data` (A.2, A.3); (2) mọi luồng gửi AI đều qua
  `maskForAI` có che tên/địa chỉ — hiện Agent OS, linh-ai-os, ảnh KPI, audio chưa đạt (A.4); (3) xong
  `processors-dpa.md` §3 việc 1–4 (opt-out Voyage, Gemini trả phí, quyết định DeepSeek, rà và ký DPA còn thiếu) và
  đã nộp TIA (A.4, A.5); (4) job xóa và xoay vòng backup đã chạy (A.6); (5) có audit lượt xem dữ liệu nhạy cảm và
  đã đào tạo nhân viên (A.8). Điều nào chưa đạt thì sửa câu tương ứng trước khi công bố — công bố sai là thông
  tin không trung thực.

---

## A. Dành cho khách hàng và người dùng

### 1. Chúng tôi là ai

Công ty cổ phần DiLi Supplement (gọi là "DiLiM"), MST 0317563019, địa chỉ 50 đường số T21, Khu The Manhattan Glory — Dự án Khu dân cư và công viên Phước Thiện, Phường Long Bình, Thành phố Thủ Đức, Thành phố Hồ Chí Minh, Việt Nam, là bên kiểm soát dữ liệu cá nhân của Anh/Chị khi
Anh/Chị mua hàng, nhắn tin, điền biểu mẫu hoặc dùng các ứng dụng của DiLiM.

Đầu mối bảo vệ dữ liệu cá nhân: `[HỌ TÊN / BỘ PHẬN]`, email `[privacy@…]`, điện thoại 0967 752 941.

### 2. Dữ liệu chúng tôi thu thập

| Nhóm | Ví dụ |
|---|---|
| Thông tin liên hệ | Họ tên, số điện thoại, email, địa chỉ giao hàng, tài khoản Zalo/Facebook |
| Thông tin mua hàng | Đơn hàng, sản phẩm, thanh toán, lịch sử chăm sóc, phản hồi, ảnh Anh/Chị gửi |
| Nội dung trao đổi | Tin nhắn, câu hỏi, ghi chú cuộc gọi hoặc buổi tư vấn (có ghi âm nếu Anh/Chị đồng ý); tin nhắn Zalo 1-1 giữa Anh/Chị và tài khoản Zalo công ty của nhân viên DiLiM (xem mục 3a) |
| Thông tin cá nhân khác | Ngày sinh, giới tính, kết quả bài trắc nghiệm tính cách (DISC) nếu Anh/Chị làm |
| **Dữ liệu sức khỏe — dữ liệu cá nhân nhạy cảm** | Tình trạng sức khỏe, câu hỏi về sức khỏe, tài liệu Anh/Chị tự gửi. Chỉ thu thập khi Anh/Chị đồng ý riêng |
| Dữ liệu kỹ thuật | Thiết bị, địa chỉ IP (lưu dạng mã hóa một chiều ở một số biểu mẫu), nhật ký đăng nhập |
| Đối tác, đại lý | Thêm số và ảnh căn cước, mã số thuế, tài khoản ngân hàng để ký hợp đồng và chi trả. Ảnh căn cước là dữ liệu cá nhân nhạy cảm |

### 3. Chúng tôi dùng dữ liệu để làm gì

Mỗi mục đích dưới đây là một lựa chọn riêng; Anh/Chị có thể đồng ý mục này mà không đồng ý mục khác.

| Mục đích | Nội dung | Cần đồng ý của Anh/Chị? |
|---|---|---|
| Chăm sóc khách hàng (`customer_care`) | Xử lý đơn hàng, giao hàng, trả lời câu hỏi, hỗ trợ sau bán | Phần cần cho đơn hàng: theo thỏa thuận mua bán. Phần còn lại: có |
| Dữ liệu sức khỏe (`health_data`) | Ghi nhận thông tin sức khỏe Anh/Chị chia sẻ để nhân viên tư vấn phù hợp hơn. Thông tin này không thay cho ý kiến của bác sĩ; khi có vấn đề sức khỏe, Anh/Chị nên đi khám | **Có — đồng ý riêng** |
| Xử lý bằng trí tuệ nhân tạo (`ai_processing`) | Dùng AI để soạn gợi ý trả lời, tóm tắt hội thoại, phân loại câu hỏi, chép lời ghi âm. `[CHỦ SỞ HỮU xác nhận: nhân viên xem lại trước khi gửi / AI trả lời tự động trong kênh …]` | Có |
| Chuyển dữ liệu ra nước ngoài (`cross_border_transfer`) | Dữ liệu được lưu và xử lý trên máy chủ, dịch vụ AI ở nước ngoài (mục 5) | Có |
| Tiếp thị (`marketing`) | Gửi thông tin khuyến mãi; đo hiệu quả và hiển thị quảng cáo trên mạng xã hội | Có — Anh/Chị có thể ngừng nhận bất cứ lúc nào |

Chúng tôi không bán dữ liệu cá nhân.

#### 3a. Tin nhắn Zalo với nhân viên DiLiM

Nhân viên DiLiM nhắn Anh/Chị bằng **tài khoản Zalo của công ty** (chạy trên SIM công ty, không phải số cá nhân
của nhân viên). Từ ngày công ty bật cho từng tài khoản, tin nhắn trong cuộc trò chuyện riêng (1-1) giữa Anh/Chị và
tài khoản đó — cả tin Anh/Chị gửi và tin nhân viên gửi — được lưu vào hệ thống chăm sóc khách hàng (CRM) của DiLiM
để: trưởng nhóm và quản trị viên theo dõi chất lượng tư vấn, người thay thế tiếp tục chăm sóc khi nhân viên phụ
trách vắng mặt, và AI gợi ý câu trả lời cho nhân viên. AI **không tự gửi** tin cho Anh/Chị — mọi tin đều do một
nhân viên bấm gửi, và hệ thống ghi rõ ai gửi. Trò chuyện nhóm không được lưu; tin trước ngày bật không được lấy.
Tệp, ảnh Anh/Chị gửi qua Zalo chỉ được ghi nhận tên và loại tệp, không tải về. Thời hạn lưu: mục 6.

### 4. Về trí tuệ nhân tạo

- Trước khi gửi nội dung tới dịch vụ AI, hệ thống tự động che số điện thoại, email, số căn cước, mã số thuế, số
  thẻ, số tài khoản và tên, địa chỉ mà chúng tôi biết, bằng mã thay thế. Việc che giúp giảm rủi ro nhưng không
  làm dữ liệu trở thành ẩn danh hoàn toàn.
- Nội dung sức khỏe chỉ được đưa vào AI khi Anh/Chị đã đồng ý cả mục `health_data` và `ai_processing`.
- Chúng tôi chọn dịch vụ AI cam kết không dùng dữ liệu của khách hàng doanh nghiệp để huấn luyện mô hình.
- Anh/Chị có quyền từ chối việc xử lý bằng AI; khi đó nhân viên sẽ hỗ trợ trực tiếp.
- `[CẦN XÁC NHẬN]` mô tả nguyên tắc hoạt động của thuật toán theo NĐ 356 Điều 10.3.

### 5. Chúng tôi chia sẻ dữ liệu với ai

| Bên nhận | Vai trò | Nơi xử lý |
|---|---|---|
| DigitalOcean | Máy chủ, cơ sở dữ liệu | Singapore `[xác nhận]` |
| Cloudflare | Website, ứng dụng, lưu tệp, email, sao lưu | Mạng toàn cầu |
| Google (Gemini, Workspace) | AI, chép lời, lưu tài liệu | Hoa Kỳ và các nước khác |
| Anthropic, OpenAI | AI | Hoa Kỳ |
| Voyage AI | AI tìm kiếm tài liệu | Hoa Kỳ |
| `[DeepSeek — chỉ ghi nếu còn dùng cho dữ liệu khách]` | AI | Trung Quốc |
| `[ElevenLabs, AssemblyAI — nếu dùng]` | Chép lời ghi âm | `[…]` |
| Meta (Facebook) | Đo hiệu quả quảng cáo (số điện thoại dạng mã hóa một chiều) | Hoa Kỳ và các nước khác |
| Zalo (VNG), Pancake | Nhắn tin | Việt Nam `[xác nhận]` |
| Resend, Sentry | Gửi email thông báo; ghi nhận lỗi kỹ thuật (đã lọc dữ liệu cá nhân) | `[xác nhận]` |
| `[Đơn vị vận chuyển, thanh toán — chỉ ghi nếu có, đồng thời thêm vào processors-dpa.md]` | Giao hàng, thu tiền | `[…]` |
| Cơ quan nhà nước | Khi pháp luật yêu cầu | Việt Nam |

Các bên xử lý chỉ được dùng dữ liệu theo hợp đồng với DiLiM. Việc chuyển dữ liệu ra nước ngoài được DiLiM
đánh giá tác động và lập hồ sơ theo quy định.

### 6. Lưu bao lâu

Chúng tôi chỉ lưu trong thời gian cần cho mục đích, sau đó xóa hoặc ẩn danh:

| Dữ liệu | Thời hạn (đề xuất) |
|---|---|
| Hồ sơ khách hàng | 24 tháng kể từ lần tương tác cuối |
| Dữ liệu sức khỏe | 12 tháng kể từ lần tương tác cuối, hoặc ngay khi Anh/Chị rút đồng ý |
| Tin nhắn, câu hỏi gửi AI | 90 ngày đến 24 tháng tùy loại |
| Tin nhắn Zalo với tài khoản Zalo công ty của nhân viên (mục 3a) | 24 tháng kể từ lần tương tác cuối |
| Hóa đơn, chứng từ kế toán | Ít nhất 10 năm theo Luật Kế toán |
| Bản sao lưu | Xoay vòng 35 ngày |

Chi tiết: `[liên kết bảng thời hạn lưu]`.

### 7. Quyền của Anh/Chị

Theo Luật Bảo vệ dữ liệu cá nhân, Anh/Chị có quyền: được biết về việc xử lý; đồng ý hoặc không đồng ý, rút lại
đồng ý; xem, sửa hoặc yêu cầu sửa dữ liệu; yêu cầu cung cấp, xóa, hạn chế xử lý dữ liệu; phản đối việc xử lý;
khiếu nại, tố cáo, khởi kiện, yêu cầu bồi thường; yêu cầu áp dụng biện pháp bảo vệ.

**Cách thực hiện:** gửi yêu cầu tới `[privacy@… / số điện thoại / Zalo OA …]`, nêu số điện thoại hoặc email đã
dùng với DiLiM. Chúng tôi có thể xác minh danh tính trước khi xử lý.

**Thời hạn:** phản hồi trong 02 ngày làm việc; hoàn thành trong 10 ngày (xem, sửa, cung cấp), 15 ngày (rút
đồng ý, hạn chế, phản đối), 20 ngày (xóa); có thể gia hạn một lần nếu cần và chúng tôi sẽ báo lý do. Một số dữ
liệu phải giữ theo luật khác (ví dụ chứng từ kế toán); khi đó chúng tôi sẽ báo rõ.

**Rút đồng ý:** bấm `[nút/đường dẫn]` trong ứng dụng, nhắn "NGỪNG" `[kênh]`, hoặc liên hệ đầu mối ở mục 1. Rút
đồng ý không ảnh hưởng việc xử lý đã làm trước đó; sau khi rút, chúng tôi ngừng xử lý cho mục đích đó.

### 8. Bảo vệ dữ liệu

Phân quyền truy cập, mã hóa khi truyền, che dữ liệu trước khi dùng AI, ghi nhật ký truy cập, đào tạo nhân viên.
Khi có sự cố ảnh hưởng tới Anh/Chị, chúng tôi báo cơ quan có thẩm quyền theo luật và thông báo Anh/Chị khi cần.

### 9. Trẻ em

Dịch vụ dành cho người từ đủ 18 tuổi `[CẦN XÁC NHẬN — LMS/học viên]`. Nếu Anh/Chị biết chúng tôi đang
giữ dữ liệu của trẻ em mà chưa có đồng ý hợp lệ, vui lòng báo để chúng tôi xóa.

### 10. Thay đổi chính sách

Mỗi phiên bản có ngày phiên bản ở đầu văn bản. Khi thay đổi mục đích, loại dữ liệu hoặc bên nhận, chúng tôi báo
Anh/Chị và xin lại đồng ý nếu cần.

---

## B. Dành cho nhân viên và ứng viên (thông báo ngắn)

| Mục | Nội dung |
|---|---|
| Dữ liệu | Hồ sơ nhân sự, số căn cước, mã số thuế, số BHXH, tài khoản ngân hàng, lương, người phụ thuộc, nghỉ phép (có thể có thông tin sức khỏe), tai nạn lao động; chấm công bằng khuôn mặt (dữ liệu sinh trắc học, lưu dạng mã hóa), ảnh chụp, vị trí GPS và IP khi chấm công; ghi âm và bản chép lời cuộc họp; tài khoản, nhật ký đăng nhập; ứng viên: hồ sơ, kết quả DISC, phỏng vấn |
| Mục đích (`employment`, `meeting_recording`, `ai_processing`) | Quản lý lao động, tính và trả lương, thuế, BHXH, chấm công, đánh giá; ghi biên bản họp; trợ lý AI nội bộ |
| Giám sát | Chấm công dùng khuôn mặt, GPS, IP; cuộc họp có thể được ghi âm khi có thông báo trước. Anh/Chị được biết rõ các biện pháp này trước khi áp dụng |
| Dữ liệu nhạy cảm | Khuôn mặt, vị trí, sức khỏe — xin đồng ý riêng `[CẦN XÁC NHẬN]` |
| Bên nhận | Như mục A.5 (máy chủ, AI, email); cơ quan thuế, BHXH; ngân hàng chi lương |
| Lưu | Trong thời gian làm việc. Ảnh chấm công 90 ngày; vị trí, IP chấm công 12 tháng; dữ liệu khuôn mặt xóa trong 30 ngày sau khi nghỉ; giữ chứng từ lương, thuế, BHXH theo luật (ít nhất 10 năm cho chứng từ kế toán). Ứng viên không trúng tuyển: xóa sau 30 ngày, trừ khi đồng ý lưu 12 tháng (đề xuất — `retention-schedule.md` R12–R14) |
| Quyền, liên hệ | Như mục A.7; đầu mối `[…]` |
