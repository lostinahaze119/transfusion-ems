/**
 * 新竹縣政府消防局 到院前緊急輸血評估與紀錄系統 (EMS Universal Transfusion System)
 * 核心互動邏輯與全域四表連動控制器 (transfusion-app.js)
 */

document.addEventListener('DOMContentLoaded', () => {
  console.log('[EMS Transfusion System] Initializing Universal Controller...');

  // =========================================================================
  // 1. 全域個案資料雙向自動連動引擎 (Shared Fields Engine)
  // =========================================================================
  const sharedInputs = document.querySelectorAll('[data-shared]');
  const syncInputs = document.querySelectorAll('[data-sync]');

  // 快取個案資料物件 (預設空白，留待救護員現場輸入或點選範例)
  const caseData = {
    caseId: '',
    patientName: '',
    gender: '男',
    age: '',
    patientId: '',
    unit: '',
    sourceHospital: '',
    paramedics: '',
    targetHospital: '',
    mdDoctor: ''
  };

  function syncAllFields(key, value) {
    caseData[key] = value;
    // 同步到 shared 欄位
    document.querySelectorAll(`[data-shared="${key}"]`).forEach(el => {
      if (el.value !== value) el.value = value;
    });
    // 同步到各表單內部 sync 欄位
    document.querySelectorAll(`[data-sync="${key}"]`).forEach(el => {
      if (el.value !== value) el.value = value;
    });
  }

  sharedInputs.forEach(input => {
    const key = input.getAttribute('data-shared');
    input.addEventListener('input', (e) => syncAllFields(key, e.target.value));
    input.addEventListener('change', (e) => syncAllFields(key, e.target.value));
  });

  syncInputs.forEach(input => {
    const key = input.getAttribute('data-sync');
    input.addEventListener('input', (e) => syncAllFields(key, e.target.value));
    input.addEventListener('change', (e) => syncAllFields(key, e.target.value));
  });

  // =========================================================================
  // 2. 頁籤導覽切換 (Tab Navigation System)
  // =========================================================================
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');
      if (!targetId) return;

      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPane = document.getElementById(targetId);
      if (targetPane) {
        targetPane.classList.add('active');
        // 平滑滾動至表單起點
        targetPane.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // =========================================================================
  // 3. 附表十 輸血知情同意書：意願選擇動態灰掉 (Consent Logic & Dynamic Disabled)
  // =========================================================================
  const radioPatient = document.getElementById('consent-patient');
  const radioProxy = document.getElementById('consent-proxy');
  const radioEmergency = document.getElementById('consent-emergency');

  const boxSigPatient = document.getElementById('box-sig-patient');
  const boxSigProxy = document.getElementById('box-sig-proxy');
  const boxEmergencyPostpone = document.getElementById('box-emergency-postpone');
  const chkPostponeSign = document.getElementById('chk-postpone-sign');

  function setSectionDisabled(container, disabled) {
    if (!container) return;
    if (disabled) {
      container.classList.add('is-disabled');
      container.querySelectorAll('input, select, textarea').forEach(el => {
        el.disabled = true;
      });
    } else {
      container.classList.remove('is-disabled');
      container.querySelectorAll('input, select, textarea').forEach(el => {
        el.disabled = false;
      });
    }
  }

  function updateConsentMode() {
    if (radioPatient && radioPatient.checked) {
      // 本人同意：啟用本人，灰掉家屬
      setSectionDisabled(boxSigPatient, false);
      setSectionDisabled(boxSigProxy, true);
      if (boxEmergencyPostpone) boxEmergencyPostpone.style.display = 'none';
      if (chkPostponeSign) chkPostponeSign.checked = false;
    } else if (radioProxy && radioProxy.checked) {
      // 家屬代簽：灰掉本人，啟用家屬
      setSectionDisabled(boxSigPatient, true);
      setSectionDisabled(boxSigProxy, false);
      if (boxEmergencyPostpone) boxEmergencyPostpone.style.display = 'none';
      if (chkPostponeSign) chkPostponeSign.checked = false;
    } else if (radioEmergency && radioEmergency.checked) {
      // 危急個案：兩者皆灰掉，展示危急註記
      setSectionDisabled(boxSigPatient, true);
      if (chkPostponeSign && chkPostponeSign.checked) {
        // 若勾選到院補簽，則開放家屬欄供補簽
        setSectionDisabled(boxSigProxy, false);
      } else {
        setSectionDisabled(boxSigProxy, true);
      }
      if (boxEmergencyPostpone) boxEmergencyPostpone.style.display = 'block';
    }
  }

  if (radioPatient) radioPatient.addEventListener('change', updateConsentMode);
  if (radioProxy) radioProxy.addEventListener('change', updateConsentMode);
  if (radioEmergency) radioEmergency.addEventListener('change', updateConsentMode);

  if (chkPostponeSign) {
    chkPostponeSign.addEventListener('change', () => {
      if (radioEmergency && radioEmergency.checked) {
        setSectionDisabled(boxSigProxy, !chkPostponeSign.checked);
      }
    });
  }

  // =========================================================================
  // 4. 附表四 外傷機轉與啟動指標 (依指示純勾選，不設即時計算器)
  // =========================================================================
  // =========================================================================
  // 5. 附表 1 器材點交表生命週期 (自由編輯 -> 領用鎖定 -> 申請解鎖修正 -> 繳回結案)
  // =========================================================================
  let equipItems = [
    { id: 1, name: '血液專用不可逆溫度指示貼紙（溫標貼紙）', spec: '院前自備（貼附血袋外側）', borrowQty: 2, returnQty: 2, note: '溫控監測正常' },
    { id: 2, name: '醫用保冷設備／壓縮機移動冰箱', spec: '美國 FDA 認證或驗證機型（1～10℃）', borrowQty: 1, returnQty: 1, note: '外運溫控合格' },
    { id: 3, name: 'Data Log 數位連續溫度記錄器', spec: '連續記錄運送溫度（院前自備）', borrowQty: 1, returnQty: 1, note: '已拍照上傳存證' },
    { id: 4, name: '攜帶型輸血加溫器主機及專用套件', spec: '預熱設定體溫 37℃', borrowQty: 1, returnQty: 1, note: '電池滿電、功能正常' },
    { id: 5, name: '專用加壓輸液袋', spec: '維持壓力 ＜ 300 mmHg', borrowQty: 1, returnQty: 1, note: '壓力表正常' },
    { id: 6, name: '輸血專用微過濾輸液導管組', spec: '170～260 μm 微過濾網', borrowQty: 2, returnQty: 1, note: '在途使用 1 組，繳回 1 組' },
    { id: 7, name: '500ml 生理食鹽水（0.9% N/S）', spec: '每輸完 1 單位沖洗管路專用', borrowQty: 2, returnQty: 1, note: '在途沖管 1 瓶' },
    { id: 8, name: '紫頭備血採血管（含 EDTA 3ml）', spec: '附 6 欄標準化自黏標籤（第一滴血前採檢）', borrowQty: 2, returnQty: 1, note: '採檢送交受血醫院 1 支' },
    { id: 9, name: '院前自備輸血反應急救藥物包', spec: 'Epinephrine / Diphenhydramine / Dexamethasone 5~10mg / Acetaminophen', borrowQty: 1, returnQty: 1, note: '封條完整未拆封' }
  ];

  // 狀態：'editing' | 'borrowed_locked' | 'modifying' | 'returned_completed'
  let equipState = 'editing';
  const tbodyEquip = document.getElementById('equipTableBody');
  const equipStatusBadge = document.getElementById('equip-status-badge');
  const btnAddEquip = document.getElementById('btn-add-equip-item');
  const btnUnlockModify = document.getElementById('btn-unlock-modify');

  function renderEquipmentTable() {
    if (!tbodyEquip) return;
    tbodyEquip.innerHTML = '';

    const isLocked = (equipState === 'borrowed_locked' || equipState === 'returned_completed');
    const isModifying = (equipState === 'modifying');

    equipItems.forEach((item, index) => {
      const tr = document.createElement('tr');
      tr.id = `equip-row-${item.id}`;

      // 檢查是否修正
      const isReturnModified = (item.borrowQty !== item.returnQty) || (item.isModified === true);
      const modifiedClass = (isModifying && isReturnModified) ? 'item-modified' : '';

      tr.innerHTML = `
        <td style="text-align: center; font-weight: 600;">${index + 1}</td>
        <td>
          <input type="text" class="table-input" value="${item.name}" 
            ${isLocked ? 'disabled' : ''} onchange="updateEquipItem(${item.id}, 'name', this.value)">
        </td>
        <td>
          <input type="text" class="table-input" value="${item.spec}" 
            ${isLocked ? 'disabled' : ''} onchange="updateEquipItem(${item.id}, 'spec', this.value)">
        </td>
        <td>
          <input type="number" class="table-input" style="width: 70px; text-align: center;" value="${item.borrowQty}" 
            ${isLocked ? 'disabled' : ''} onchange="updateEquipItem(${item.id}, 'borrowQty', parseInt(this.value)||0)">
        </td>
        <td>
          <input type="number" class="table-input ${modifiedClass}" style="width: 70px; text-align: center;" value="${item.returnQty}" 
            ${(isLocked && !isModifying) ? 'disabled' : ''} onchange="updateEquipItem(${item.id}, 'returnQty', parseInt(this.value)||0)">
        </td>
        <td>
          <input type="text" class="table-input ${modifiedClass}" value="${item.note}" 
            ${(isLocked && !isModifying) ? 'disabled' : ''} onchange="updateEquipItem(${item.id}, 'note', this.value)">
        </td>
        <td class="col-action">
          ${!isLocked ? `<button type="button" class="btn btn-ghost btn-sm text-danger" onclick="removeEquipItem(${item.id})" title="刪除此品項"><i class="fa-solid fa-trash-can"></i></button>` : '<span style="color:var(--slate-400);font-size:12px;">--</span>'}
        </td>
      `;
      tbodyEquip.appendChild(tr);
    });

    // 更新狀態列
    if (equipStatusBadge) {
      if (equipState === 'editing') {
        equipStatusBadge.textContent = '出勤前點收編輯中 (未鎖定)';
        equipStatusBadge.className = 'badge-status status-editing';
        if (btnAddEquip) btnAddEquip.style.display = 'inline-flex';
        if (btnUnlockModify) btnUnlockModify.style.display = 'none';
      } else if (equipState === 'borrowed_locked') {
        equipStatusBadge.textContent = '出勤領用中 (內容已鎖定)';
        equipStatusBadge.className = 'badge-status status-locked';
        if (btnAddEquip) btnAddEquip.style.display = 'none';
        if (btnUnlockModify) btnUnlockModify.style.display = 'inline-flex';
      } else if (equipState === 'modifying') {
        equipStatusBadge.textContent = '返還修正解鎖中 (雙方同意)';
        equipStatusBadge.className = 'badge-status status-modifying';
        if (btnAddEquip) btnAddEquip.style.display = 'none';
        if (btnUnlockModify) btnUnlockModify.style.display = 'none';
      } else if (equipState === 'returned_completed') {
        equipStatusBadge.textContent = '任務結束繳回點訖 (全案結案)';
        equipStatusBadge.className = 'badge-status status-completed';
        if (btnAddEquip) btnAddEquip.style.display = 'none';
        if (btnUnlockModify) btnUnlockModify.style.display = 'none';
      }
    }
  }

  window.updateEquipItem = (id, field, value) => {
    const item = equipItems.find(i => i.id === id);
    if (item) {
      item[field] = value;
      if (equipState === 'modifying') {
        item.isModified = true;
      }
    }
  };

  window.removeEquipItem = (id) => {
    if (equipState !== 'editing') return;
    equipItems = equipItems.filter(i => i.id !== id);
    renderEquipmentTable();
  };

  if (btnAddEquip) {
    btnAddEquip.addEventListener('click', () => {
      const nextId = equipItems.length > 0 ? Math.max(...equipItems.map(i => i.id)) + 1 : 1;
      equipItems.push({
        id: nextId,
        name: '新增器材品項',
        spec: '標準規格',
        borrowQty: 1,
        returnQty: 1,
        note: '正常備用'
      });
      renderEquipmentTable();
    });
  }

  if (btnUnlockModify) {
    btnUnlockModify.addEventListener('click', () => {
      const confirmUnlock = confirm('【器材點交修正通知】\n返還時若器材數量有耗損或增減，需經救護員 (TP) 與醫院點收人員雙方同意開啟鎖定。\n確認開啟修正？');
      if (confirmUnlock) {
        equipState = 'modifying';
        renderEquipmentTable();
      }
    });
  }

  // =========================================================================
  // 6. 附表九 疑似不良反應臨床表徵開關
  // =========================================================================
  const reactNo = document.getElementById('react-no');
  const reactYes = document.getElementById('react-yes');
  const boxReactionDetails = document.getElementById('box-reaction-details');

  function updateReactionView() {
    if (reactYes && reactYes.checked) {
      if (boxReactionDetails) boxReactionDetails.classList.remove('is-disabled');
    } else {
      if (boxReactionDetails) boxReactionDetails.classList.add('is-disabled');
    }
  }

  if (reactNo) reactNo.addEventListener('change', updateReactionView);
  if (reactYes) reactYes.addEventListener('change', updateReactionView);

  // =========================================================================
  // 7. 專業無鬼影電子親筆簽名板 (Clean Signature Pad Engine)
  // =========================================================================
  const sigModal = document.getElementById('sig-modal');
  const sigCanvas = document.getElementById('sig-canvas');
  const btnSigClear = document.getElementById('btn-sig-clear');
  const btnSigCancel = document.getElementById('btn-sig-cancel');
  const btnSigSave = document.getElementById('btn-sig-save');
  const btnModalClose = document.getElementById('btn-modal-close');
  const modalSigTitle = document.getElementById('modal-sig-title');

  let activeSigSlotId = null;
  let signaturePadInstance = null;

  function initSignaturePad() {
    if (!sigCanvas) return;
    const blockScroll = (e) => { if (e.cancelable) e.preventDefault(); };
    sigCanvas.addEventListener('touchstart', blockScroll, { passive: false });
    sigCanvas.addEventListener('touchmove', blockScroll, { passive: false });

    // 支援通用 SignaturePad 與本地 TouchSignaturePad 雙重容錯初始化
    const PadClass = window.SignaturePad || window.TouchSignaturePad;
    if (PadClass) {
      signaturePadInstance = new PadClass(sigCanvas, {
        backgroundColor: '#FFFFFF',
        penColor: '#0F172A',
        velocityFilterWeight: 0.7,
        minWidth: 1.5,
        maxWidth: 3.5
      });
    }
  }

  initSignaturePad();

  function openSignatureModal(slotId, titleName) {
    activeSigSlotId = slotId;
    if (modalSigTitle) {
      modalSigTitle.innerHTML = `<i class="fa-solid fa-signature"></i> 親筆簽名：${titleName || '醫療簽署'}`;
    }

    if (sigModal) {
      document.documentElement.classList.add('sig-modal-open');
      document.body.classList.add('sig-modal-open');
      sigModal.style.display = 'flex';
      
      // 確保 canvas 寬高正確 (使用 setTransform 防止重複縮放)
      const rect = sigCanvas.parentElement.getBoundingClientRect();
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      sigCanvas.width = Math.max(280, Math.round(rect.width * ratio));
      sigCanvas.height = Math.max(220, Math.round(rect.height * ratio));
      const ctx = sigCanvas.getContext('2d');
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      // 一律強制清空畫布，阻絕上一格筆觸殘留
      signaturePadInstance.clear();

      // 只有當「當前格位」本身已有存檔時，才還原舊簽名
      const hiddenVal = document.getElementById(`${slotId}-val`);
      if (hiddenVal && hiddenVal.value && hiddenVal.value.startsWith('data:image')) {
        signaturePadInstance.fromDataURL(hiddenVal.value);
      }
    }
  }

  function closeSignatureModal() {
    if (sigModal) sigModal.style.display = 'none';
    document.documentElement.classList.remove('sig-modal-open');
    document.body.classList.remove('sig-modal-open');
    activeSigSlotId = null;
  }

  if (btnSigClear) {
    btnSigClear.addEventListener('click', () => {
      if (signaturePadInstance) signaturePadInstance.clear();
    });
  }

  if (btnSigCancel) {
    btnSigCancel.addEventListener('click', closeSignatureModal);
  }

  if (btnModalClose) {
    btnModalClose.addEventListener('click', closeSignatureModal);
  }

  if (btnSigSave) {
    btnSigSave.addEventListener('click', () => {
      if (!signaturePadInstance || !activeSigSlotId) return;

      if (signaturePadInstance.isEmpty()) {
        alert('請先在畫布上進行親筆簽名，或點擊取消退出。');
        return;
      }

      const caseNo = document.getElementById('shared-case-id')?.value || 'EMS';
      const nowStr = new Date().toLocaleString('zh-TW', { hour12: false });
      const sigDataUrl = (window.TransfusionRemoteSign && typeof window.TransfusionRemoteSign.exportWatermarkedJpeg === 'function')
        ? window.TransfusionRemoteSign.exportWatermarkedJpeg(sigCanvas, `新竹縣輸血表單｜${caseNo}｜${nowStr}`)
        : signaturePadInstance.toDataURL('image/png');
      const hiddenInput = document.getElementById(`${activeSigSlotId}-val`);
      if (hiddenInput) hiddenInput.value = sigDataUrl;

      // 更新對應簽名區塊預覽圖
      const sigBlock = document.querySelector(`.sig-block[data-sig-id="${activeSigSlotId}"]`);
      if (sigBlock) {
        sigBlock.innerHTML = `<img src="${sigDataUrl}" alt="已簽名" style="max-height: 80px; width: auto; object-fit: contain;">`;
      }

      // 檢查器材表點交簽名觸發之鎖定生命週期
      if (activeSigSlotId === 'sig-equip-borrow-tp' || activeSigSlotId === 'sig-equip-borrow-hosp') {
        const tpSig = document.getElementById('sig-equip-borrow-tp-val')?.value;
        const hospSig = document.getElementById('sig-equip-borrow-hosp-val')?.value;
        if (tpSig && hospSig) {
          equipState = 'borrowed_locked';
          renderEquipmentTable();
        }
      }

      if (activeSigSlotId === 'sig-equip-return-tp' || activeSigSlotId === 'sig-equip-return-hosp') {
        const tpRetSig = document.getElementById('sig-equip-return-tp-val')?.value;
        const hospRetSig = document.getElementById('sig-equip-return-hosp-val')?.value;
        if (tpRetSig && hospRetSig) {
          equipState = 'returned_completed';
          renderEquipmentTable();
        }
      }

      closeSignatureModal();
    });
  }

  // 綁定所有簽名槽位的點擊事件
  document.querySelectorAll('.sig-block[data-sig-id]').forEach(block => {
    block.addEventListener('click', () => {
      // 若該容器已被反灰禁用，則拒絕點擊
      const parentDisabled = block.closest('.is-disabled');
      if (parentDisabled) return;

      const slotId = block.getAttribute('data-sig-id');
      const label = block.parentElement?.querySelector('label')?.textContent || '身分簽名';
      openSignatureModal(slotId, label.replace('：', ''));
    });
  });

  // =========================================================================
  // 8. 範例資料載入與清空重設 (Sample Loader & Reset)
  // =========================================================================
  const btnLoadSample = document.getElementById('btn-load-sample');
  const btnResetData = document.getElementById('btn-reset-data');

  function loadSampleData() {
    syncAllFields('caseId', '115-EMS-0918');
    syncAllFields('patientName', '林正雄');
    syncAllFields('gender', '男');
    syncAllFields('age', '38');
    syncAllFields('patientId', 'H128934567');
    syncAllFields('unit', '光明分隊 / 公務載具');
    syncAllFields('sourceHospital', '供血責任醫院');
    syncAllFields('paramedics', '蔣為理 / 陳高級');
    syncAllFields('targetHospital', '受血責任醫院');
    syncAllFields('mdDoctor', '線上醫療指導醫師');

    const bag1 = document.getElementById('blood-bag-id');
    const pBag1 = document.getElementById('pickup-bag-1');
    if (bag1 && !bag1.value) bag1.value = 'B1150918-001';
    if (pBag1 && !pBag1.value) pBag1.value = bag1 ? bag1.value : 'B1150918-001';

    const consentTime = document.getElementById('consent-time');
    if (consentTime) {
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      consentTime.value = now.toISOString().slice(0, 16);
    }

    renderEquipmentTable();
    alert('實務演練情境範例資料已成功載入，五份表單已自動連動。');
  }

  // 血袋號碼 1 雙向連動 (附表 3 <-> 附表 5)
  const bloodBagInput = document.getElementById('blood-bag-id');
  const pickupBag1Input = document.getElementById('pickup-bag-1');
  if (bloodBagInput && pickupBag1Input) {
    bloodBagInput.addEventListener('input', () => {
      if (pickupBag1Input.value !== bloodBagInput.value) pickupBag1Input.value = bloodBagInput.value;
    });
    pickupBag1Input.addEventListener('input', () => {
      if (bloodBagInput.value !== pickupBag1Input.value) bloodBagInput.value = pickupBag1Input.value;
    });
  }

  if (btnLoadSample) btnLoadSample.addEventListener('click', loadSampleData);

  if (btnResetData) {
    btnResetData.addEventListener('click', () => {
      if (confirm('確定要清空目前填寫的所有資料與暫存紀錄嗎？')) {
        localStorage.removeItem('hsinchu_transfusion_draft_v1');
        localStorage.removeItem('hsinchu_tx_pending_consent');
        localStorage.removeItem('hsinchu_tx_pending_reaction');
        location.reload();
      }
    });
  }

  // =========================================================================
  // 8.5. 全表單自動暫存與還原引擎 (localStorage 防止誤刷遺失)
  // =========================================================================
  const DRAFT_STORAGE_KEY = 'hsinchu_transfusion_draft_v1';
  const EXCLUDED_IDS = new Set(['gas-url-input', 'md-remote-link-url', 'react-remote-link-url', 'rs-md-name']);

  function saveDraft() {
    try {
      const shell = document.getElementById('main-app-shell');
      if (!shell) return;
      const values = {};
      const checks = {};
      shell.querySelectorAll('input[id], select[id], textarea[id]').forEach(el => {
        if (EXCLUDED_IDS.has(el.id)) return;
        if (el.type === 'checkbox' || el.type === 'radio') {
          checks[el.id] = el.checked;
        } else {
          values[el.id] = el.value;
        }
      });
      const activeTab = document.querySelector('.tab-btn.active')?.getAttribute('data-tab') || 'tab-consent';
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        values,
        checks,
        equipItems,
        equipState,
        activeTab,
        savedAt: Date.now()
      }));
    } catch (e) {
      console.warn('[Draft Save Error]', e);
    }
  }

  function restoreDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft) return;

      if (Array.isArray(draft.equipItems) && draft.equipItems.length > 0) {
        equipItems = draft.equipItems;
      }
      if (draft.equipState) {
        equipState = draft.equipState;
      }

      if (draft.checks) {
        Object.entries(draft.checks).forEach(([id, checked]) => {
          const el = document.getElementById(id);
          if (el) el.checked = !!checked;
        });
      }

      if (draft.values) {
        Object.entries(draft.values).forEach(([id, val]) => {
          const el = document.getElementById(id);
          if (!el) return;
          el.value = val;
          // 同步簽名預覽圖
          if (id.endsWith('-val') && typeof val === 'string' && val.startsWith('data:image')) {
            const slotId = id.slice(0, -4);
            const sigBlock = document.querySelector(`.sig-block[data-sig-id="${slotId}"]`);
            if (sigBlock) {
              sigBlock.innerHTML = `<img src="${val}" alt="已簽名" style="max-height: 80px; width: auto; object-fit: contain;">`;
            }
          }
        });
      }

      if (draft.activeTab) {
        const targetBtn = document.querySelector(`.tab-btn[data-tab="${draft.activeTab}"]`);
        if (targetBtn) targetBtn.click();
      }
    } catch (e) {
      console.warn('[Draft Restore Error]', e);
    }
  }

  const mainShell = document.getElementById('main-app-shell');
  if (mainShell) {
    mainShell.addEventListener('input', saveDraft);
    mainShell.addEventListener('change', saveDraft);
  }
  document.getElementById('btn-sig-save')?.addEventListener('click', () => setTimeout(saveDraft, 50));
  document.getElementById('btn-load-sample')?.addEventListener('click', () => setTimeout(saveDraft, 50));
  document.getElementById('btn-add-equip-item')?.addEventListener('click', () => setTimeout(saveDraft, 50));
  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => setTimeout(saveDraft, 50)));
  window.saveTransfusionDraft = saveDraft;

  // =========================================================================
  // 9. PDF 匯出綁定 (單表匯出 & 全套匯出)
  // =========================================================================
  const btnExportAllPdf = document.getElementById('btn-export-all-pdf');
  if (btnExportAllPdf) {
    btnExportAllPdf.addEventListener('click', () => {
      if (typeof window.exportAllTransfusionPDF === 'function') {
        window.exportAllTransfusionPDF();
      } else {
        alert('PDF 匯出引擎尚未就緒，請稍候重試。');
      }
    });
  }

  document.querySelectorAll('.btn-print-sheet').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetForm = btn.getAttribute('data-target');
      if (typeof window.exportSingleSheetPDF === 'function') {
        window.exportSingleSheetPDF(targetForm);
      } else {
        window.print();
      }
    });
  });

  // 初始化預設視圖並還原暫存草稿
  restoreDraft();
  updateConsentMode();
  renderEquipmentTable();
  updateReactionView();

  console.log('[EMS Transfusion System] Universal Controller Ready.');
});
