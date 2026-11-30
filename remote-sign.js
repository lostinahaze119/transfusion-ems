/**
 * 新竹縣政府消防局 到院前緊急輸血系統 - 線上醫療指導醫師遠端簽名引擎 (remote-sign.js)
 * 支援雙表單遠端簽核：
 * - 【附表 2】輸血知情同意書 (targetType: 'consent')
 * - 【附表 4】輸血反應通知單 (targetType: 'reaction')
 * 架構規範：
 * - 一次性遠端簽名連結 (?signId=...&token=...)
 * - 斜紋防偽浮水印 + 白底 JPEG 自動壓縮 (<38,000 字元，確保低於 Google Sheets 50k 上限)
 * - iOS Safari / LINE 內建瀏覽器 302 轉址雙重容錯 + 切回 App 自動輪詢恢復
 */

(function () {
  const GAS_URL_KEY = 'hsinchu_transfusion_gas_url';
  const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbx7RrbjyD4SUDXCw2qGI6gZRMGMrKgsh1Pf6yBLpJpxlhMM-2IN5PVU-oS2n3IgXYsE/exec';

  const TARGETS = {
    consent: {
      storageKey: 'hsinchu_tx_pending_consent',
      sigSlotId: 'sig-consent-md',
      badgeId: 'md-remote-status-badge',
      timeId: 'md-remote-signed-time',
      linkBoxId: 'md-remote-link-box',
      linkInputId: 'md-remote-link-url',
      btnCreateId: 'btn-create-md-link',
      btnPollId: 'btn-poll-md-status',
      btnVoidId: 'btn-void-md-link',
      btnCopyId: 'btn-copy-md-link',
      btnLineId: 'btn-line-md-link',
      createBtnLabel: '<i class="fa-solid fa-link"></i> 產生線上醫導遠端簽名連結',
      placeholderText: '等待遠端回填，或點擊現場簽署',
      idleHint: '可產生一次性連結傳送給指導醫師於手機／LINE 遠端親簽，完成後自動回填',
      lineTitle: '到院前緊急輸血授權簽核（附表 2）',
      watermarkPrefix: '新竹縣輸血同意授權'
    },
    reaction: {
      storageKey: 'hsinchu_tx_pending_reaction',
      sigSlotId: 'sig-react-md',
      badgeId: 'react-remote-status-badge',
      timeId: 'react-remote-signed-time',
      linkBoxId: 'react-remote-link-box',
      linkInputId: 'react-remote-link-url',
      btnCreateId: 'btn-create-react-link',
      btnPollId: 'btn-poll-react-status',
      btnVoidId: 'btn-void-react-link',
      btnCopyId: 'btn-copy-react-link',
      btnLineId: 'btn-line-react-link',
      createBtnLabel: '<i class="fa-solid fa-link"></i> 產生輸血反應遠端簽名連結',
      placeholderText: '點擊簽署 (指導醫師)',
      idleHint: '可產生一次性連結傳送給指導醫師遠端確認處置與用藥醫囑，完成後自動回填上方醫師簽名欄',
      lineTitle: '到院前輸血反應處置授權簽核（附表 4）',
      watermarkPrefix: '新竹縣輸血反應處置授權'
    }
  };

  const pendingMap = { consent: null, reaction: null };
  const pollTimers = { consent: null, reaction: null };

  function getGasUrl() {
    return (localStorage.getItem(GAS_URL_KEY) || DEFAULT_GAS_URL || '').trim();
  }

  function setGasUrl(url) {
    localStorage.setItem(GAS_URL_KEY, (url || '').trim());
    updateGasStatusUI();
  }

  function updateGasStatusUI() {
    const badge = document.getElementById('gas-conn-badge');
    const url = getGasUrl();
    if (!badge) return;
    if (url) {
      badge.innerHTML = '<span style="color:#16a34a;">●</span> 雲端簽核已連線';
      badge.title = url;
    } else {
      badge.innerHTML = '<span style="color:#d97706;">●</span> 未設定 GAS 網址';
      badge.title = '請點擊雲端設定貼上 Google Apps Script Web App URL';
    }
  }

  /**
   * 產生白底 JPEG + 斜紋防偽浮水印，並確保字串長度 < 38,000 字元
   */
  function exportWatermarkedJpeg(sourceCanvas, watermarkText) {
    const specs = [
      { maxDim: 500, quality: 0.82 },
      { maxDim: 420, quality: 0.68 },
      { maxDim: 340, quality: 0.55 }
    ];

    for (let i = 0; i < specs.length; i++) {
      const { maxDim, quality } = specs[i];
      const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
      const w = Math.max(120, Math.round(sourceCanvas.width * scale));
      const h = Math.max(60, Math.round(sourceCanvas.height * scale));

      const tmp = document.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const ctx = tmp.getContext('2d');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(sourceCanvas, 0, 0, w, h);

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-16 * Math.PI / 180);
      ctx.font = `600 ${Math.max(10, Math.round(w * 0.028))}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.textAlign = 'center';
      ctx.fillText(watermarkText, 0, -10);
      ctx.fillText(watermarkText, 0, 22);
      ctx.restore();

      const dataUrl = tmp.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= 38000 || i === specs.length - 1) {
        return dataUrl;
      }
    }
    return sourceCanvas.toDataURL('image/jpeg', 0.55);
  }

  async function gasPost(payload) {
    const url = getGasUrl();
    if (!url) throw new Error('尚未設定 Google Apps Script Web App URL');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }

  async function gasGetStatus(signId, token) {
    const url = getGasUrl();
    if (!url) throw new Error('尚未設定 Google Apps Script Web App URL');
    const sep = url.includes('?') ? '&' : '?';
    const fullUrl = `${url}${sep}action=getSignStatus&signId=${encodeURIComponent(signId)}&token=${encodeURIComponent(token)}&_t=${Date.now()}`;
    const res = await fetch(fullUrl, { cache: 'no-store', redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  }

  function refreshKeyFieldsLockState() {
    const anyLocked = Object.values(pendingMap).some(p => p && (p.status === 'pending' || p.status === 'signed'));
    const ids = [
      'shared-case-id',
      'shared-patient-name',
      'shared-unit',
      'shared-source-hospital',
      'shared-target-hospital',
      'shared-md-doctor'
    ];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.readOnly = anyLocked;
        if (anyLocked) el.classList.add('field-locked');
        else el.classList.remove('field-locked');
      }
    });
  }

  function updateRemotePanelUI(type, state, shareUrl = '') {
    const cfg = TARGETS[type];
    const statusBadge = document.getElementById(cfg.badgeId);
    const linkBox = document.getElementById(cfg.linkBoxId);
    const linkInput = document.getElementById(cfg.linkInputId);
    const btnCreate = document.getElementById(cfg.btnCreateId);
    const btnVoid = document.getElementById(cfg.btnVoidId);
    const btnPoll = document.getElementById(cfg.btnPollId);

    if (!statusBadge) return;

    if (state === 'idle') {
      statusBadge.textContent = '待授權（可現場親簽或產生遠端連結）';
      statusBadge.className = 'remote-badge badge-idle';
      if (linkBox) linkBox.style.display = 'none';
      if (btnCreate) btnCreate.style.display = 'inline-flex';
      if (btnVoid) btnVoid.style.display = 'none';
      if (btnPoll) btnPoll.style.display = 'none';
    } else if (state === 'pending') {
      statusBadge.textContent = '等待線上指導醫師遠端簽名中...';
      statusBadge.className = 'remote-badge badge-pending';
      if (linkBox) linkBox.style.display = 'block';
      if (linkInput && shareUrl) linkInput.value = shareUrl;
      if (btnCreate) btnCreate.style.display = 'none';
      if (btnVoid) btnVoid.style.display = 'inline-flex';
      if (btnPoll) btnPoll.style.display = 'inline-flex';
    } else if (state === 'signed') {
      statusBadge.textContent = '已完成遠端親筆簽名（關鍵欄位已鎖定）';
      statusBadge.className = 'remote-badge badge-signed';
      if (linkBox) linkBox.style.display = 'none';
      if (btnCreate) btnCreate.style.display = 'none';
      if (btnVoid) btnVoid.style.display = 'inline-flex';
      if (btnPoll) btnPoll.style.display = 'none';
    }
    refreshKeyFieldsLockState();
  }

  function applySignatureToForm(type, sigDataUrl, signedAt, mdName) {
    const cfg = TARGETS[type];
    const hidden = document.getElementById(`${cfg.sigSlotId}-val`);
    if (hidden) hidden.value = sigDataUrl;

    const sigBlock = document.querySelector(`.sig-block[data-sig-id="${cfg.sigSlotId}"]`);
    if (sigBlock && sigDataUrl) {
      sigBlock.innerHTML = `<img src="${sigDataUrl}" alt="指導醫師遠端簽名" style="max-height: 82px; width: auto; object-fit: contain;">`;
    }

    const timeEl = document.getElementById(cfg.timeId);
    if (timeEl) {
      timeEl.textContent = signedAt ? `已於 ${signedAt} 完成遠端親筆授權簽核` : '已完成遠端親筆授權簽核';
    }

    if (mdName) {
      const mdInput = document.getElementById('shared-md-doctor');
      if (mdInput && !mdInput.value) mdInput.value = mdName;
    }

    updateRemotePanelUI(type, 'signed');
  }

  function stopPolling(type) {
    if (pollTimers[type]) {
      clearInterval(pollTimers[type]);
      pollTimers[type] = null;
    }
  }

  function voidPendingSign(type) {
    const cfg = TARGETS[type];
    stopPolling(type);
    pendingMap[type] = null;
    localStorage.removeItem(cfg.storageKey);

    const hidden = document.getElementById(`${cfg.sigSlotId}-val`);
    if (hidden) hidden.value = '';
    const sigBlock = document.querySelector(`.sig-block[data-sig-id="${cfg.sigSlotId}"]`);
    if (sigBlock) {
      sigBlock.innerHTML = `<div class="sig-placeholder"><i class="fa-solid fa-signature"></i><span>${cfg.placeholderText}</span></div>`;
    }
    const timeEl = document.getElementById(cfg.timeId);
    if (timeEl) timeEl.textContent = cfg.idleHint;

    updateRemotePanelUI(type, 'idle');
  }

  async function checkRemoteSignOnce(type) {
    const pending = pendingMap[type];
    if (!pending || !getGasUrl()) return;
    try {
      const res = await gasGetStatus(pending.signId, pending.token);
      if (res && res.result === 'success') {
        if (res.status === 'signed' && res.mdSignature) {
          stopPolling(type);
          pending.status = 'signed';
          pending.mdSignature = res.mdSignature;
          pending.mdSignedAt = res.mdSignedAt || '';
          localStorage.setItem(TARGETS[type].storageKey, JSON.stringify(pending));
          applySignatureToForm(type, res.mdSignature, res.mdSignedAt, res.mdDoctor);
        } else if (res.status === 'expired') {
          stopPolling(type);
          alert('遠端簽名連結已超過 24 小時效期，請重新產生連結。');
          voidPendingSign(type);
        }
      }
    } catch (err) {
      console.warn(`[Remote Sign Poll ${type}]`, err);
    }
  }

  function startPolling(type) {
    stopPolling(type);
    pollTimers[type] = setInterval(() => checkRemoteSignOnce(type), 4000);
  }

  function buildReactionExtraSummary() {
    const syms = [];
    for (let i = 1; i <= 6; i++) {
      const el = document.getElementById(`react-sym-${i}`);
      if (el && el.checked) {
        const txt = el.parentElement?.querySelector('span')?.textContent?.trim();
        if (txt) syms.push(txt);
      }
    }
    const rTime = document.getElementById('reaction-time')?.value || '未填';
    const rVol = document.getElementById('reaction-injected-vol')?.value || '未填';
    return `反應時間：${rTime} ｜ 已輸注量：${rVol} ｜ 徵候：${syms.length ? syms.join('、') : '疑似不良反應（待評估）'}`;
  }

  async function createRemoteLink(type) {
    if (!getGasUrl()) {
      openGasSettingsModal();
      alert('請先於設定視窗貼上 Google Apps Script Web App URL，才能產生遠端簽名連結。');
      return;
    }

    const cfg = TARGETS[type];
    const getVal = (id) => (document.getElementById(id)?.value || '').trim();
    const caseNo = getVal('shared-case-id') || '未填案號';
    const unit = getVal('shared-unit') || '未填分隊';
    const pName = getVal('shared-patient-name') || '無名氏';
    const pGender = getVal('shared-gender') || '男';
    const pAge = getVal('shared-age') ? getVal('shared-age') + '歲' : '年齡不詳';
    const sourceHosp = getVal('shared-source-hospital') || '供血責任醫院';
    const targetHosp = getVal('shared-target-hospital') || '受血責任醫院';
    const emtName = getVal('shared-paramedics') || '出勤 EMT-P';
    const mdDoctor = getVal('shared-md-doctor') || '';

    let consentTypeText = '本人同意';
    if (document.getElementById('consent-proxy')?.checked) consentTypeText = '家屬 / 法定代理人代簽';
    if (document.getElementById('consent-emergency')?.checked) consentTypeText = '危急重大緊急避難搶救（醫療法第60條）';

    const extraInfo = (type === 'reaction') ? buildReactionExtraSummary() : '';
    const signId = (type === 'reaction' ? 'TXRXN_' : 'TXSIG_') + Date.now();
    const token = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

    const btnCreate = document.getElementById(cfg.btnCreateId);
    if (btnCreate) {
      btnCreate.disabled = true;
      btnCreate.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 建立遠端連結中...';
    }

    try {
      const res = await gasPost({
        action: 'createSignRequest',
        signId,
        token,
        caseNo,
        unit,
        patientInfo: `${pName}（${pGender} / ${pAge}）`,
        sourceHospital: sourceHosp,
        targetHospital: targetHosp,
        consentType: consentTypeText,
        emtName,
        mdDoctor,
        targetType: type,
        extraInfo
      });

      if (!res || res.result !== 'success') {
        throw new Error(res?.message || '建立遠端簽核失敗');
      }

      const baseUrl = window.location.href.split('?')[0].split('#')[0];
      const shareUrl = `${baseUrl}?signId=${encodeURIComponent(signId)}&token=${encodeURIComponent(token)}&gas=${encodeURIComponent(getGasUrl())}`;

      pendingMap[type] = { signId, token, shareUrl, status: 'pending' };
      localStorage.setItem(cfg.storageKey, JSON.stringify(pendingMap[type]));

      updateRemotePanelUI(type, 'pending', shareUrl);
      startPolling(type);
    } catch (err) {
      alert('產生遠端簽名連結失敗：' + err.message);
    } finally {
      if (btnCreate) {
        btnCreate.disabled = false;
        btnCreate.innerHTML = cfg.createBtnLabel;
      }
    }
  }

  // =========================================================================
  // 醫師端：偵測 URL ?signId=...&token=... 切換為極簡遠端簽核介面
  // =========================================================================
  async function initRemoteSignerMode(signId, token, gasParam) {
    if (gasParam) setGasUrl(gasParam);

    const appMain = document.getElementById('main-app-shell');
    const remoteShell = document.getElementById('remote-signer-shell');
    if (appMain) appMain.style.display = 'none';
    if (remoteShell) remoteShell.style.display = 'block';

    const loadingBox = document.getElementById('remote-loading-box');
    const contentBox = document.getElementById('remote-signer-content');
    const errorBox = document.getElementById('remote-error-box');

    try {
      const res = await gasGetStatus(signId, token);
      if (!res || res.result !== 'success') {
        throw new Error(res?.message || '無法讀取遠端簽核案件');
      }

      if (loadingBox) loadingBox.style.display = 'none';

      if (res.status === 'signed') {
        if (errorBox) {
          errorBox.style.display = 'block';
          errorBox.innerHTML = `
            <div style="font-size: 36px; color: #16a34a; margin-bottom: 8px;"><i class="fa-solid fa-circle-check"></i></div>
            <h3>本案已完成遠端醫療指導簽核</h3>
            <p style="color:#6e6e73; margin-top:6px;">簽核時間：${res.mdSignedAt || '已存檔'}</p>
            <p style="color:#6e6e73; font-size:13px;">一次性連結已鎖定，無法重複覆蓋。您可以關閉此視窗。</p>
          `;
        }
        return;
      }

      if (res.status === 'expired') {
        if (errorBox) {
          errorBox.style.display = 'block';
          errorBox.innerHTML = `
            <div style="font-size: 36px; color: #d97706; margin-bottom: 8px;"><i class="fa-solid fa-clock"></i></div>
            <h3>遠端簽核連結已逾時失效</h3>
            <p style="color:#6e6e73; margin-top:6px;">請通知現場救護員重新產生新的簽核連結。</p>
          `;
        }
        return;
      }

      const targetType = res.targetType === 'reaction' ? 'reaction' : 'consent';
      const cfg = TARGETS[targetType];

      if (contentBox) contentBox.style.display = 'block';
      document.getElementById('rs-case-no').textContent = res.caseNo || '--';
      document.getElementById('rs-unit').textContent = res.unit || '--';
      document.getElementById('rs-patient').textContent = res.patientInfo || '--';
      document.getElementById('rs-hospitals').textContent = `${res.sourceHospital || '供血醫院'} → ${res.targetHospital || '受血醫院'}`;
      document.getElementById('rs-emt').textContent = res.emtName || '--';

      if (targetType === 'reaction') {
        document.getElementById('rs-badge').textContent = '附表 4｜輸血反應線上醫導簽核';
        document.getElementById('rs-title').textContent = '新竹縣政府消防局 到院前輸血不良反應處置授權';
        document.getElementById('rs-extra-label').textContent = '反應時程與臨床徵候';
        document.getElementById('rs-consent-type').textContent = res.extraInfo || '疑似輸血不良反應';
        document.getElementById('rs-auth-alert').innerHTML = `
          <strong>輸血反應處置授權說明：</strong>已確認現場立即停止輸血並以 0.9% N/S 維持靜脈通暢，依臨床徵候授權給予院前自備急救藥物（<strong>Epinephrine 0.3~0.5mg IM / Diphenhydramine 25~50mg IV / Dexamethasone 5~10mg IV / Acetaminophen</strong>），血袋與紫頭管封存送交受血醫院調查。
        `;
      } else {
        document.getElementById('rs-badge').textContent = '附表 2｜輸血同意書線上醫導簽核';
        document.getElementById('rs-title').textContent = '新竹縣政府消防局 到院前緊急輸血同意授權';
        document.getElementById('rs-extra-label').textContent = '同意書簽署情境';
        document.getElementById('rs-consent-type').textContent = res.consentType || '--';
      }

      const mdNameInput = document.getElementById('rs-md-name');
      if (mdNameInput && res.mdDoctor) mdNameInput.value = res.mdDoctor;

      // 初始化遠端專用觸控簽名板（支援 iOS Safari / LINE 防捲動）
      const canvas = document.getElementById('rs-sig-canvas');
      const blockScroll = (e) => { if (e.cancelable) e.preventDefault(); };
      canvas.addEventListener('touchstart', blockScroll, { passive: false });
      canvas.addEventListener('touchmove', blockScroll, { passive: false });

      const PadClass = window.SignaturePad || window.TouchSignaturePad;
      const pad = new PadClass(canvas, {
        backgroundColor: '#FFFFFF',
        penColor: '#0F172A',
        minWidth: 1.6,
        maxWidth: 3.6
      });

      function resizeRemoteCanvas() {
        const rect = canvas.parentElement.getBoundingClientRect();
        const dpr = Math.max(window.devicePixelRatio || 1, 1);
        const oldData = !pad.isEmpty() ? pad.toDataURL() : null;
        canvas.width = Math.max(280, Math.round(rect.width * dpr));
        canvas.height = Math.max(200, Math.round(rect.height * dpr));
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        pad.clear();
        if (oldData) {
          const img = new Image();
          img.onload = () => {
            const scale = Math.min(rect.width / img.width, rect.height / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, (rect.width - dw) / 2, (rect.height - dh) / 2, dw, dh);
          };
          img.src = oldData;
        }
      }

      setTimeout(resizeRemoteCanvas, 60);
      window.addEventListener('resize', resizeRemoteCanvas);

      document.getElementById('rs-btn-clear').addEventListener('click', () => pad.clear());

      document.getElementById('rs-btn-submit').addEventListener('click', async () => {
        if (pad.isEmpty()) {
          alert('請先於白色簽名區親筆簽名。');
          return;
        }
        const mdDoctor = (document.getElementById('rs-md-name')?.value || '').trim() || '線上醫療指導醫師';
        const nowStr = new Date().toLocaleString('zh-TW', { hour12: false });
        const watermark = `${cfg.watermarkPrefix}｜${res.caseNo || ''}｜${mdDoctor}｜${nowStr}`;
        const jpegData = exportWatermarkedJpeg(canvas, watermark);

        const btnSubmit = document.getElementById('rs-btn-submit');
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 傳送簽核中...';

        const payload = {
          action: 'submitMdSign',
          signId,
          token,
          mdDoctor,
          mdSignature: jpegData
        };

        let success = false;
        try {
          const postRes = await gasPost(payload);
          if (postRes && postRes.result === 'success') {
            success = true;
          } else {
            throw new Error(postRes?.message || '寫入失敗');
          }
        } catch (err) {
          for (let k = 0; k < 4; k++) {
            await new Promise(r => setTimeout(r, 900));
            try {
              const check = await gasGetStatus(signId, token);
              if (check && check.status === 'signed') {
                success = true;
                break;
              }
            } catch (e2) {}
          }
          if (!success) {
            try {
              await fetch(getGasUrl(), {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
              });
              for (let k = 0; k < 4; k++) {
                await new Promise(r => setTimeout(r, 900));
                const check = await gasGetStatus(signId, token);
                if (check && check.status === 'signed') {
                  success = true;
                  break;
                }
              }
            } catch (e3) {}
          }
        }

        if (success) {
          contentBox.style.display = 'none';
          errorBox.style.display = 'block';
          errorBox.innerHTML = `
            <div style="font-size: 42px; color: #16a34a; margin-bottom: 10px;"><i class="fa-solid fa-circle-check"></i></div>
            <h3>遠端醫療指導簽核已完成</h3>
            <p style="color:#6e6e73; margin-top:6px;">您的親筆簽名已安全回傳至現場救護端表單，可安心關閉此頁面。</p>
          `;
        } else {
          alert('傳送失敗，請確認網路狀態後再試一次。');
          btnSubmit.disabled = false;
          btnSubmit.innerHTML = '<i class="fa-solid fa-check"></i> 確認送出醫療指導簽核';
        }
      });
    } catch (err) {
      if (loadingBox) loadingBox.style.display = 'none';
      if (errorBox) {
        errorBox.style.display = 'block';
        errorBox.innerHTML = `<h3>載入失敗</h3><p style="color:#dc2626; margin-top:6px;">${err.message}</p>`;
      }
    }
  }

  // =========================================================================
  // GAS 設定視窗與事件綁定
  // =========================================================================
  function openGasSettingsModal() {
    const modal = document.getElementById('gas-settings-modal');
    const input = document.getElementById('gas-url-input');
    if (input) input.value = getGasUrl();
    if (modal) modal.style.display = 'flex';
  }

  function closeGasSettingsModal() {
    const modal = document.getElementById('gas-settings-modal');
    if (modal) modal.style.display = 'none';
  }

  function bindTargetControls(type) {
    const cfg = TARGETS[type];
    document.getElementById(cfg.btnCreateId)?.addEventListener('click', () => createRemoteLink(type));
    document.getElementById(cfg.btnPollId)?.addEventListener('click', () => checkRemoteSignOnce(type));
    document.getElementById(cfg.btnVoidId)?.addEventListener('click', () => {
      if (confirm('確定要解除鎖定並作廢目前的醫師遠端簽名／連結嗎？')) voidPendingSign(type);
    });
    document.getElementById(cfg.btnCopyId)?.addEventListener('click', () => {
      const url = document.getElementById(cfg.linkInputId)?.value || '';
      if (!url) return;
      navigator.clipboard?.writeText(url).then(() => alert('已複製遠端簽名連結，可貼給線上醫療指導醫師。'));
    });
    document.getElementById(cfg.btnLineId)?.addEventListener('click', () => {
      const url = document.getElementById(cfg.linkInputId)?.value || '';
      if (!url) return;
      const caseNo = document.getElementById('shared-case-id')?.value || '';
      const text = `【新竹縣消防局 ${cfg.lineTitle}】\n案號：${caseNo}\n請線上醫療指導醫師點擊下方一次性連結進行遠端簽名：\n${url}`;
      window.open(`https://line.me/R/msg/text/?${encodeURIComponent(text)}`, '_blank');
    });
  }

  // =========================================================================
  // 救護端：上傳整筆案件紀錄與全套 5 頁 PDF 至 Google 雲端硬碟
  // =========================================================================
  async function submitCaseToCloud() {
    if (!getGasUrl()) {
      openGasSettingsModal();
      alert('請先設定 Google Apps Script Web App URL，即可上傳歸檔至 Google 雲端硬碟。');
      return;
    }

    const btn = document.getElementById('btn-submit-cloud');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 產生 PDF 與上傳中...';
    }

    try {
      const data = typeof window.collectTransfusionPageData === 'function' ? window.collectTransfusionPageData() : {};
      const pdfBase64 = typeof window.generateAllTransfusionPdfBase64 === 'function'
        ? await window.generateAllTransfusionPdfBase64()
        : '';

      const remoteTokens = [];
      ['consent', 'reaction'].forEach(t => {
        if (pendingMap[t] && pendingMap[t].signId && pendingMap[t].token) {
          remoteTokens.push({ signId: pendingMap[t].signId, token: pendingMap[t].token });
        }
      });

      const mdStatus = (pendingMap.consent && pendingMap.consent.status === 'signed')
        ? '已遠端簽核'
        : (data.sigConsentMd ? '已現場簽核' : '未簽核');

      const res = await gasPost({
        action: 'submitRecord',
        recordId: 'TXREC_' + Date.now(),
        caseNo: data.caseNo,
        unit: data.unit,
        patientName: data.patientName,
        gender: data.gender,
        age: data.age,
        patientId: data.patientId,
        hospital: data.hospital,
        targetHospital: data.targetHospital,
        emtName: data.emtName,
        mdDoctor: data.mdDoctor,
        consentType: data.consentType,
        mdSignStatus: mdStatus,
        bagNo: data.bagNo,
        volume: data.volume,
        reactionOccurred: data.reactionOccurred,
        pdfBase64,
        remoteTokens
      });

      if (res && res.result === 'success') {
        alert(`歸檔成功！已寫入試算表第 ${res.sheetRow} 列，全套 PDF 已存入 Google 雲端硬碟。`);
      } else {
        throw new Error(res?.message || '雲端寫入失敗');
      }
    } catch (err) {
      alert('上傳雲端失敗：' + err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> 上傳雲端歸檔';
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    updateGasStatusUI();

    const params = new URLSearchParams(window.location.search);
    const signId = params.get('signId');
    const token = params.get('token');
    const gasParam = params.get('gas');

    if (signId && token) {
      initRemoteSignerMode(signId, token, gasParam);
      return;
    }

    ['consent', 'reaction'].forEach(type => {
      const cfg = TARGETS[type];
      try {
        const saved = JSON.parse(localStorage.getItem(cfg.storageKey) || 'null');
        if (saved && saved.signId && saved.token) {
          pendingMap[type] = saved;
          if (saved.status === 'signed' && saved.mdSignature) {
            applySignatureToForm(type, saved.mdSignature, saved.mdSignedAt, '');
          } else {
            updateRemotePanelUI(type, 'pending', saved.shareUrl);
            checkRemoteSignOnce(type);
            startPolling(type);
          }
        } else {
          updateRemotePanelUI(type, 'idle');
        }
      } catch (e) {
        updateRemotePanelUI(type, 'idle');
      }
      bindTargetControls(type);
    });

    const checkAllPending = () => {
      ['consent', 'reaction'].forEach(type => {
        if (pendingMap[type] && pendingMap[type].status !== 'signed') {
          checkRemoteSignOnce(type);
          startPolling(type);
        }
      });
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkAllPending();
    });
    window.addEventListener('focus', checkAllPending);
    window.addEventListener('pageshow', checkAllPending);

    document.getElementById('btn-submit-cloud')?.addEventListener('click', submitCaseToCloud);
    document.getElementById('btn-open-gas-settings')?.addEventListener('click', openGasSettingsModal);
    document.getElementById('btn-close-gas-settings')?.addEventListener('click', closeGasSettingsModal);
    document.getElementById('btn-save-gas-settings')?.addEventListener('click', () => {
      const val = document.getElementById('gas-url-input')?.value || '';
      setGasUrl(val);
      closeGasSettingsModal();
    });
  });

  window.TransfusionRemoteSign = {
    exportWatermarkedJpeg,
    voidPendingSign
  };
})();
