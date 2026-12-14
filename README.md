# Type Rush — Multiplayer Typing Racing 3D

A room-based 3D typing race for 2–10 players. The room creator is host; friends join with a six-character code.

## Requirements
- Node.js 18 or newer
- Internet access in the browser for the Three.js module and Google Fonts CDN

## Run locally
```bash
npm install
npm start
```
Open http://localhost:3000. To test multiplayer on the same computer, open another browser/incognito window. For friends on the same Wi-Fi, use your computer's LAN IP and port 3000.

## Deploy online
Deploy this folder to a Node.js host that supports persistent WebSocket connections (for example Render, Railway, or a VPS). Set the start command to `npm start`; the app reads `PORT` from the environment. Do not deploy this as a static-only site or a serverless function that cannot keep Socket.IO connections alive.

## Notes
- Rooms exist in server memory and disappear when empty or when the server restarts.
- This starter includes no accounts or persistent leaderboard.
- Progress is checked against the target phrase on the server, but this is a friendly-play prototype, not an anti-cheat system.

## V8 F1 Ultimate
- HUD vị trí, số, tiến độ; thông báo vượt xe.
- Chat phòng trực tiếp, tối đa 300 ký tự/tin; không lưu lịch sử trên server.
- Âm thanh động cơ tổng hợp Web Audio, bật bằng nút trên HUD.
- Bục vinh danh và bảng kết quả có thời gian hoàn thành.

## V9
Countdown 3-2-1-GO audio and server-validated Nitro: two consecutive correct words within 1500 ms, lasts 2000 ms, visual only. Click anywhere to unlock browser audio; sound button controls all sounds.

## V9.1 Finish Drift
Hiệu ứng trượt sau vạch đích, khói lốp và âm thanh phanh tổng hợp. Không thay đổi kết quả server.

## V9.2 Graphics
Đồ họa Canvas 2.5D, 4 môi trường và 4 mức chất lượng. Thiết lập lưu cục bộ, không ảnh hưởng tiến độ. Không cần tải asset ngoài. Backend và cơ chế drift V9.1 giữ nguyên.

## V9.3
Server chọn ngẫu nhiên một trong sáu môi trường mỗi trận. Sau drift, người về đích theo dõi người chưa hoàn thành, dùng nút trái/phải để đổi xe. Cấu hình chất lượng lưu trên trình duyệt.

## V9.4
Sau khi cán đích, chọn trực tiếp tay đua còn thi đấu trong bảng Spectator; nút trước/sau vẫn hoạt động.

## V9.5 Supercar Garage
Choose one of six stylized supercars before joining or change it in the waiting lobby. Server synchronizes model selection; all cars share the same typing mechanics.

V9.6: six generated transparent WebP sprites, local assets, synchronized paint effects. Paint presets apply image filters (not exact body-only recoloring).

## V9.7
Choose map and mode before creating a room. Random includes the original track and six new procedural locations. Time Attack uses a 5000-word shared pool and ranks completed words at timeout. Team Race assigns alternating teams at start and compares total completed words when all finish (ties possible). Even player count required at start. Maps are Canvas artwork, not photographs. Existing car assets retained.

## V9.9
Classic Race, Time Attack and Team Race only. Responsive mode cards and aligned room controls.
