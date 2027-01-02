# Aether Hunters · Dấu Ấn Tinh Tú

Bạn vào vai kiếm sĩ Kaito, theo đuổi cốt truyện của Làng Anh Đào hoặc tự do tìm sáu dấu ấn, săn quái và thách đấu năm boss thế giới. Game chạy trên trình duyệt hỗ trợ WebGL 2. Three.js r170 và three-vrm 3.6.0 đã có trong [src/vendor](./src/vendor); không cần tải từ CDN khi bắt đầu chơi.

## Chạy game

Trong thư mục game, chạy `node play.mjs` để mở game (mặc định là [localhost:4400](http://localhost:4400/)). Để chơi không tự tải lại khi sửa mã, chạy `node play.mjs --no-watch`. Không mở trực tiếp tệp HTML bằng giao thức file: vì trình duyệt sẽ chặn mô-đun 3D.

## Leo lên đảo Celestia trong thế giới mở

Nhấn **M** và chọn **CELESTIA** để đến chân cửa ở **(42, 56)**. Từ đây có hai đường lên đảo.

- **Parkour** — Rẽ phải lên cầu thang viền vàng. Dùng **WASD** lấy đà và nhấn **Space** một lần để nhảy theo mũi tên qua thùng gỗ, container, nóc xe và đèn. Cứ 10 lần nhảy có một bệ nghỉ màu xanh ngọc. Nếu rơi quá 6 m, bạn sẽ quay lại mốc vừa qua. Sau bệ 100, đi thẳng lên đảo phía nam.
- **Dịch chuyển** — Đi thẳng lên cầu thang đá, nhấn **E** để mở cửa rồi bước qua như cũ. Bạn sẽ tới quảng trường trên đảo trung tâm.

![Cửa Celestia và lối parkour bên phải](./docs/celestia-parkour.jpg)

**Bám mép bằng hai tay** — Hướng nhân vật về phía bệ cao hơn và nhảy bằng **Space**. Nếu hụt một chút, nhân vật tự cất kiếm, bám mép bằng cả hai tay, kéo người lên rồi đặt chân lên bệ. Bạn không cần nhấn thêm phím. Nếu mép quá xa hoặc bạn chỉ chạm vào góc hẹp, nhân vật vẫn rơi.

![Bật nhảy, bám mép, kéo người và đặt chân lên thùng](./docs/celestia-ledge.jpg)

Đảo trung tâm Celestia rộng 640 m theo đường kính. Sáu cây cầu nối quảng trường với các đảo xung quanh. Bạn có thể đi giữa những cụm sồi, thông, đa và cổ thụ trên cả bảy đảo.

![Các cụm cây quanh quảng trường và những cây cầu nối đảo ở Celestia](./docs/celestia-groves.jpg)

## Sky Parkour · Thành phố trên mây

Chọn **Sky Parkour** trên màn hình chính hoặc **Expand → Sky Parkour** khi đang đi bộ. Thế giới RPG tạm dừng trong lúc bạn điều khiển cáo phi công. Mỗi đường leo có mốc và kỷ lục riêng trong trình duyệt.

| Đường leo | Độ khó | Số lần nhảy | Mốc lưu |
| --- | --- | ---: | --- |
| Đồi Đón Gió | Vừa | 144 | Mỗi 8 bệ |
| Dốc Hoàng Hôn | Khó | 216 | Mỗi 9 bệ |
| Đỉnh Nguyệt Thực | Cực khó | 300 | Mỗi 10 bệ |

- Dùng **WASD** hoặc phím mũi tên để di chuyển, **Space** để nhảy. Nhả phím di chuyển khi sắp đáp để hãm đà. Kéo chuột để nhìn quanh và nhấn **T** để nhìn thẳng. Trên màn hình cảm ứng, dùng cần bên trái và nút nhảy bên phải.
- Căn thời điểm với bệ tím trượt ngang. Nhảy ngay trên bệ đỏ trước khi nó vỡ. Nhấn nhảy trên bệ xanh lá để bật cao. Tâm xanh của bệ có thanh quét là chỗ đứng an toàn.
- Rơi hoặc nhấn **R** để quay lại mốc gần nhất. Nhấn **Esc** để tạm dừng và đổi đường. Sau khi về đích, bạn có thể đi dạo và tìm năm ngôi sao trong thành phố.
- Chạy `node scripts/build_parkour.mjs` để tạo bản chơi riêng **dist/Sky-Parkour.html**. Tệp này có thể mở trực tiếp trên trình duyệt hỗ trợ WebGL 2. Bản chơi riêng và bản trong RPG lưu tiến độ riêng.

## Đấu Trường Huấn Luyện

Chọn **Mở Rộng → Đấu Trường Huấn Luyện** hoặc nhấn **E** tại cổng ở tọa độ **(34, −48)**. Trong võ đài, đến gần cổng mang tên boss và nhấn **E**, hoặc bấm tên ở mục **Cổng boss** bên trái. Mỗi cổng khóa một đối thủ. Sau khi bị hạ, boss hồi sinh mạnh hơn sau 1,2 giây. Tắt **Khóa 1 Boss** để tiếp tục leo tầng.

| Tầng | Cổng | Boss | HP vòng đầu | Công |
| ---: | --- | --- | ---: | ---: |
| 15 | Xanh ngọc | Xeno Raven | 11.500 | 88 |
| 16 | Cam | Ma Vương Song Trảo | 14.200 | 102 |
| 17 | Xanh lam | Nữ Kiếm Sĩ Android | 17.600 | 118 |
| 18 | Tím | Nữ Hoàng Ma Giới | 22.000 | 136 |
| 19 | Vàng ở giữa | Dark Sun Gwyndolin | 32.000 | 175 |

Gwyndolin là boss mạnh nhất mỗi vòng. Khi còn nửa máu, boss dùng **Nhật Thực** và bắn bảy quả cầu mỗi đợt. Hãy ra khỏi vòng sáng trước khi đòn đánh phát nổ. **Bất Tử** mặc định bật để tập combo. Bạn có thể tắt để luyện né đòn.

![Đấu với Dark Sun Gwyndolin ở tầng 19](./docs/huan-luyen-gwyndolin.jpg)

## Săn thưởng và ghim điểm đến

Trên đất liền, nhấn **F2** hoặc bấm **Săn thưởng** để mở bảng của Hội Thợ Săn. Trò chơi tạm dừng khi bạn xem bảng, mở hành trang **I** hoặc vào cửa hàng.

![Bảng săn thưởng của Hội Thợ Săn](./docs/hoi-tho-san.jpg)

- Chọn **Nhận** để làm nhiệm vụ khi tiện hoặc **Nhận và dẫn đường** để theo dõi ngay. Khi đủ điều kiện, mở lại bảng và chọn **Nhận thưởng**.
- Đi theo mũi tên xanh ngọc. Cột sáng đánh dấu đích đến khi bạn tới gần. Khoảng cách tính theo đường thẳng, bạn tự chọn lối đi qua địa hình.
- Nhấn **M** hoặc bấm vào bản đồ nhỏ. Bấm vào vùng trống trên bản đồ đất liền để ghim đích đến. Giữ **Shift** khi bấm để ghim ngay trên một biểu tượng.
- Mỗi lần bạn có thể theo dõi một đích đến. Chọn **Bỏ ghim** để quay lại dấu ấn đang theo dõi. Đổi đích đến vẫn giữ tiến độ các nhiệm vụ đã nhận.

## Dệt sao

Chọn **Dệt sao** ở góc dưới bên phải màn hình đầu hoặc **Mở Rộng → Dệt sao** trong game. Thế giới tạm dừng trong lúc bạn giải đố.

![Thử thách nối sao Cánh bướm](./docs/det-sao.jpg)

- Bắt đầu từ ngôi sao vàng. Bấm lần lượt các sao kề nhau hoặc giữ và kéo qua các sao. Bạn có thể quay lại một ngôi sao nhiều lần nhưng mỗi đoạn chỉ được đi qua một lần.
- Nhấn **Z** để lùi một nét, **R** để vẽ lại, **H** để xem gợi ý. Nếu đường hiện tại không thể hoàn thành, gợi ý sẽ lùi vừa đủ và đánh dấu sao tiếp theo bằng vòng sáng trắng. Nhấn **Esc** để quay lại.
- Năm chòm sao lần lượt mở khóa năm màu cánh cho bướm tinh linh bay theo nhân vật. Mở **Cánh tinh linh** để đổi màu hoặc ẩn bướm. Chọn hình thoi phía dưới tên chòm sao để chơi lại.
- Màu cánh và các chòm đã hoàn thành được lưu riêng trong trình duyệt, kể cả khi bắt đầu hành trình mới. Tải lại trang sẽ đặt lại các nét đang vẽ.

## Biển Ngàn Buồm

Chọn **⚓ Biển Hải Tặc** trên màn hình đầu để cầm lái tàu Hải Âu Đỏ. Lối vào này tải hành trình đang có hoặc bỏ qua phim mở đầu nếu bạn chơi lần đầu. Khi đang ở đất liền, nhấn **M → Hải Tặc** rồi **E** tại [cổng bánh lái ở (-64, 144)](./docs/cong-hai-tac.jpg).

![Tàu Hải Âu Đỏ tiến về Cảng Gió Hát](./docs/bien-ngan-buom.jpg)

- Giữ **W** để đi thẳng tới Cảng Gió Hát. **A / D** để rẽ, **S** để phanh rồi lùi, **Shift + W** để tăng tốc. Kéo chuột để quan sát, cuộn để thu phóng, nhấn **T** để nhìn thẳng theo mũi tàu.
- Nhấn **Y** hoặc bấm **Đi trên boong** để thả neo. Dùng **WASD** để đi lại, **Space** để nhảy. Từ cạnh bánh lái, giữ **W** để xuống [boong chính](./docs/boong-hai-au-do.jpg), đi qua hai hàng đại bác và lên mũi tàu. Thân tàu dài 36 m, rộng gần 13 m ở giữa.
- Nhấn **Y** để cầm lái ngay hoặc đi đến bánh lái và nhấn **E**. Muốn rời tàu khi đang đi bộ, đến sát lan can rồi nhấn **E**.
- Nhấn **M** và chọn một đảo trên hải đồ. Xoay tàu theo mũi tên vàng đến khi mũi tên hướng lên. Chọn lại đảo để tắt dẫn đường.
- Khi thấy **Cập bờ**, nhấn **E** để lên bãi cát. Theo hướng mũi tên đến cột sáng vàng và nhấn **E** mở rương. Khi đang lái tàu ngoài khơi, nhấn **E** để xuống bơi. Khi bơi sát tàu, nhấn **E** để lên lại. Từ bất cứ đâu trong vùng biển, nhấn **Y** để trở về bánh lái.
- Sáu rương nằm ở Cảng Gió Hát, Đảo Hoa Mây, Núi Lửa Tro Đỏ, Vịnh Xương Trắng, Đền Mặt Trời và Thác Cầu Vồng. Trong năm lần mở rương đầu tiên, mỗi lần bạn nhận 120 XP và 2 tinh thể. Rương cuối cho 500 XP và 10 tinh thể.
- Nhấn **Rời Biển Hải Tặc** để về đất liền. Rương và phần thưởng được lưu cùng hành trình. Nếu lưu khi đang ở biển, **Tiếp tục hành trình** đưa bạn về cổng trên đất liền. **Biển Hải Tặc** đưa bạn lên tàu trước Cảng Gió Hát.

## Hành trình tinh tú

- Qua màn mở đầu, đi theo mũi tên vàng đến vòng cột đá phía đông làng. Nhấn **E** gần viên ngọc để nhận ấn **Hoa thức giấc**. Nhấn **N** để đọc ký ức và dùng điểm đầu tiên.
- Chọn một ấn trong nhật ký rồi chọn **Dẫn đường**, hoặc nhấn **M** và chọn biểu tượng ấn. Di chuột lên ấn để xem cổng gần nhất. Nhấn vào cổng để dịch chuyển.
- Hạ vệ binh trong rừng, thu thập bốn giọt sáng bên hồ, bay qua năm vòng gió trên núi và vượt hai đợt quái ở vùng dung nham. Sau năm ấn, chinh phục thử thách cuối ở Cấm Địa để nhận danh hiệu **Người Dẫn Sao** và +6 sát thương.
- Mỗi ấn và mỗi hai lần lên cấp cho một điểm thiên phú, tối đa 12. **Kiếm phong** tăng sát thương, **Thạch tâm** giảm sát thương nhận, **Phong hành** tăng hồi thể lực. Mỗi nhánh có bốn bậc.
- Trong **N → Hành trang**, dùng 2 gỗ và 1 tinh thể Aether để pha một bình. Có thể mang 5 bình. Nhấn **H** để hồi 45% máu tối đa, hồi chiêu 12 giây.

### Lưu và chơi tiếp

Game tự lưu sau màn mở đầu, khi đổi mục tiêu cốt truyện, nhận ấn, nâng thiên phú, dùng hoặc pha thuốc và định kỳ sau 10 giây chơi. Nhấn **N → Lưu ngay** để xem trạng thái. Bản lưu giữ tiến trình đã đạt, không giữ giữa đoạn phim hay giữa một thử thách di tích. Khi tải lại, Kaito đứng trên mặt đất.

Game lưu cả đích đến, rương đã mở trên đất liền, Tinh Hạch đã nhặt, chặng đường của từng Tinh Linh và cấp Thần Tượng. Bạn có thể tiếp tục bản lưu cũ. Những vật phẩm đã thu thập trước khi bản lưu ghi nhận tiến độ khám phá có thể xuất hiện lại.

Chọn **Tiếp tục hành trình** trên cùng trình duyệt, hồ sơ và địa chỉ (kể cả số cổng). Bản lưu nằm trong bộ nhớ trình duyệt, không đồng bộ sang thiết bị khác. **Hành trình mới** yêu cầu xác nhận trước khi thay thế bản lưu. Các chế độ thử `--test`, `--god` và `--lvl` dùng ô lưu tách biệt với chơi thường.

## Điều khiển

| Phím | Hành động |
|---|---|
| W A S D | Di chuyển theo hướng camera |
| Giữ chuột phải và kéo | Nhìn quanh nhân vật mà vẫn chạy theo hướng cũ. Thả ra để camera tự quay về. |
| Nhấp chuột phải | Xoay camera một vòng 360° khi đứng hoặc chạy. Nhấp lại để quay về sớm. |
| Nhấp chuột trái hoặc J | Đánh thường hoặc lao xuống khi đang lượn |
| Space | Nhảy |
| Shift | Lướt (tốn thể lực, bất tử ngắn) |
| 1 | Vòng xoáy kiếm |
| 2 | Sóng chấn động |
| 3 / Q, 4 / V | Thiên Long Trảm, Tinh Vân Thiên Giáng |
| E | Tương tác với di tích, cửa hoặc nhân vật. Khi có lời nhắc ở sofa hoặc giường khách sạn, nhấn để ngồi hoặc ngủ. Nhấn lại để đứng dậy. |
| B | Mở bảng động tác. Chọn Water để cầm ly, chọn lại để uống khi đứng hoặc ngồi. |
| 0 | Cất vật đang cầm |
| X / L | Ngồi xuống / nằm xuống trên mặt đất |
| M | Bản đồ, ghim điểm đến, theo dõi ấn, dịch chuyển |
| F2 | Săn thưởng và nhận quà |
| I | Hành trang và trang bị |
| P | Chọn nhân vật |
| O | Chụp ảnh |
| U / F3 | Thu gọn giao diện / bật tắt thông số hiệu năng |
| N | Nhật ký, thiên phú, hành trang, lưu game hoặc dừng thử thách |
| H | Uống thuốc |
| F / nhấn Space hai lần | Bay; Space lên, Ctrl hoặc X xuống, Shift tăng tốc |
| Giữ chuột trái và kéo | Đổi góc camera và hướng di chuyển theo WASD |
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
- **Thành phố Aether** nằm phía tây Hồ Ngọc Lam. Nhấn **M** và chọn **TP Aether** để đến thành phố. Trên các đại lộ có đèn tín hiệu và vạch sang đường. Chọn mức đồ họa **Vừa** trở lên để thấy xe chạy.
- **Vào tòa nhà** bằng cách đến biểu tượng cửa vàng trên bản đồ nhỏ, nhấn **E** hoặc bấm **Mở cửa** rồi đi qua cửa kính. Tầng trệt được tính là tầng 1. Mỗi tòa nhà có hai cửa đối diện nhau. Cửa đã mở hiện màu xanh ngọc. Đứng lệch khỏi ngưỡng rồi nhấn **E** để đóng từ trong hoặc ngoài.
- **Chọn tầng** tại biểu tượng **↕** màu xanh. Nhấn **E** gọi thang máy, chờ cửa mở, bước hẳn vào cabin rồi nhấn **E** lần nữa. Bấm nút tầng hoặc gõ số và nhấn **Enter**. Nhấn **Esc** để hủy. Tòa hai tầng tự đi đến tầng còn lại. Cầu thang bộ nối tầng 1 và 2.
- **Khám phá các tầng** theo bảng chỉ dẫn ở sảnh. Mỗi hàng cửa sổ ứng với một tầng có thể đến. Thử ghé khu văn phòng ở tầng 14 hoặc đài quan sát tầng 26 của Tập Đoàn Aether Dynamics. Khi lưu trong cabin đang di chuyển, bạn sẽ tiếp tục ở sảnh tầng đích.
- Quái phát hiện bạn trong tầm 18 đơn vị, báo đòn rồi mới tấn công, hãy lướt để né.
- Hạ quái nhận XP, lên cấp tăng máu tối đa và sát thương, có thể rơi Tinh thể Aether.
- Nhiệm vụ săn bắt tăng dần theo vòng, hoàn thành nhận thêm XP.

## Cài đặt (nút ⚙ hoặc Esc / Tab)

- **Cực cao** là mức mặc định. Game dựng cảnh ở tối đa 150% theo mỗi chiều, với giới hạn tổng số điểm ảnh bằng khung 4K và giới hạn kích thước của GPU. Mức này bật làm mịn theo viền, bóng tiếp xúc (SSAO), tầm nhìn 320 m và mật độ cỏ, hoa 100%.
- Khi **Tự giảm độ phân giải khi tụt FPS** đang bật ở mức Cực cao, game giảm phần lấy mẫu vượt độ phân giải màn hình trước. Khi tải nặng, bóng động tập trung quanh nhân vật ở 2048 thay vì 4096. Tắt tùy chọn này để giữ chất lượng tối đa khi chụp ảnh.
- Nhấn **F3** để xem FPS và độ phân giải dựng cảnh thực tế. Nếu máy chạy chậm, chọn **Đẹp & mượt (Tự động)** trong mục **Đồ họa**. Có thể chỉnh riêng MSAA, bóng và độ sắc nét.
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

## Mô hình boss huấn luyện

[Công cụ xử lý GLB](./scripts/optimize_training_bosses.mjs) đọc bản gốc trong `models/` và tạo bản dùng trong game ở `models/bosses/`. Các bản này đã được đóng gói lại, nén ảnh vật liệu, giảm số tam giác cho nữ kiếm sĩ và nữ hoàng, đồng thời sửa tỷ lệ phần mặt và rắn của Gwyndolin.

- [Xeno Raven](https://sketchfab.com/3d-models/xeno-raven-e444a88e999549d99eacb1ea0f8e04e4) của Henrique Naspolini, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
- [Lowpoly boss monster guy](https://sketchfab.com/3d-models/lowpoly-boss-monster-guy-4207171bc9b142638eec6751c541d37e) của Khyoocumber, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Blindfolded Android Swordswoman](https://sketchfab.com/3d-models/blindfolded-android-swordswoman-image-to-stl-54c48801db3a4f3aae9c7c9f76330bae) của Rohan Karim, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Dark Fantasy Demon Queen](https://sketchfab.com/3d-models/dark-fantasy-demon-queen-cf6d025aa12249c48eb6bd5058f8cfe7) của ItsKrish7, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Dark Sun Gwyndolin](https://sketchfab.com/3d-models/dark-sun-gwyndolin-518e87c13ae94c0da7b2f6a21d0e5487) của 9S, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Mô hình cỏ

Game dùng [meadow.glb](./models/grass/meadow.glb), được tách từ hai tệp gốc trong [models](./models). Từng cụm dùng chung hình học và vật liệu, bám theo tam giác địa hình và đung đưa theo gió. Có thể chỉnh **Cài đặt → Mật độ cỏ và hoa**.

- [Grass](https://sketchfab.com/3d-models/grass-6367d6fa23ca4db3baffd69eecbbfda5) — Asia Matusik, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Simple grass chunks](https://sketchfab.com/3d-models/simple-grass-chunks-eb4f6dc9d4e3455ea3435385faf58b60) — 3dhdscan, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Đã bỏ nền trưng bày, gom bụi cây, đổi hệ trục và kích thước, chỉnh pháp tuyến, thu nhỏ ảnh màu và chuyển vật liệu sang PBR có mặt nạ trong suốt. Chỉ khi cần tạo lại tệp mới phải có `sharp@0.35.5` và chạy `node scripts/extract_grass.mjs`; chơi game không cần cài thêm thư viện này.

## Kiểm thử

Chạy `node scripts/test_training_arena.mjs` để kiểm tra 19 tầng, năm cổng, hồi sinh và bản lưu. Khi máy chủ game đang chạy, dùng `node scripts/test_training_arena_browser.mjs` để kiểm tra phím E, mô hình và các nút chọn boss trên Chrome với `playwright-core`.

Chạy `node scripts/test_realm_portals.mjs` để kiểm tra tám cổng, địa hình, lái tàu, bơi, cập bờ và nhận thưởng trên sáu đảo.

Chạy `node scripts/test_celestia_ascent.mjs` để kiểm tra 100 bệ trên đường lên Celestia, tư thế nhảy, vị trí tay chân khi bám mép ở 30, 60 và 120 FPS và tính năng quay lại mốc khi rơi.

Khi máy chủ game đang chạy, dùng `node scripts/test_celestia_trees.mjs` để kiểm tra bốn mẫu cây trên Chrome, vị trí gốc cây, va chạm và chuyển cảnh tại bến phía nam. Bài kiểm tra dùng `playwright-core`.

Với Node.js 22.15+ hoặc 24+, chạy `node test-watch.mjs --once`, `node scripts/test_adventure.mjs`, `node scripts/test_star_trials.mjs` và `node scripts/test_adventure_save.mjs`. Các bài kiểm tra dùng thư viện có sẵn trong dự án.

Để thử trên Chrome với hồ sơ tạm, chạy máy chủ bằng `node play.mjs --no-open`, rồi chạy `node scripts/test_adventure_browser.mjs` khi có `playwright-core`. Có thể truyền địa chỉ máy chủ và đường dẫn đến `playwright-core/index.mjs` làm hai đối số.

Chạy `node scripts/test_field_guide.mjs "http://localhost:4400/?watch=0"` để thử săn thưởng, dẫn đường, lưu tiến độ khám phá và dịch chuyển khỏi đấu trường trên Chrome. Bài kiểm tra mô phỏng sự kiện hạ quái để kiểm tra tiến độ và phần thưởng.
