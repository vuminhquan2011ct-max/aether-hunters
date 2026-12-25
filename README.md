# Aether Hunters · Dấu Ấn Tinh Tú

Bạn vào vai kiếm sĩ Kaito, theo đuổi cốt truyện của Làng Anh Đào hoặc tự do tìm sáu dấu ấn, săn quái và thách đấu năm boss thế giới. Game chạy trên trình duyệt hỗ trợ WebGL 2. Three.js r170 và three-vrm 3.6.0 đã có trong [src/vendor](./src/vendor); không cần tải từ CDN khi bắt đầu chơi.

## Chạy game

Trong thư mục game, chạy `node play.mjs` để mở game (mặc định là [localhost:4400](http://localhost:4400/)). Để chơi không tự tải lại khi sửa mã, chạy `node play.mjs --no-watch`. Không mở trực tiếp tệp HTML bằng giao thức file: vì trình duyệt sẽ chặn mô-đun 3D.

## Hành trình tinh tú

- Qua màn mở đầu, đi theo mũi tên vàng đến vòng cột đá phía đông làng. Nhấn **E** gần viên ngọc để nhận ấn **Hoa thức giấc**. Nhấn **N** để đọc ký ức và dùng điểm đầu tiên.
- Chọn một ấn trong nhật ký rồi chọn **Dẫn đường**, hoặc nhấn **M** và chọn biểu tượng ấn. Di chuột lên ấn để xem cổng gần nhất. Nhấn vào cổng để dịch chuyển.
- Hạ vệ binh trong rừng, thu thập bốn giọt sáng bên hồ, bay qua năm vòng gió trên núi và vượt hai đợt quái ở vùng dung nham. Sau năm ấn, chinh phục thử thách cuối ở Cấm Địa để nhận danh hiệu **Người Dẫn Sao** và +6 sát thương.
- Mỗi ấn và mỗi hai lần lên cấp cho một điểm thiên phú, tối đa 12. **Kiếm phong** tăng sát thương, **Thạch tâm** giảm sát thương nhận, **Phong hành** tăng hồi thể lực. Mỗi nhánh có bốn bậc.
- Trong **N → Hành trang**, dùng 2 gỗ và 1 tinh thể Aether để pha một bình. Có thể mang 5 bình. Nhấn **H** để hồi 45% máu tối đa, hồi chiêu 12 giây.

### Lưu và chơi tiếp

Game tự lưu sau màn mở đầu, khi đổi mục tiêu cốt truyện, nhận ấn, nâng thiên phú, dùng hoặc pha thuốc và định kỳ sau 10 giây chơi. Nhấn **N → Lưu ngay** để xem trạng thái. Bản lưu giữ tiến trình đã đạt, không giữ giữa đoạn phim hay giữa một thử thách di tích. Khi tải lại, Kaito đứng trên mặt đất.

Chọn **Tiếp tục hành trình** trên cùng trình duyệt, hồ sơ và địa chỉ (kể cả số cổng). Bản lưu nằm trong bộ nhớ trình duyệt, không đồng bộ sang thiết bị khác. **Hành trình mới** yêu cầu xác nhận trước khi thay thế bản lưu. Các chế độ thử `--test`, `--god` và `--lvl` dùng ô lưu tách biệt với chơi thường.

## Điều khiển

| Phím | Hành động |
|---|---|
| W A S D | Di chuyển theo hướng camera |
| Click chuột trái hoặc J | Chém (tự nhắm quái gần nhất) |
| Space | Nhảy |
| Shift | Lướt (tốn thể lực, bất tử ngắn) |
| 1 | Vòng xoáy kiếm |
| 2 | Sóng chấn động |
| 3 / Q, 4 / V | Thiên Long Trảm, Tinh Vân Thiên Giáng |
| E | Tương tác với di tích, cửa hoặc nhân vật |
| M | Bản đồ, theo dõi ấn, dịch chuyển |
| N | Nhật ký, thiên phú, hành trang, lưu game hoặc dừng thử thách |
| H | Uống thuốc |
| F / nhấn Space hai lần | Bay; Space lên, Ctrl hoặc X xuống, Shift tăng tốc |
| Kéo chuột | Xoay camera tự do |
| Cuộn chuột | Zoom gần hoặc xa |
| Phím mũi tên | Xoay camera bằng bàn phím |
| C | Đổi góc nhìn (4 góc có sẵn) |
| R / Z | Rút hoặc cất kiếm |
| T | Đưa camera ra sau lưng nhân vật |
| Esc hoặc Tab | Cài đặt khi chơi; Tab bỏ qua hội thoại hoặc phim |
| Enter | Bắt đầu hoặc tiếp tục |

## Thế giới và quái thú

- Thế giới mở sinh theo chunk quanh người chơi, đi tới đâu địa hình nạp tới đó (núi, hồ, đồng hoa anh đào).
- Sáu vùng: Đồng Anh Đào, Rừng Bóng Đêm, Hồ Ngọc Lam, Đỉnh Sao Đá, Đất Dung Nham và Cấm Địa Thiên Đỉnh.
- **Hải Long Vương**: Nhấn **M → Deep Sea King** để tới Bến Bờ Hồ Ngọc Lam, rồi đi theo doi cát tới đấu trường. Boss cao khoảng 21 m, có hai giai đoạn chiến đấu. Có thể chém chân từ mặt đất hoặc bay lên tấn công thân trên. Camera tự lùi khi nhìn về phía boss.
- Thành Phố Aether: siêu đô thị đường kính 2 km ở phía tây Hồ Ngọc Lam, nối với Thương Cảng Ánh Sao bằng cầu đắp cao. Có tòa nhà kính, công viên, đại lộ có xe chạy, biển hiệu neon và đèn đường sáng lên về đêm, kính phản chiếu bầu trời theo giờ. Cổng dịch chuyển nhanh thứ bảy là TP Aether (mở bản đồ bằng phím M).
- **Vào nhà ở TP Aether:** đi bộ đến biểu tượng cửa vàng trên bản đồ nhỏ, nhấn **E** hoặc bấm **Mở cửa** rồi đi qua cửa kính. Mỗi tòa tháp có hai cửa đối diện nhau ở tầng trệt. Cửa đã mở hiện màu xanh ngọc. Đứng lệch khỏi ngưỡng rồi nhấn **E** để đóng từ trong hoặc ngoài. Bạn có thể ghé Cà phê Ban Mai, Nhà sách Mộc, Khách sạn Thiên Hà và Phòng tranh Lam.
- **Khám phá tầng 2:** tìm biểu tượng bậc thang vàng trên bản đồ nhỏ rồi đi bộ qua chiếu nghỉ. Hoặc đến chỗ **↕** màu xanh, nhấn **E** gọi thang máy, chờ cửa mở, bước hẳn vào cabin và nhấn **E** lần nữa. Khi nghe chuông và cửa mở, bước ra ở tầng mới. Tầng trên của bốn loại cửa hàng lần lượt là phòng trà và quầy bánh, phòng đọc, phòng suite và xưởng vẽ. Nếu lưu khi ở trong cabin, bạn sẽ tiếp tục ở sảnh thang máy của tầng gần nhất.
- Quái phát hiện bạn trong tầm 18 đơn vị, báo đòn rồi mới tấn công, hãy lướt để né.
- Hạ quái nhận XP, lên cấp tăng máu tối đa và sát thương, có thể rơi Tinh thể Aether.
- Nhiệm vụ săn bắt tăng dần theo vòng, hoàn thành nhận thêm XP.

## Cài đặt (nút ⚙ hoặc Esc / Tab)

- Đồ họa: mức chất lượng có sẵn (Thấp đến Cực cao), độ phân giải, khử răng cưa MSAA, chất lượng bóng, tầm nhìn thế giới, mật độ cỏ và hoa.
- Phong cách anime: số bậc đổ bóng toon, độ dày viền, ánh sáng viền, bloom, độ rực màu, tương phản, vignette.
- Môi trường: giờ trong ngày (bình minh, hoàng hôn, đêm có sao) và chế độ ngày đêm tự chạy.
- Camera: FOV, độ nhạy chuột, đảo trục dọc, độ bám, lệch vai, hiệu ứng tốc độ, rung màn hình.
- Cài đặt được lưu trong trình duyệt. Game tạm dừng khi bảng cài đặt đang mở.

## Đồi Thảo Nguyên Xanh

Qua cổng Thảo Nguyên Xanh ở (-118, -8), đi qua đại thụ rồi hướng về phía bắc để lên sống đồi giữa cối xay gió và hồ cao nguyên. Bốn cụm đồi dùng chung lưới địa hình cho mặt đất, bước chân nhân vật và vị trí cây cỏ. Sồi mọc thành cụm trong thung lũng, thông ở sườn cao, cỏ hoa và đá nhỏ dọc đường.

[Gói địa hình](./models/hills/meadow.glb) do [prepare_meadow_hills.mjs](./scripts/prepare_meadow_hills.mjs) tạo bằng Node.js và sharp. Giữ nguyên các tệp nguồn, thu nhỏ ảnh màu, tách phần phong cảnh và điều chỉnh tỉ lệ:

- [Druid Hills](https://sketchfab.com/3d-models/druid-hills-a18ed8415a544802895581c72bf842bb) — bilgehan.korkmaz, Sketchfab Standard. Lấy mẫu lại độ cao, hạ mép và điều chỉnh màu đồng cỏ.
- [Cloudy Mountain](https://sketchfab.com/3d-models/cloudy-mountain-f61d84c6534d4007accdeac35f433119) — Per's Scan Collection, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Tách vách núi, thay các lớp mây gốc bằng sương chuyển động.
- [Mountain And River Scroll](https://sketchfab.com/3d-models/mountain-and-river-scroll-dd37769bdc0148a988535f893d01c551) — Shahriar Shahrabi, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Bỏ chữ và nền giấy, xoay các dãy núi theo đường chân trời.
- [Realistic Tree](https://sketchfab.com/3d-models/realistic-tree-d989c0f801d847b9a74992ec4ddcfdfc) — Daniel, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Dùng bản tối ưu với kích thước và sắc lá riêng cho từng đại thụ. Cây nhỏ, cỏ và đá dùng chung các mẫu ghi nguồn ở phần Rừng Nguyên Sinh và Mô hình cỏ.

Kiểm thử bằng `node scripts/test_meadow_hills.mjs` khi máy chủ đang chạy trên cổng 4400 (cần Chrome và playwright-core).

## Rừng Nguyên Sinh

Cây gần người chơi dùng mô hình 3D, còn cây xa dùng [ảnh tán cây](./models/trees/forest_lod.png) kết xuất từ chính sáu mẫu cây. Các mô hình được tách khỏi cảnh gốc, ghép theo vật liệu, giảm số tam giác và thu nhỏ ảnh. Cỏ và đá được rải thành cụm theo địa hình. Nguồn dưới đây đều dùng giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):

- [Oak Trees](https://sketchfab.com/3d-models/oak-trees-d841c3bcc5324daebee50f45619e05fc) và [Ancient Tree](https://sketchfab.com/3d-models/ancient-tree-960fb92d7192458daeaf4282cc6193e2) — DJMaesen.
- [More Realistic Trees Free](https://sketchfab.com/3d-models/more-realistic-trees-free-b5b506fc4f5d4af9b546283bdf0c6a15) — Nicholas-3D.
- [Tree](https://sketchfab.com/3d-models/tree-66a8d0ef9b49415a9eaf6af216cb9bce) — SomeKevin.
- [Big Banyan Tree 3D Model Free](https://sketchfab.com/3d-models/big-banyan-tree-3d-model-free-730023dc312a45668e0734bf6c66c265) — iGauravRajput.
- [Pine Forest at Sunset](https://sketchfab.com/3d-models/pine-forest-at-sunset-bef89be6b189456095db79107045d726) — Jagobo.
- [Realistics Grass 06](https://sketchfab.com/3d-models/realistics-grass-06-b5956b7d4d1f4ff6ae1dd1320dab0d12) — Digital screen official; [Stones and Grass](https://sketchfab.com/3d-models/stones-and-grass-e73544a280c6418f918402d3e131e05b) — grewe.juergen.

Rừng dùng chung [meadow.glb](./models/grass/meadow.glb) từ hai mẫu cỏ ghi nguồn ở mục Mô hình cỏ và [pine_tree.glb](./models/trees/pine_tree.glb) từ bộ cây có sẵn. Để tạo lại các tệp riêng của rừng, chạy lần lượt [prepare_forest_trees.mjs](./scripts/prepare_forest_trees.mjs), [prepare_forest_grass.mjs](./scripts/prepare_forest_grass.mjs) và [bake_forest_lod.mjs](./scripts/bake_forest_lod.mjs) bằng Node.js. Chỉ bước tạo lại cần sharp, meshoptimizer, playwright-core và Chrome.

## Núi tuyết Frostveil

- [Snowy Mountain - Terrain](https://sketchfab.com/3d-models/snowy-mountain-terrain-9fa3c56fd32746bcb0e06cd2c4229ca0) của artfromheath, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): [địa hình gốc](./models/snowy_mountain_-_terrain.glb) được uốn thành tám đoạn quanh thung lũng và thu nhỏ ảnh màu.
- [Snowy Mountain](https://sketchfab.com/3d-models/snowy-mountain-09ed3babc1784b9a8a40b62d4f765f66) của James Lucas, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) **(chỉ sử dụng phi thương mại)**: [mô hình gốc](./models/snowy_mountain.glb) tạo bốn đỉnh xen kẽ.

Game giảm mật độ lưới, điều chỉnh độ cao và ghép chân núi vào nền tuyết khi tải, không sửa hai tệp gốc.

## Dragon Nemesis

Nhấn **M → Dragon Nemesis** để đến Đài Quan Sát Hắc Hỏa. Đi qua cổng đá vào đấu trường dung nham. Boss có hai giai đoạn, bốn chiêu và giữ nguyên tiến trình cùng phần thưởng đã nhận ở bản lưu cũ.

Game sử dụng [GLB gốc](./models/dragon_nemesis__the_infernal_wyrm.glb) của [6 (Atahan3D)](https://sketchfab.com/Atahan3D), [Dragon Nemesis // The Infernal Wyrm](https://sketchfab.com/3d-models/dragon-nemesis-the-infernal-wyrm-e2d20f8953f244bdb9df97e1b5ae1f1c), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Game tạo bộ xương, gán trọng số chuyển động cho giáp, kiếm, chân và áo choàng, chỉnh kích thước và hiệu ứng phát sáng khi chiến đấu. Kiểm thử bằng `node scripts/test_nemesis.mjs`.

## Mô hình Hải Long Vương

[Deep Sea King (Monster Form)](https://sketchfab.com/3d-models/deep-sea-king-monster-form-a990d44a702b464eb9269f92dd66dbb0) của LorisC93, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Game nạp trực tiếp [tệp GLB gốc](./models/deep_sea_king_monster_form.glb), chỉnh tỉ lệ, ẩn các lớp mặt trùng, điều chỉnh ánh sáng và điều khiển bộ xương khi chạy. Kiểm thử bằng `node scripts/test_sea_king.mjs`.

## Mô hình cỏ

Game dùng [meadow.glb](./models/grass/meadow.glb), được tách từ hai tệp gốc trong [models](./models). Từng cụm dùng chung hình học và vật liệu, bám theo tam giác địa hình và đung đưa theo gió. Có thể chỉnh **Cài đặt → Mật độ cỏ và hoa**.

- [Grass](https://sketchfab.com/3d-models/grass-6367d6fa23ca4db3baffd69eecbbfda5) — Asia Matusik, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Simple grass chunks](https://sketchfab.com/3d-models/simple-grass-chunks-eb4f6dc9d4e3455ea3435385faf58b60) — 3dhdscan, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Đã bỏ nền trưng bày, gom bụi cây, đổi hệ trục và kích thước, chỉnh pháp tuyến, thu nhỏ ảnh màu và chuyển vật liệu sang PBR có mặt nạ trong suốt. Chỉ khi cần tạo lại tệp mới phải có `sharp@0.35.5` và chạy `node scripts/extract_grass.mjs`; chơi game không cần cài thêm thư viện này.

## Kiểm thử

Với Node.js 22.15+ hoặc 24+, chạy `node test-watch.mjs --once`, `node scripts/test_adventure.mjs`, `node scripts/test_star_trials.mjs` và `node scripts/test_adventure_save.mjs`. Các bài kiểm tra dùng thư viện có sẵn trong dự án.

Để thử trên Chrome với hồ sơ tạm, chạy máy chủ bằng `node play.mjs --no-open`, rồi chạy `node scripts/test_adventure_browser.mjs` khi có `playwright-core`. Có thể truyền địa chỉ máy chủ và đường dẫn đến `playwright-core/index.mjs` làm hai đối số.
