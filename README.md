# Sợi · Phòng Thí Nghiệm Vải 3D

Ứng dụng web tương tác mô phỏng vải 3D thời gian thực bằng **Three.js**, vật lý vải **Verlet / Position-Based Dynamics (PBD)** và shader **Fresnel** cho chất liệu vải mỏng, với giao diện 100% tiếng Việt.

## Tính năng chính
- **Mô phỏng vải 2 lớp trực tiếp:**
  - **Chân váy xếp ly:** Vật lý Verlet/PBD với gió động, va chạm giải phẫu 3D, tùy chỉnh trọng lượng vải (`gsm`) và độ đứng nếp ly.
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

## Nguồn tài sản 3D & Giấy phép
- **Mã nguồn:** Giấy phép **MIT** (xem [LICENSE](./LICENSE)).
- **Mô hình giải phẫu 3D (`public/models/mannequin.glb`):** Trích xuất và tối ưu từ bộ **Blender Studio — Human Base Meshes v1.4.1** (`GEO-body_female_realistic`, tác giả Dan Ulrich), phát hành theo giấy phép **CC0 1.0 Universal (Public Domain)**.
