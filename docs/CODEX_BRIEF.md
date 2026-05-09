# Codex Implementation Brief — 講義音声ノートAI

## Goal
Build a mobile-friendly single-page web app that transcribes and summarizes lecture audio using Gemini API. Frontend only (HTML + CSS + JS), deployed on GitHub Pages.

## Reference Files
- `docs/SPEC.md` — Full specification (screens, user flow, error handling)
- `docs/API_NOTES.md` — Gemini API details (endpoint, request format, prompts)

## Design Reference
Take CSS design cues from VibeVoice demo (`C:\Codex\skill\VibeVoice-main\demo\web\index.html`):
- CSS custom properties (variables) for theming
- Clean card-based layout with border-radius: 20px, subtle shadows
- Responsive breakpoint at 720px
- Monospace font for output/log areas
- Smooth transitions on interactive elements

BUT adapt the color scheme: use neutral grays + single blue accent (not purple). No emojis, no decorative icons.

## Files to Create

### 1. `index.html`
- Semantic HTML5 structure
- Links to `style.css` and `main.js`
- Sections: header, API key modal, input area, results area
- Meta viewport for mobile

### 2. `style.css`
- CSS variables: `--bg`, `--surface`, `--accent` (blue), `--text-primary`, `--text-muted`
- Mobile-first responsive (min-width: 375px works, breakpoint at 640px)
- Card layout with shadow
- Button states (hover, active, disabled, loading)
- Result sections with copy button positioning
- Loading spinner (CSS only)
- Modal overlay for API key settings
- Font: system font stack (no external fonts)

### 3. `main.js`
All application logic. Structure as an IIFE or module.

#### API Key Management
```javascript
// localStorage key: 'gemini_api_key'
// On page load: check if key exists, if not show modal
// Modal: input (type=password), save button, delete button
// Save: localStorage.setItem('gemini_api_key', value)
```

#### Core Flow
```javascript
// 1. User selects audio file via <input type="file" accept="audio/*">
// 2. Display file name and size
// 3. User clicks "実行" button
// 4. Validate: API key exists, file selected, file < 20MB
// 5. Read file as base64 (FileReader.readAsDataURL, strip prefix)
// 6. Call Gemini API for transcription
// 7. Display transcription result
// 8. Call Gemini API for summary (using transcription text)
// 9. Display summary and key points
```

#### Gemini API Call
```javascript
async function callGemini(apiKey, parts) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({ contents: [{ parts }] })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new APIError(response.status, err);
  }
  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}
```

#### Transcription Request
```javascript
const parts = [
  { text: 'この音声を正確に文字起こししてください。話者の発言をそのまま全文テキストとして出力してください。句読点や改行を適切に入れてください。' },
  { inlineData: { mimeType: file.type || 'audio/wav', data: base64Data } }
];
```

#### Summary Request
```javascript
const parts = [
  { text: `以下の文字起こしテキストを分析し、次の形式で出力してください。\n\n【要約】\n3行以内で内容を要約してください。\n\n【要点】\n重要なポイントを3〜5個の箇条書きで出力してください。各要点は1〜2文で簡潔にまとめてください。\n\n---\n${transcriptionText}` }
];
```

#### Copy Function
```javascript
async function copyToClipboard(text, buttonEl) {
  await navigator.clipboard.writeText(text);
  buttonEl.textContent = 'コピーしました';
  setTimeout(() => { buttonEl.textContent = 'コピー'; }, 2000);
}
```

#### Error Handling
Map HTTP status codes to Japanese error messages (see SPEC.md section 5).

#### MIME Type Detection
```javascript
function getAudioMimeType(file) {
  if (file.type && file.type.startsWith('audio/')) return file.type;
  const ext = file.name.split('.').pop().toLowerCase();
  const map = { mp3:'audio/mp3', wav:'audio/wav', aac:'audio/aac', ogg:'audio/ogg', flac:'audio/flac', aiff:'audio/aiff', m4a:'audio/mp4' };
  return map[ext] || 'audio/wav';
}
```

## UI Layout (top to bottom)

```
┌─────────────────────────────┐
│  講義ノートAI          [⚙]  │  ← header
├─────────────────────────────┤
│  講義名: [____________]     │
│  音声ファイル: [選択]        │
│  selected: lecture.mp3 1.2MB│
│  [      実行      ]        │
├─────────────────────────────┤
│  ⏳ 文字起こし中...          │  ← loading state
├─────────────────────────────┤
│  文字起こし          [コピー] │
│  ┌───────────────────────┐  │
│  │ 全文テキスト...        │  │
│  └───────────────────────┘  │
│  要約                [コピー] │
│  ┌───────────────────────┐  │
│  │ 3行要約...            │  │
│  └───────────────────────┘  │
│  要点                [コピー] │
│  ┌───────────────────────┐  │
│  │ ・要点1              │  │
│  │ ・要点2              │  │
│  │ ・要点3              │  │
│  └───────────────────────┘  │
├─────────────────────────────┤
│ ⚠ 個人情報・機密音声は      │
│   アップロードしないでください │
└─────────────────────────────┘
```

## Important Rules
- NO external dependencies (no React, no npm, no CDN libraries)
- NO emojis in the UI (use text labels only)
- API key MUST NOT be hardcoded anywhere
- All text in Japanese (UI labels, error messages, placeholders)
- File size validation before upload (reject > 20MB)
- Disable "実行" button during processing
- Show step-by-step progress: "文字起こし中..." → "要約生成中..." → complete
- Test with short audio first (30s-2min)
