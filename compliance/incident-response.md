> **BẢN SOẠN SẴN — không qua luật sư** (chủ sở hữu quyết định 2026-11-20). Chưa có giá trị pháp lý cho tới khi ký. Điền các ô `[…]`, tự đối chiếu Công báo và xử lý các điểm `[CẦN XÁC NHẬN]` trước khi ký, nộp hoặc công bố. Bản Word/PDF: thư mục `export/` (README §6).

# Quy trình xử lý sự cố, vi phạm dữ liệu cá nhân (issue #17)

## 0. Căn cứ

| Nghĩa vụ | Nội dung | Căn cứ |
|---|---|---|
| Thông báo A05 | Bên kiểm soát phát hiện vi phạm có thể gây hại quốc phòng, an ninh, trật tự, hoặc **xâm phạm tính mạng, sức khỏe, danh dự, nhân phẩm, tài sản của chủ thể** ⇒ thông báo cơ quan chuyên trách **chậm nhất 72 giờ kể từ khi phát hiện** | Luật 91/2025 Điều 23.1 |
| Bên xử lý | Thông báo bên kiểm soát **kịp thời** | Luật Điều 23.1 |
| Biên bản | Lập biên bản xác nhận vi phạm, phối hợp cơ quan chuyên trách | Luật Điều 23.2 |
| Trường hợp khác | Cũng thông báo khi dữ liệu bị dùng sai mục đích, quyền chủ thể không được bảo đảm | Luật Điều 23.3 |
| Nội dung thông báo | (a) mô tả vi phạm: thời gian, địa điểm, hành vi, tổ chức/cá nhân, loại và số lượng dữ liệu; (b) thông tin liên hệ DPO; (c) hậu quả có thể xảy ra; (d) biện pháp xử lý, giảm thiểu | NĐ 356 Điều 28.1 |
| Biểu mẫu, kênh | **Mẫu số 08**, gửi cơ quan chuyên trách hoặc qua Cổng thông tin quốc gia về bảo vệ DLCN | NĐ 356 Điều 28.2 |
| Báo chủ thể | Bắt buộc trong 72 giờ khi sự cố liên quan **dữ liệu vị trí hoặc sinh trắc học** (DiLiM có: GPS, vector khuôn mặt chấm công); thông báo công khai nếu không báo riêng được; lưu hồ sơ sự cố **≥ 05 năm** | NĐ 356 Điều 29 |
| Báo chủ thể (khác) | Luật không quy định chung cho dữ liệu sức khỏe; cơ quan xử phạt có thể buộc "thông báo, xin lỗi công khai" như biện pháp khắc phục. **Đề xuất: báo chủ thể** khi lộ sức khỏe, CCCD, ngân hàng. `[CẦN XÁC NHẬN]` | NĐ 330 Điều 5.5 |
| Chế tài | Không lập biên bản/bên xử lý không báo: 10–20 triệu; không báo A05: 20–40 triệu; **báo quá 72 giờ: 40–60 triệu**; không khoanh vùng, không phối hợp: 60–80 triệu | NĐ 330 Điều 54.1–4 |

Địa chỉ tiếp nhận: Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao (A05), Bộ Công an —
`[CẦN XÁC NHẬN]` địa chỉ, email, cổng điện tử hiện hành; kênh qua Công an tỉnh theo NĐ 392/2026.

## 1. Vai trò

| Vai trò | Người | Dự phòng | Liên hệ |
|---|---|---|---|
| Người quyết định (thông báo A05, báo chủ thể, công bố) | `[BAN GIÁM ĐỐC — HỌ TÊN]` | `[…]` | `[…]` |
| DPO — điều phối, soạn Mẫu 08 | `[HỌ TÊN]` | `[…]` | `[…]` |
| Trưởng kỹ thuật — khoanh vùng, điều tra | `[HỌ TÊN]` | `[…]` | `[…]` |
| Nhân sự (sự cố dữ liệu nhân viên) | `[HỌ TÊN]` | | |
| CSKH (sự cố dữ liệu khách, trả lời khách) | `[HỌ TÊN]` | | |
| Tư vấn pháp lý bên ngoài (nếu có thuê) | `[VĂN PHÒNG — HỌ TÊN]` | | |
| Nhà cung cấp | Cloudflare, DigitalOcean, Google, Anthropic… — kênh hỗ trợ/bảo mật ghi ở `processors-dpa.md` | | |

Mọi nhân viên: phát hiện hoặc nghi ngờ sự cố ⇒ báo DPO **ngay** qua `[KÊNH: nhóm Zalo/điện thoại khẩn]`, không
tự xóa dấu vết, không trao đổi với bên ngoài.

## 2. Quy trình

