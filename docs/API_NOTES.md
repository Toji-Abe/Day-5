# API_NOTES.md — Gemini API 音声連携メモ

## 1. 使用モデル

- **モデルID**: `gemini-2.5-flash`
- **選定理由**: 安定版。音声入力対応。高速・低コスト
- **公式モデル一覧**: https://ai.google.dev/gemini-api/docs/models

### 非推奨モデル（使わない）
- `gemini-1.5-*` — 旧世代
- `gemini-2.0-*` — deprecated
- `gemini-3-*-preview` — プレビュー版（不安定の可能性）

---

## 2. エンドポイント

```
POST https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent
```

### 認証
- ヘッダー: `x-goog-api-key: YOUR_API_KEY`
- APIキー取得: https://aistudio.google.com/apikey

---

## 3. 音声送信方式: インラインBase64

20MB以下の音声はインラインで直接送信可能（Files API不要）。

### リクエスト構造

```json
{
  "contents": [{
    "parts": [
      { "text": "プロンプトテキスト" },
      {
        "inlineData": {
          "mimeType": "audio/mp3",
          "data": "<base64エンコード済み音声データ>"
        }
      }
    ]
  }]
}
```

### レスポンス構造

```json
{
  "candidates": [{
    "content": {
      "parts": [{ "text": "生成されたテキスト" }],
      "role": "model"
    }
  }]
}
```

取得パス: `response.candidates[0].content.parts[0].text`

---

## 4. 対応音声フォーマット

| 形式 | MIMEタイプ |
|------|-----------|
| WAV | `audio/wav` |
| MP3 | `audio/mp3` |
| AAC | `audio/aac` |
| OGG | `audio/ogg` |
| FLAC | `audio/flac` |
| AIFF | `audio/aiff` |

---

## 5. 制限事項

| 項目 | 制限値 |
|------|--------|
| インラインデータ上限 | 20MB（テキスト+音声合計） |
| 音声最大長 | 9.5時間 |
| トークン換算 | 1秒 = 32トークン（1分 = 1,920トークン） |
| 音声解像度 | 16 Kbps（内部ダウンサンプル） |
| マルチチャンネル | 自動的にシングルチャンネルに変換 |

---

## 6. プロンプト設計

### 文字起こし用プロンプト
```
この音声を正確に文字起こししてください。
話者の発言をそのまま全文テキストとして出力してください。
句読点や改行を適切に入れてください。
```

### 要約用プロンプト
```
以下の文字起こしテキストを分析し、次の2つを出力してください。

【要約】
3行以内で内容を要約してください。

【要点】
重要なポイントを3〜5個の箇条書きで出力してください。
各要点は1〜2文で簡潔にまとめてください。
```

---

## 7. 公式ドキュメント参照先

- 音声ガイド: https://ai.google.dev/gemini-api/docs/audio
- モデル一覧: https://ai.google.dev/gemini-api/docs/models
- APIキー取得: https://aistudio.google.com/apikey
- REST API: https://ai.google.dev/api/generate-content
