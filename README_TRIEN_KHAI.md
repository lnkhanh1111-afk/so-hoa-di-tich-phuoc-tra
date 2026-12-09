# Cổng Thông Tin Số Hóa Di Tích Lịch Sử Xã Phước Trà (TP. Đà Nẵng)

Dự án website số hóa **02 di tích lịch sử tiêu biểu trên địa bàn xã Phước Trà, thành phố Đà Nẵng** (UBND xã Phước Trà quản lý), thiết kế theo phong cách mỹ thuật di sản truyền thống (**sơn son thếp vàng & giấy dó cổ**) tham khảo mẫu `dinhtotdong.ditich.metatwin.vn`.

## 1. Hai di tích trên địa bàn xã Phước Trà

1. **Khu di tích lịch sử Căn cứ Khu ủy Khu V (Căn cứ Phước Trà)**
   - **Cấp xếp hạng:** Di tích Lịch sử - Văn hóa cấp Quốc gia (Quyết định số `281/QĐ-BT` ngày 24/3/1993), diện tích bảo vệ `15,69 ha`.
   - **Các hạng mục chính:** Nhà làm việc & Hầm chữ A đ/c Võ Chí Công, Hội trường Đại hội III (12/1973), Nhà trưng bày & Cụm Bia Tưởng niệm (Văn phòng Khu ủy, Ban Tuyên huấn, Thông tấn xã, Tiểu đoàn 10), khu ao cá – giếng nước chiến khu.
2. **Khu di tích lịch sử Khởi nghĩa Làng Ông Tía ("Lửa Trà Nô")**
   - **Cấp xếp hạng:** Di tích Lịch sử cấp Tỉnh – Thôn Trà Nhan, xã Phước Trà (chân núi Vin, bên sông Trà Nô, cách Căn cứ Khu ủy Khu V ~7,5 km về hướng Tây Nam).
   - **Sự kiện & dấu tích:** Cuộc khởi nghĩa đêm `13/3/1960` của đội tự vệ và 30 hộ đồng bào Mơ Nông với *"những tay rựa Trà Nô"*, Bia di tích Khởi nghĩa Làng Ông Tía, bến sông Trà Nô và dấu tích làng chiến đấu vùng cao.

## 2. Cấu trúc thư mục & Vận hành

- `index.html`, `css/styles.css`, `data/relics.js`, `js/*.js`, `assets/images/`: Website tĩnh hoàn toàn, không cần Node.js hay cơ sở dữ liệu.
- Nhấn đúp [mo-website.bat](file:///e:/Web/SoHoaDiTich/mo-website.bat) để chạy xem trước tại `http://localhost:8095/`.
- Dùng nút **Quản trị & QR** trên đầu trang để gắn tên miền UBND xã, in bộ bảng mã QR khổ A4 đặt tại 2 khu di tích, hoặc xuất tệp `data/relics.js` sau khi bổ sung ảnh thực địa.