| Bước | Việc | Ai | Mốc (T0 = lúc phát hiện) |
|---|---|---|---|
| 1. Phát hiện, ghi nhận | Nhận báo cáo (nhân viên, cảnh báo hệ thống, nhà cung cấp, khách, bên ngoài). Mở bản ghi trong nhật ký sự cố (§4), ghi **T0** chính xác | DPO | T0 |
| 2. Khoanh vùng | Thu hồi quyền/khóa API, xoay secret trong Doppler, chặn URL công khai, cách ly máy, tạm tắt tính năng; giữ log, ảnh chụp bằng chứng | Trưởng kỹ thuật | ≤ T0 + 4 h |
| 3. Đánh giá | Loại dữ liệu (có D3? vị trí/sinh trắc?), số chủ thể, số bản ghi, app, bên nhận, nguyên nhân, dữ liệu đã bị dùng chưa, có thuộc Luật Điều 23.1 không | DPO + kỹ thuật | ≤ T0 + 24 h |
| 4. Quyết định thông báo | Thuộc Điều 23.1 hoặc chưa chắc ⇒ **thông báo** (nghi ngờ thì báo). Lập biên bản xác nhận vi phạm (Luật Điều 23.2) | Người quyết định | ≤ T0 + 36 h |
| 5. Thông báo A05 | Gửi Mẫu số 08 (§3) — có thể gửi thông tin ban đầu và bổ sung sau `[CẦN XÁC NHẬN]` | DPO | **≤ T0 + 72 h** |
| 6. Thông báo chủ thể | Bắt buộc với vị trí/sinh trắc học (≤ 72 h); đề xuất với sức khỏe, CCCD, ngân hàng; kênh: Zalo OA/SMS/email/thông báo công khai | CSKH/Nhân sự | ≤ T0 + 72 h |
| 7. Khắc phục | Sửa nguyên nhân gốc; yêu cầu bên nhận xóa; đổi mật khẩu/khóa; bổ sung kiểm soát; cập nhật DPIA nếu thay đổi xử lý | Kỹ thuật | Theo kế hoạch |
| 8. Lưu hồ sơ, rút kinh nghiệm | Đóng bản ghi nhật ký, đính kèm biên bản, thông báo đã gửi, phản hồi A05; họp rút kinh nghiệm trong 14 ngày; lưu **≥ 05 năm** (R22) | DPO | ≤ T0 + 30 ngày |

Bên xử lý (nhà cung cấp) báo sự cố cho DiLiM ⇒ T0 là lúc DiLiM nhận thông báo `[CẦN XÁC NHẬN]`.

## 3. Mẫu nội dung thông báo (chuyển vào Mẫu số 08 khi gửi)

```text
THÔNG BÁO VI PHẠM QUY ĐỊNH BẢO VỆ DỮ LIỆU CÁ NHÂN
Kính gửi: Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao – Bộ Công an

1. Bên kiểm soát: Công ty cổ phần DiLi Supplement, MST 0317563019, địa chỉ 50 đường số T21, Khu The Manhattan Glory — Dự án Khu dân cư và công viên Phước Thiện, Phường Long Bình, Thành phố Thủ Đức, Thành phố Hồ Chí Minh, Việt Nam, người đại diện: bà Đặng Thị Trà My, Giám đốc.
2. Đầu mối bảo vệ dữ liệu cá nhân: [HỌ TÊN], [CHỨC VỤ], [EMAIL], [SĐT].
3. Mô tả vi phạm:
   - Thời điểm xảy ra (ước tính): […]; thời điểm phát hiện: [ngày giờ];
   - Địa điểm/hệ thống: [ứng dụng, máy chủ, nhà cung cấp, quốc gia];
   - Hành vi: [truy cập trái phép / lộ / mất / gửi nhầm / mã độc …];
   - Tổ chức, cá nhân liên quan: […];
   - Loại dữ liệu: [cơ bản: …; nhạy cảm: sức khỏe / sinh trắc học / vị trí / ảnh CCCD / ngân hàng …];
   - Số lượng chủ thể: […]; số bản ghi: […].
4. Hậu quả có thể xảy ra: [lừa đảo, mạo danh, ảnh hưởng danh dự, phân biệt đối xử …].
5. Biện pháp đã và sẽ thực hiện: [khoanh vùng …; thông báo chủ thể …; khắc phục …; thời hạn …].
6. Tài liệu kèm theo: biên bản xác nhận vi phạm; [log, ảnh chụp …].
                                    GIÁM ĐỐC Đặng Thị Trà My (ký, đóng dấu), [ngày giờ gửi]
```

