# BBX Controller

マイクから短い衝撃音を検出し、その波形・周波数特性をキック / スネア / ハイハットの3つのボタン入力へ変換するデスクトップアプリです。低・中・高の単純な周波数分割ではなく、帯域エネルギー比、スペクトル重心、スペクトル平坦度、ゼロ交差率、クレストファクターをドラム音色モデルと比較します。

解析窓は 1,024 サンプル（48 kHz入力で約21 ms）で、フレームごとのメモリ確保を避けてリアルタイム性を維持しています。

## デスクトップアプリとして起動

開発環境ではNode.js 18以降をインストールし、次を実行します。

```bash
npm install
npm start
```

Electronのデスクトップウィンドウとして起動し、マイク権限はBBX Controllerアプリ自身がOSへ要求します。

### Windows

```powershell
npm install
npm run dist:win
```

`dist` 内にインストーラーとポータブル版が生成されます。起動時にWindowsから確認された場合はマイクの利用を許可します。

### macOS

```bash
npm install
npm run dist:mac
```

`dist` 内に `.dmg`、`.zip`、`.app` が生成されます。初回起動時にBBX Controllerからマイク利用を確認されたら許可してください。

マイクが開始されない場合は、「システム設定 → プライバシーとセキュリティ → マイク」でBBX Controllerを有効にし、アプリを完全に終了してから開き直します。

Windows 11 / 10 でマイクが認識されない場合は、「設定 → プライバシーとセキュリティ → マイク」で、マイクへのアクセスとデスクトップアプリのアクセスを有効にしてください。

## 入力

- KICK: A キー
- SNARE: S キー
- HI-HAT: D キー

検出時はレンダラー内に `bbx-trigger` カスタムイベントも発火します。連携ロジックからは `event.detail` の `type`, `key`, `source`, `analysis`, `timestamp` を利用できます。`analysis` には判定確度と抽出した音響特徴が含まれます。現状はOS全体へ物理キーボード入力を送るものではありません。

## 確認

```bash
npm test
npm run build
```

配布用パッケージの利用者にはNode.jsは不要です。GitHub Actionsでは Windows、macOS、Linux の各環境で分類テスト、構文検査、スタンドアローンパッケージ生成を実行します。
