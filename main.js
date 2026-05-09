(() => {
  'use strict';

  const STORAGE_KEY = 'gemini_api_key';
  const MODEL = 'gemini-2.5-flash';
  const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
  const MAX_FILE_SIZE = 20 * 1024 * 1024;
  const DIR_HANDLE_DB = 'lecture-notes-dir';

  // --- DOM refs ---
  const settingsBtn = document.getElementById('settingsBtn');
  const modal = document.getElementById('modal');
  const apiKeyInput = document.getElementById('apiKeyInput');
  const saveKeyBtn = document.getElementById('saveKeyBtn');
  const deleteKeyBtn = document.getElementById('deleteKeyBtn');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const audioFile = document.getElementById('audioFile');
  const fileInfo = document.getElementById('fileInfo');
  const executeBtn = document.getElementById('executeBtn');
  const statusSection = document.getElementById('statusSection');
  const statusText = document.getElementById('statusText');
  const resultSection = document.getElementById('resultSection');
  const transcriptionText = document.getElementById('transcriptionText');
  const summaryText = document.getElementById('summaryText');
  const keypointsText = document.getElementById('keypointsText');
  const errorToast = document.getElementById('errorToast');

  let selectedFile = null;

  // --- Toast ---
  let toastTimer = null;
  function showToast(message, duration) {
    clearTimeout(toastTimer);
    errorToast.textContent = message;
    errorToast.hidden = false;
    requestAnimationFrame(() => { errorToast.classList.add('show'); });
    toastTimer = setTimeout(() => {
      errorToast.classList.remove('show');
      setTimeout(() => { errorToast.hidden = true; }, 300);
    }, duration || 4000);
  }

  // --- API Key management ---
  function getApiKey() {
    return localStorage.getItem(STORAGE_KEY) || '';
  }

  function setApiKey(key) {
    localStorage.setItem(STORAGE_KEY, key.trim());
  }

  function deleteApiKey() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function openModal() {
    apiKeyInput.value = getApiKey();
    modal.hidden = false;
  }

  function closeModal() {
    modal.hidden = true;
  }

  settingsBtn.addEventListener('click', openModal);
  closeModalBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  saveKeyBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    if (!key) {
      showToast('APIキーを入力してください');
      return;
    }
    setApiKey(key);
    showToast('APIキーを保存しました');
    closeModal();
    updateExecuteBtn();
  });

  deleteKeyBtn.addEventListener('click', () => {
    deleteApiKey();
    apiKeyInput.value = '';
    showToast('APIキーを削除しました');
    updateExecuteBtn();
  });

  // --- File selection ---
  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  audioFile.addEventListener('change', () => {
    const file = audioFile.files[0];
    if (!file) {
      selectedFile = null;
      fileInfo.hidden = true;
      updateExecuteBtn();
      return;
    }
    selectedFile = file;
    fileInfo.textContent = file.name + ' (' + formatFileSize(file.size) + ')';
    fileInfo.hidden = false;
    updateExecuteBtn();
  });

  function updateExecuteBtn() {
    executeBtn.disabled = !selectedFile || !getApiKey();
  }

  // --- MIME type detection ---
  function getAudioMimeType(file) {
    if (file.type && file.type.startsWith('audio/')) return file.type;
    const ext = file.name.split('.').pop().toLowerCase();
    const map = {
      mp3: 'audio/mp3', wav: 'audio/wav', aac: 'audio/aac',
      ogg: 'audio/ogg', flac: 'audio/flac', aiff: 'audio/aiff',
      m4a: 'audio/mp4', webm: 'audio/webm'
    };
    return map[ext] || 'audio/wav';
  }

  // --- File to Base64 ---
  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        const base64 = dataUrl.split(',')[1];
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('ファイルの読み込みに失敗しました'));
      reader.readAsDataURL(file);
    });
  }

  // --- Gemini API ---
  function getErrorMessage(status) {
    switch (status) {
      case 401:
      case 403:
        return 'APIキーが無効です。設定を確認してください';
      case 400:
        return 'リクエストエラーが発生しました。音声ファイルの形式を確認してください';
      case 429:
        return 'APIの利用制限に達しました。しばらく待ってから再試行してください';
      case 500:
      case 502:
      case 503:
        return 'サーバーエラーが発生しました。再試行してください';
      default:
        return 'エラーが発生しました (HTTP ' + status + ')';
    }
  }

  async function callGemini(apiKey, parts) {
    const url = API_BASE + '/' + MODEL + ':generateContent';
    console.log('[API] Calling:', url);
    console.log('[API] Parts count:', parts.length);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({ contents: [{ parts: parts }] }),
        signal: controller.signal
      });

      clearTimeout(timeout);
      console.log('[API] Status:', response.status);

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.error('[API] Error body:', errBody);
        throw new Error(getErrorMessage(response.status) + '\n' + errBody);
      }

      const data = await response.json();
      console.log('[API] Response received');
      if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
        console.error('[API] Unexpected response:', JSON.stringify(data).slice(0, 500));
        throw new Error('APIから有効な応答が返りませんでした');
      }
      return data.candidates[0].content.parts[0].text;
    } catch (err) {
      clearTimeout(timeout);
      if (err.name === 'AbortError') {
        throw new Error('APIリクエストがタイムアウトしました（2分）。短い音声で再試行してください');
      }
      throw err;
    }
  }

  // --- Local folder save (File System Access API) ---
  let baseDirHandle = null;

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DIR_HANDLE_DB, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('handles'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveDirHandle(handle) {
    const db = await openDB();
    const tx = db.transaction('handles', 'readwrite');
    tx.objectStore('handles').put(handle, 'baseDir');
    return new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  }

  async function loadDirHandle() {
    const db = await openDB();
    const tx = db.transaction('handles', 'readonly');
    const req = tx.objectStore('handles').get('baseDir');
    return new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async function ensureBaseDir() {
    if (baseDirHandle) {
      const perm = await baseDirHandle.queryPermission({ mode: 'readwrite' });
      if (perm === 'granted') return baseDirHandle;
      const req = await baseDirHandle.requestPermission({ mode: 'readwrite' });
      if (req === 'granted') return baseDirHandle;
    }
    const saved = await loadDirHandle();
    if (saved) {
      const perm = await saved.queryPermission({ mode: 'readwrite' });
      if (perm === 'granted') { baseDirHandle = saved; return saved; }
      const req = await saved.requestPermission({ mode: 'readwrite' });
      if (req === 'granted') { baseDirHandle = saved; return saved; }
    }
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    baseDirHandle = handle;
    await saveDirHandle(handle);
    return handle;
  }

  function sanitizeFileName(name) {
    return name.replace(/[\\/:*?"<>|]/g, '-').trim() || '無題';
  }

  async function saveMarkdownToLocal(lectureName, transcription, summary, keypoints) {
    if (!('showDirectoryPicker' in window)) {
      downloadMarkdownFallback(lectureName, transcription, summary, keypoints);
      return;
    }
    try {
      const baseDir = await ensureBaseDir();
      const folderName = sanitizeFileName(lectureName || '無題');
      const subDir = await baseDir.getDirectoryHandle(folderName, { create: true });

      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const timeStr = now.toTimeString().slice(0, 5).replace(':', '');
      const fileName = folderName + '_' + dateStr + '_' + timeStr + '.md';

      const md = buildMarkdown(lectureName || '無題', transcription, summary, keypoints);
      const fileHandle = await subDir.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(md);
      await writable.close();
      showToast('保存しました: ' + folderName + '/' + fileName);
    } catch (err) {
      if (err.name === 'AbortError') return;
      console.error('Save failed:', err);
      downloadMarkdownFallback(lectureName, transcription, summary, keypoints);
    }
  }

  function buildMarkdown(title, transcription, summary, keypoints) {
    const now = new Date();
    const dateStr = now.toLocaleDateString('ja-JP');
    return '# ' + title + '\n\n' +
      '> 生成日時: ' + dateStr + ' ' + now.toLocaleTimeString('ja-JP') + '\n\n' +
      '---\n\n' +
      '## 文字起こし\n\n' + transcription + '\n\n' +
      '---\n\n' +
      '## 要約\n\n' + summary + '\n\n' +
      '---\n\n' +
      '## 要点\n\n' + keypoints + '\n';
  }

  function downloadMarkdownFallback(lectureName, transcription, summary, keypoints) {
    const md = buildMarkdown(lectureName || '無題', transcription, summary, keypoints);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFileName(lectureName || '無題') + '.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('ダウンロードしました: ' + a.download);
  }

  // --- Copy ---
  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetId = btn.getAttribute('data-target');
      const targetEl = document.getElementById(targetId);
      if (!targetEl) return;
      try {
        await navigator.clipboard.writeText(targetEl.textContent);
        btn.textContent = 'コピーしました';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = 'コピー';
          btn.classList.remove('copied');
        }, 2000);
      } catch (err) {
        showToast('コピーに失敗しました');
      }
    });
  });

  // --- Main execution ---
  function setStatus(message) {
    statusText.textContent = message;
    statusSection.hidden = false;
  }

  function hideStatus() {
    statusSection.hidden = true;
  }

  function showResults() {
    resultSection.hidden = false;
  }

  function hideResults() {
    resultSection.hidden = true;
  }

  function setProcessing(processing) {
    executeBtn.disabled = processing;
    if (processing) {
      executeBtn.textContent = '処理中...';
    } else {
      executeBtn.textContent = '実行';
      updateExecuteBtn();
    }
  }

  executeBtn.addEventListener('click', async () => {
    const apiKey = getApiKey();
    if (!apiKey) {
      openModal();
      return;
    }
    if (!selectedFile) {
      showToast('音声ファイルを選択してください');
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      showToast('ファイルサイズが大きすぎます（20MB以下にしてください）');
      return;
    }

    setProcessing(true);
    hideResults();

    try {
      // Step 1: Read file
      setStatus('音声ファイルを読み込み中...');
      const base64Data = await readFileAsBase64(selectedFile);
      const mimeType = getAudioMimeType(selectedFile);

      // Step 2: Transcription
      setStatus('文字起こし中...');
      const transcription = await callGemini(apiKey, [
        { text: 'この音声を正確に文字起こししてください。話者の発言をそのまま全文テキストとして出力してください。句読点や改行を適切に入れてください。' },
        { inlineData: { mimeType: mimeType, data: base64Data } }
      ]);
      transcriptionText.textContent = transcription;

      // Step 3: Summary
      setStatus('要約を生成中...');
      const lectureName = document.getElementById('lectureName').value.trim();
      const contextPrefix = lectureName ? '講義「' + lectureName + '」の文字起こしです。\n\n' : '';
      const summaryPrompt = contextPrefix +
        '以下の文字起こしテキストを分析し、次の形式で出力してください。\n\n' +
        '【要約】\n3行以内で内容を要約してください。\n\n' +
        '【要点】\n重要なポイントを3〜5個の箇条書きで出力してください。各要点は1〜2文で簡潔にまとめてください。\n\n' +
        '---\n' + transcription;

      const summaryResult = await callGemini(apiKey, [{ text: summaryPrompt }]);

      // Parse summary and keypoints
      const summaryMatch = summaryResult.match(/【要約】\s*([\s\S]*?)(?=【要点】)/);
      const keypointsMatch = summaryResult.match(/【要点】\s*([\s\S]*)/);

      summaryText.textContent = summaryMatch ? summaryMatch[1].trim() : summaryResult;
      keypointsText.textContent = keypointsMatch ? keypointsMatch[1].trim() : '';

      hideStatus();
      showResults();

      // Step 4: Auto-save to local folder
      setStatus('ノートを保存中...');
      await saveMarkdownToLocal(
        lectureName,
        transcription,
        summaryMatch ? summaryMatch[1].trim() : summaryResult,
        keypointsMatch ? keypointsMatch[1].trim() : ''
      );
      hideStatus();
    } catch (err) {
      hideStatus();
      console.error('[Error]', err);
      const msg = (err.name === 'TypeError' && err.message === 'Failed to fetch')
        ? '通信エラーが発生しました。接続を確認してください'
        : err.message;
      showToast(msg, 8000);
      transcriptionText.textContent = '';
      summaryText.textContent = '';
      keypointsText.textContent = '';
      resultSection.hidden = true;
    } finally {
      setProcessing(false);
    }
  });

  // --- Change folder button ---
  const changeFolderBtn = document.getElementById('changeFolderBtn');
  const folderPathEl = document.getElementById('folderPath');

  if (changeFolderBtn) {
    changeFolderBtn.addEventListener('click', async () => {
      if (!('showDirectoryPicker' in window)) {
        showToast('このブラウザではフォルダ選択に対応していません');
        return;
      }
      try {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        baseDirHandle = handle;
        await saveDirHandle(handle);
        folderPathEl.textContent = '保存先: ' + handle.name;
        showToast('保存先を変更しました: ' + handle.name);
      } catch (err) {
        if (err.name !== 'AbortError') showToast('フォルダ選択に失敗しました');
      }
    });
  }

  async function displaySavedFolder() {
    const saved = await loadDirHandle();
    if (saved && folderPathEl) {
      folderPathEl.textContent = '保存先: ' + saved.name;
      baseDirHandle = saved;
    }
  }

  // --- Init ---
  function init() {
    updateExecuteBtn();
    if (!getApiKey()) {
      openModal();
    }
    displaySavedFolder();
  }

  init();
})();