Mẫu báo chủ thể (ngắn, tiếng Việt dễ hiểu): việc gì xảy ra, khi nào, dữ liệu nào của Anh/Chị, DiLiM đã làm gì,
Anh/Chị nên làm gì (vd. cảnh giác cuộc gọi giả mạo, không cung cấp OTP), đầu mối hỏi đáp `[EMAIL]`, điện thoại 0967 752 941.

## 4. Nhật ký sự cố

Lưu trong `dilim-privacy` (service — issue #2) hoặc bảng tính có kiểm soát truy cập tới khi service chạy.
Không ghi nội dung dữ liệu bị lộ, chỉ mô tả và số đếm.

| Trường | Ví dụ |
|---|---|
| `incident_id` | `INC-2026-001` |
| `detected_at` (T0), `occurred_at` (ước tính), `contained_at`, `closed_at` | ISO 8601, giờ VN |
| `reported_by` (vai trò, không cần tên) | `nhân viên CSKH` |
| `apps`, `providers` | `crm`, `cloudflare-r2` |
| `data_categories`, `data_class` | `customer_profile, health` · `D3` |
| `subjects_count`, `records_count` | `1240`, `1240` |
| `cause` | `URL R2 công khai bị lập chỉ mục` |
| `art23_applies` (có/không + lý do) | `có — sức khỏe` |
| `a05_notified_at`, `a05_reference` | |
| `subjects_notified_at`, `channel` | |
| `actions` | danh sách biện pháp + người + hạn |
| `decision_by` | vai trò |
| `attachments` | biên bản, Mẫu 08, phản hồi A05 |

## 5. Diễn tập (tình huống giả định)

**Tình huống.** Thứ Sáu 17:00, một nhà nghiên cứu bảo mật email cho CSKH: tệp "tài liệu sức khỏe" của khách
CRM mở được không cần đăng nhập qua đường dẫn công khai R2, kèm 3 đường dẫn mẫu. Giả định bucket có ~2.000 tệp
của ~1.500 khách. (Tình huống bám khoảng trống thật: `healthDocUrl` dựng từ `R2_PUBLIC_URL` —
`sensitive-data-inventory.md`.)

| Mốc | Diễn biến/việc cần làm | Người | Kết quả mong đợi |
|---|---|---|---|
| T0 = T6 17:00 | CSKH chuyển email cho DPO qua kênh khẩn | CSKH | DPO xác nhận nhận trong 15' |
| T0 + 0:30 | DPO mở `INC-…`, ghi T0; gọi trưởng kỹ thuật | DPO | Bản ghi nhật ký |
| T0 + 2 h | Tắt truy cập công khai bucket; đổi link sang URL ký; kiểm tra log truy cập R2 (ai đã tải, từ khi nào) | Kỹ thuật | Không còn truy cập công khai |
| T0 + 12 h | Đếm: số tệp, số khách, thời gian bị lộ, có bị công cụ tìm kiếm lập chỉ mục không; danh sách khách bị ảnh hưởng | Kỹ thuật + DPO | Số liệu cho §3 |
| T0 + 24 h (T7 17:00) | Đánh giá: dữ liệu sức khỏe (nhạy cảm), có thể xâm phạm danh dự ⇒ thuộc Điều 23.1. Hỏi tư vấn pháp lý nếu có thuê | DPO | Đề xuất thông báo |
| T0 + 30 h | Người quyết định duyệt; lập biên bản xác nhận vi phạm | Ban giám đốc | Biên bản ký |
| T0 + 48 h (CN 17:00) | Hoàn thiện Mẫu 08; soạn tin báo khách; yêu cầu nhà nghiên cứu xóa tệp đã tải | DPO, CSKH | Bản thông báo |
| T0 + 60 h (T2 05:00) | Gửi Mẫu 08 qua kênh A05 (cổng điện tử/email) — kiểm tra kênh làm việc được ngoài giờ | DPO | Có xác nhận gửi |
| T0 + 72 h (T2 17:00) | **Hạn chót**. Gửi tin báo khách (Zalo OA/SMS) | CSKH | Đã gửi, lưu bằng chứng |
| T0 + 7 ngày | Rà toàn bộ bucket khác; thêm kiểm tra tự động "không có bucket công khai chứa D3" | Kỹ thuật | |
| T0 + 14 ngày | Họp rút kinh nghiệm; cập nhật DPIA §7 R1, nhật ký đóng | DPO | Biên bản họp |

Câu hỏi đánh giá sau diễn tập: T0 có ghi đúng không? Ai không liên lạc được ngoài giờ? Kênh gửi A05 có hoạt
động cuối tuần không? Mất bao lâu để đếm số khách bị ảnh hưởng? Mẫu thông báo có cần sửa không?
