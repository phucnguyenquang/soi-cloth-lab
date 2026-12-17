# Sợi · Phòng Thí Nghiệm Vải 3D

Ứng dụng web tương tác mô phỏng vải 3D thời gian thực bằng **Three.js**, vật lý vải **Verlet / Extended Position-Based Dynamics (XPBD)** và shader **Fresnel** cho chất liệu vải mỏng, với giao diện 100% tiếng Việt.

## Tính năng chính
- **Mô phỏng vải 2 lớp trực tiếp:**
  - **Chân váy xếp ly:** Tích phân Verlet, ràng buộc XPBD với gió theo hướng bề mặt, tự va chạm giữa các đỉnh, va chạm giải phẫu 3D, tùy chỉnh trọng lượng vải (`gsm`) và độ đứng nếp ly.
  - **Vớ mỏng co giãn:** Shader Fresnel góc nghiêng theo độ dày sợi (`10 D – 120 D`), co giãn đàn hồi theo lực kéo, tạo vết rách khi vượt ngưỡng chịu lực, hỗ trợ **Hoàn tác rách** và **Khâu lại vải**.
- **8 chất liệu dệt tạo bằng thuật toán (Procedural PBR):**
  - *Vớ mỏng:* Đen mực, Trắng ngọc trai, Lưới đen mảnh, Ren hoa trắng.
  - *Chân váy:* Xám than sọc kem, Xanh rêu caro, Kem vải lanh, Đen lụa bóng.
- **Chế độ quan sát studio:** Soi cận cảnh sợi dệt (zoom tới `2.8×`), **Đèn rọi ngang** làm nổi vân sợi, **Lặng gió**, **Chế độ tập trung (Immersive)** và **Toàn màn hình**.

## Chạy cục bộ
```bash
npm install
npm run dev
```

## Kiểm thử
- `npm test` chạy 450 bước mô phỏng ở 90 Hz, kiểm tra cạp váy, kéo và thả, khôi phục, tiếp xúc giữa các đỉnh, rách và hoàn tác. Thời gian trung vị và phân vị 95 bao gồm cập nhật hình học, chưa gồm vẽ WebGL.
- `npm run build` kiểm tra TypeScript và tạo bản phát hành trong `dist/`.
- Tự va chạm được kiểm tra tại các đỉnh sau mỗi bước. Các cạnh hoặc mặt vẫn có thể xuyên nhau khi kéo nhanh hoặc gấp vải mạnh.

## Nguồn tài sản 3D & Giấy phép
- **Mã nguồn:** Giấy phép **MIT** (xem [LICENSE](./LICENSE)).
- **Mô hình giải phẫu 3D (`public/models/mannequin.glb`):** Trích xuất và tối ưu từ bộ **Blender Studio — Human Base Meshes v1.4.1** (`GEO-body_female_realistic`, tác giả Dan Ulrich), phát hành theo giấy phép **CC0 1.0 Universal (Public Domain)**.
