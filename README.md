# 賽独楽（さいごま）

ダイスをコマのように回し、どんぶりの中でぶつけ合う目押しアクションゲーム。ブラウザだけで動きます。

遊ぶ：https://cadmium2525.github.io/saigoma/ （下の設定で公開したあと）

## 公開する（GitHub Pages・0円）

1. このリポジトリの **Settings → Pages** を開く
2. Source を「Deploy from a branch」、Branch を `main` / `/(root)` にして Save
3. 数分待つと上の URL で遊べる

ビルドは不要です。手元で試すときは `python3 -m http.server` を実行して `http://localhost:8000` を開きます（`index.html` を直接開くと動きません）。

## 操作

| 操作 | スマホ | キーボード |
| --- | --- | --- |
| 回転をためる | 指で円を描く | スペース連打 |
| 体当たり・よける | フリック | 矢印 / WASD |
| 必殺・目を止める | タップ | スペース |
| 一時停止 | 右上のボタン | Esc / P |

## 調整する場所

- 敵の強さ・順番：`js/sim.js` の `STAGES`（`hp` 体力、`atk` 攻撃、`iv` 攻撃の間隔、`tele` 予告の長さ）
- 必殺技の威力：`js/sim.js` の `special()`
- 目押しの速さ：`js/sim.js` の `reelPeriod()`
- 役の効果：`js/sim.js` の `role()`
- 色・模様：`js/view.js` の `SKIN` と `FLOORS`、`css/style.css` の先頭
- 音量：`js/audio.js` の `VOL`

文字を変えたときは、`fonts/` に入っていない漢字だけ端末の標準フォントで表示されます（使う文字だけに絞って軽くしているため）。

## ファイル

- `js/sim.js` 戦闘の計算 ／ `js/view.js` 3D表示 ／ `js/audio.js` 音 ／ `js/main.js` 進行と操作
- `audio/` 曲4・ジングル2・効果音40（MP3）
- `audio-src/` 曲と効果音の元データ（JSON）。曲は作曲アプリ「かなでる」の「JSON を貼り付け」で開いて直せます

## 使っているもの

- 音：[かなでる](https://github.com/cadmium2525/mp4mp3)（`daw/`）で作曲・書き出し
- 3D：[Three.js](https://threejs.org/) r180（MIT、`vendor/LICENSE.three.txt`）
- 書体：Dela Gothic One、Zen Kaku Gothic New（SIL Open Font License、`fonts/`）
