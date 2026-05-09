# 講義ノートAI

講義の録音ファイルをアップロードすると、Gemini APIを使って**文字起こし・要約・要点**を自動生成するスマホ対応Webアプリです。

## セットアップ

### 1. APIキーの取得

1. [Google AI Studio](https://aistudio.google.com/apikey) にアクセス
2. 「APIキーを作成」をクリック
3. 生成されたキーをコピー

### 2. アプリの起動

**ローカル:**
- `index.html` をブラウザ（Chrome / Edge推奨）で開く

**GitHub Pages:**
- リポジトリの Settings → Pages → Branch: main → Save
- 表示されたURLにアクセス

### 3. 初回設定

1. 画面に表示されるモーダルにAPIキーを入力し「保存」
2. 「保存先フォルダを変更」から、ノートの保存先フォルダを選択

## 使い方

1. 講義名を入力（任意）
2. 音声ファイルを選択（MP3, WAV, AAC, OGG, FLAC対応）
3. 「実行」を押す
4. 文字起こし → 要約 → 要点が自動生成される
5. 各セクションの「コピー」ボタンでクリップボードにコピー可能
6. 結果は自動的にMarkdownファイルとして保存先フォルダに格納される

## ファイル構成

```
lecture-audio-ai/
├── index.html        # メインページ
├── style.css         # スタイルシート
├── main.js           # アプリケーションロジック
├── README.md         # 本ファイル
├── docs/
│   ├── SPEC.md       # 仕様書
│   ├── API_NOTES.md  # API仕様メモ
│   ├── TESTCASES.md  # テスト手順
│   ├── PROMPTS.md    # AI投入プロンプト記録
│   └── STATUS.md     # 進捗記録
└── screenshots/      # 動作証跡
```

## 注意事項

- APIキーはブラウザのlocalStorageに保存されます（リポジトリには含まれません）
- 個人情報・機密を含む音声はアップロードしないでください
- 音声ファイルは20MB以下を推奨します（短い音声から試してください）
