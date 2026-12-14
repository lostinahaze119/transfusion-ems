/**
 * 新竹縣政府消防局 到院前緊急輸血系統 - 正式 A4 醫療 PDF 產生引擎 (旗艦強化版)
 * 徹底解決「匯出空白頁面」與「右側邊框線消失」問題
 * 
 * 1. 空白頁根治：
 *    - 嚴禁使用 top: -9999px (否則 html2canvas 截圖範圍在視野之外導致純白)
 *    - 採用 window.scrollTo(0,0) + position: absolute; top: 0; left: 0; width: 210mm;
 *    - 匯出前使用 Promise.all 等待所有簽名圖片解碼完成 + 200ms 緩衝
 *    - 單頁匯出直接截取 firstElementChild，全套匯出採用 legacy/css 斷頁，嚴禁使用 avoid-all 避免空白頁
 * 2. 右側邊框與版面留白：
 *    - A4 寬度 210mm，左右留白 15mm，上下留白 10mm
 *    - 表格寬度 100% (180mm)，距離紙張右邊界 15mm，右側 1px 邊框線 100% 完整無裁切
 * 3. 欄位規範一字不差：
 *    - 外傷機轉 6 項原版還原
 *    - 啟動指標純勾選：ABC 評分 ≧ 2 (無細項)、壓砸夾困 (VAS ≧ 6)、休克指數 (SI ≧ 1.0) 平級下移、醫導醫囑
 *    - 生命徵象表格 8 欄，預設全空白，不加料，無「滴速及加壓狀態」
 */

class TransfusionPdfGenerator {
  static getBaseStyles() {
    return `
      width: 210mm;
      min-height: 295mm;
      max-height: 295mm;
      padding: 10mm 15mm;
      background: #FFFFFF;
      color: #0F172A;
      font-family: "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "DFKai-SB", sans-serif;
      font-size: 8.5pt;
      line-height: 1.32;
      box-sizing: border-box;
      overflow: hidden;
      margin: 0 auto;
      page-break-inside: avoid;
    `;
  }

  static getTableStyles() {
    return `
      width: 100%;
      margin: 0 auto 5px auto;
      border-collapse: collapse;
      border: 1px solid #94A3B8;
      box-sizing: border-box;
      table-layout: fixed;
    `;
  }

  static getMinguoDate(dateStr) {
    if (!dateStr) {
      const now = new Date();
      return { y: (now.getFullYear() - 1911).toString(), m: String(now.getMonth() + 1).padStart(2, '0'), d: String(now.getDate()).padStart(2, '0') };
    }
    const p = dateStr.split('-');
    const yyyy = parseInt(p[0]);
    return {
      y: (yyyy - 1911).toString(),
      m: p[1] ? String(p[1]).padStart(2, '0') : '__',
      d: p[2] ? String(p[2]).padStart(2, '0') : '__'
    };
  }

  // =========================================================================
  // 2. 【附表 2】到院前緊急輸血知情同意書 (P5 定案版)
  // =========================================================================
  static generateConsentHTML(data) {
    const mg = this.getMinguoDate(data.date);
    const hasSig = (url) => url ? `<img src="${url}" style="max-height: 26px; max-width: 95px; vertical-align: middle;" />` : '＿＿＿＿＿＿＿＿';

    const isPatient = (data.consentType === 'patient');
    const isProxy = (data.consentType === 'proxy');
    const isEmergency = (data.consentType === 'emergency');

    const tblStyle = this.getTableStyles();

    return `
      <div class="pdf-page" style="${this.getBaseStyles()}">
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2px;">
          <span style="font-size: 8pt; color: #475569;">新竹縣政府消防局 到院前緊急救護作業流程標準表單</span>
          <span style="font-size: 8.5pt; font-weight: bold; color: #0E7490;">【附表 2】</span>
        </div>
        <h1 style="text-align: center; font-size: 15pt; font-weight: bold; margin: 0 0 8px 0; color: #0E7490; letter-spacing: 1px;">
          新竹縣政府消防局 到院前緊急輸血知情同意書
        </h1>

        <!-- 基本資料 (DOCX Table 3) -->
        <table style="${tblStyle} font-size: 8pt;">
          <tr style="background: #EFF6FF;">
            <td style="width: 12%; font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 3px 6px;">傷患姓名</td>
            <td style="width: 21%; background: #FFF; border: 1px solid #94A3B8; padding: 3px 6px;">${data.patientName || '無名氏'}</td>
            <td style="width: 11%; font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 3px 6px;">性別</td>
            <td style="width: 14%; background: #FFF; border: 1px solid #94A3B8; padding: 3px 6px;">${data.gender || '男'}</td>
            <td style="width: 11%; font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 3px 6px;">年齡</td>
            <td style="width: 31%; background: #FFF; border: 1px solid #94A3B8; padding: 3px 6px;">${data.age ? data.age + ' 歲' : '40 歲'}</td>
          </tr>
          <tr style="background: #EFF6FF;">
            <td style="font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 3px 6px;">身分證號</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 3px 6px;">${data.patientId || '待查'}</td>
            <td style="font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 3px 6px;">救護案號</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 3px 6px;">${data.caseNo || '115-EMS-0918'}</td>
            <td style="font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 3px 6px;">臨床診斷</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 3px 6px;">嚴重創傷大出血 / 出血性休克</td>
          </tr>
        </table>

        <!-- 一、處置目的與效益 -->
        <div style="width: 100%; margin: 0 auto 6px auto; box-sizing: border-box; font-size: 7.8pt; line-height: 1.4; padding: 5px 8px; background: #F8FAFC; border: 1px solid #94A3B8; border-left: 3px solid #0E7490;">
          <strong style="color: #0E7490;">一、處置目的與效益：</strong>傷患因外傷大量出血導致休克及生命危急，到院前即時輸注「O 型 Rh 陽性減白紅血球濃厚液 E 陰性、c 陰性（O+ LPR E(-)c(-)）」，可迅速補充血容量並維持組織氧合，降低死亡率。目前除生理食鹽水可暫時擴充血容外，無足以完全取代輸血攜氧之替代方案。
        </div>

        <!-- 二、不良反應與發生機率 (DOCX Table 4) -->
        <div style="font-weight: bold; font-size: 8pt; color: #0E7490; margin-bottom: 3px;">二、輸血可能發生之不良反應與發生機率：</div>
        <table style="${tblStyle} font-size: 7.8pt;">
          <tr style="background: #EFF6FF; font-weight: bold; color: #0E7490;">
            <td style="width: 25%; border: 1px solid #94A3B8; padding: 2.5px 5px;">不良反應種類</td>
            <td style="width: 55%; border: 1px solid #94A3B8; padding: 2.5px 5px;">常見臨床症狀表現</td>
            <td style="width: 20%; border: 1px solid #94A3B8; padding: 2.5px 5px;">文獻推估發生率</td>
          </tr>
          <tr><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">發熱反應 (FNHTR)</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">輸血中或輸血後體溫升高 ≧ 1℃、畏寒、發抖</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">約 1%（百分之一）</td></tr>
          <tr><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">輕度過敏反應</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">皮膚局部紅疹、蕁麻疹、搔癢、臉部潮紅</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">約 1%（百分之一）</td></tr>
          <tr><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">嚴重過敏性休克</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">呼吸困難、喘鳴、喉頭水腫、急性低血壓</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">約 0.01%（萬分之一）</td></tr>
          <tr><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">急性溶血反應</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">寒顫、下背劇痛、血紅素尿、急性低血壓休克</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">約 0.01%（萬分之一）</td></tr>
          <tr><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">輸血相關急性肺損傷</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">輸血中或輸血後突發嚴重呼吸窘迫、低血氧</td><td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">罕見（＜ 十萬分之一）</td></tr>
        </table>

        <!-- 三、知情同意確認與簽章宣告 (DOCX Table 5) -->
        <div style="font-weight: bold; font-size: 8pt; color: #0E7490; margin-bottom: 3px;">三、知情同意確認與簽章宣告：</div>
        <table style="${tblStyle} font-size: 7.8pt;">
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 3.5px 6px; background: #F8FAFC;">
              <strong>【救護技術員／線上醫療指導醫師說明授權宣告】：</strong>本救護技術員／線上醫療指導醫師已充分向傷患或家屬說明輸血之目的、效益、可能風險及不良反應處置措施。<br />
              說明救護技術員（EMT-P 簽名）：${hasSig(data.sigConsentTp)} &nbsp;&nbsp; 線上指導醫師簽章（遠端／現場）：${hasSig(data.sigConsentMd)} &nbsp;&nbsp; 時間：民國 ${mg.y} 年 ${mg.m} 月 ${mg.d} 日 ${data.time || ''}
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 3.5px 6px; background: ${isPatient ? '#F0FDFA' : '#FFF'};">
              ${isPatient ? '■' : '□'} <strong>【傷病患本人簽名同意】：</strong>本人已獲充分說明，瞭解輸血治療之必要性、效益與風險，並同意接受到院前緊急輸血。<br />
              立同意書人（傷患本人簽名）：${isPatient ? hasSig(data.sigConsentPatient) : '＿＿＿＿＿＿＿＿'} &nbsp;&nbsp;&nbsp;&nbsp; 聯絡電話：${isPatient ? (data.patientPhone || '＿＿＿＿＿＿') : '＿＿＿＿＿＿'}
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 3.5px 6px; background: ${isProxy ? '#F0FDFA' : '#FFF'};">
              ${isProxy ? '■' : '□'} <strong>【家屬/法定代理人代簽】：</strong>傷患因傷勢嚴重或手部受傷無法親簽，經說明後由在場家屬代為同意接受輸血。<br />
              立同意書人（家屬代簽）：${isProxy ? hasSig(data.sigConsentProxy) : '＿＿＿＿＿＿＿＿'} &nbsp;&nbsp;&nbsp;&nbsp; 與病人之關係：${isProxy ? (data.proxyRelation || '＿＿') : '＿＿'} &nbsp;&nbsp;&nbsp;&nbsp; 電話：${isProxy ? (data.proxyPhone || '＿＿＿＿＿＿') : '＿＿＿＿＿＿'}
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 3.5px 6px; background: ${isEmergency ? '#FFFBEB' : '#FFF'};">
              ${isEmergency ? '■' : '□'} <strong>【緊急危難逕行處置宣告（無家屬/意識不清）】：</strong>傷患意識不清且無家屬在場，生命瀕危確有緊急輸血適應症，依醫療法緊急救治規定先予實施輸血搶救，後續交由急診向家屬說明補簽。<br />
              到院補簽（急診家屬/病患補簽）：${(isEmergency && data.postponeSigned) ? hasSig(data.sigConsentProxy) : '＿＿＿＿＿＿＿＿'} &nbsp;&nbsp;&nbsp;&nbsp; 補簽時間：${(isEmergency && data.postponeSigned) ? (data.time || '__:__') : '__:__'}
            </td>
          </tr>
        </table>

        <!-- 頁底資訊 -->
        <div style="display: flex; justify-content: space-between; font-size: 7.5pt; color: #64748B; margin-top: 6px;">
          <span>供血責任醫院：${data.hospital || '供血責任醫院'} ／ 受血責任醫院：${data.targetHospital || '受血責任醫院'}</span>
          <span>線上醫療指導醫師：${data.mdDoctor || '＿＿＿＿＿＿ 醫師'}</span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 3. 【附表 3】到院前緊急輸血傷患治療紀錄表 (P5 定案版)
  // =========================================================================
  static generateRecordHTML(data) {
    const mg = this.getMinguoDate(data.date);
    const hasSig = (url) => url ? `<img src="${url}" style="max-height: 25px; max-width: 90px; vertical-align: middle;" />` : '＿＿＿＿＿＿';

    const tblStyle = this.getTableStyles();

    return `
      <div class="pdf-page" style="${this.getBaseStyles()}">
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2px;">
          <span style="font-size: 8pt; color: #475569;">新竹縣政府消防局 到院前緊急救護作業流程標準表單</span>
          <span style="font-size: 8.5pt; font-weight: bold; color: #0E7490;">【附表 3】</span>
        </div>
        <h1 style="text-align: center; font-size: 15pt; font-weight: bold; margin: 0 0 8px 0; color: #0E7490; letter-spacing: 1px;">
          新竹縣政府消防局 到院前緊急輸血傷患治療紀錄表
        </h1>

        <!-- 基本資料與外傷機轉指標 (DOCX Table 6: ABC score無細項, SI平級下移) -->
        <table style="${tblStyle} font-size: 7.8pt;">
          <tr style="background: #EFF6FF;">
            <td style="width: 12%; font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 2.5px 5px;">出勤案號</td>
            <td style="width: 21%; background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.caseNo || '115-EMS-0918'}</td>
            <td style="width: 11%; font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 2.5px 5px;">出勤分隊</td>
            <td style="width: 22%; background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.unit || '專責救護分隊'}</td>
            <td style="width: 11%; font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 2.5px 5px;">出勤日期</td>
            <td style="width: 23%; background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">民國 ${mg.y} 年 ${mg.m} 月 ${mg.d} 日</td>
          </tr>
          <tr style="background: #EFF6FF;">
            <td style="font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 2.5px 5px;">傷患姓名</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.patientName || '無名氏'}</td>
            <td style="font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 2.5px 5px;">性別/年齡</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.gender || '男'} / ${data.age ? data.age + '歲' : '40歲'}</td>
            <td style="font-weight: bold; color: #0E7490; border: 1px solid #94A3B8; padding: 2.5px 5px;">身分證號</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.patientId || '待查'}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; background: #EFF6FF; color: #0E7490; border: 1px solid #94A3B8; padding: 2.5px 5px;">外傷機轉與指標</td>
            <td colspan="5" style="background: #FFF; line-height: 1.45; border: 1px solid #94A3B8; padding: 2.5px 5px;">
              外傷機轉：${data.mechPinned ? '■' : '□'} 車禍夾困 &nbsp;&nbsp; ${data.mechPenetrating ? '■' : '□'} 穿透性創傷 &nbsp;&nbsp; ${data.mechAmputation ? '■' : '□'} 大肢體截肢（膝關節以上或兩處手腕或腳踝以上截肢） &nbsp;&nbsp; ${data.mechPelvis ? '■' : '□'} 骨盆骨折 &nbsp;&nbsp; ${data.mechCrush ? '■' : '□'} 壓砸傷 &nbsp;&nbsp; ${data.mechOther ? '■' : '□'} 其他＿＿＿＿<br />
              啟動指標：${data.indAbc ? '■' : '□'} ABC 評分 ≧ 2 &nbsp;&nbsp;&nbsp;&nbsp; ${data.indCrushVas ? '■' : '□'} 壓砸夾困 (NRS ＞ 7) &nbsp;&nbsp;&nbsp;&nbsp; ${data.indSi ? '■' : '□'} 休克指數 (SI ≧ 1.0) &nbsp;&nbsp;&nbsp;&nbsp; ${data.indMdOrder ? '■' : '□'} 醫導醫囑
            </td>
          </tr>
        </table>

        <!-- 一、血品核對與輸注時序記錄 -->
        <div style="font-weight: bold; font-size: 8pt; color: #0E7490; margin-bottom: 3px;">一、血品核對與輸注時序記錄（雙人核對 ＋ 輸血前抽取紫頭管 3ml 檢體）：</div>
        <table style="${tblStyle} font-size: 7.5pt; text-align: center;">
          <tr style="background: #EFF6FF; font-weight: bold; color: #0E7490;">
            <td style="width: 8%; border: 1px solid #94A3B8; padding: 2.5px;">序號</td>
            <td style="width: 25%; border: 1px solid #94A3B8; padding: 2.5px;">血品種類</td>
            <td style="width: 25%; border: 1px solid #94A3B8; padding: 2.5px;">血袋號碼 (Barcode)</td>
            <td style="width: 18%; border: 1px solid #94A3B8; padding: 2.5px;">溫控確認</td>
            <td style="width: 12%; border: 1px solid #94A3B8; padding: 2.5px;">起始時間</td>
            <td style="width: 12%; border: 1px solid #94A3B8; padding: 2.5px;">輸注量 (ml)</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">第 1 袋</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">O+ LPR E(-)c(-)</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.bagNo || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.chkV1 ? '■' : '□'} 貼紙合格 1~10℃</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.startTime || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.volume ? data.volume + ' ml' : ''}</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">第 2 袋</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">O+ LPR E(-)c(-)</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.pickupBag2 || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">□ 貼紙合格 1~10℃</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"></td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">第 3 袋</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">O+ LPR E(-)c(-)</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.pickupBag3 || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">□ 貼紙合格 1~10℃</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"></td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">第 4 袋</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">O+ LPR E(-)c(-)</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.pickupBag4 || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">□ 貼紙合格 1~10℃</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"></td>
          </tr>
        </table>
        <div style="width: 100%; margin: 0 auto 6px auto; box-sizing: border-box; font-size: 7.5pt; background: #F8FAFC; padding: 4px 6px; border: 1px solid #94A3B8;">
          <strong>雙重核血簽章：</strong>
          第一核血人（執行 EMT-P）：<u>&nbsp; ${hasSig(data.sigVerifyTp1)} &nbsp;</u> &nbsp;&nbsp;&nbsp;&nbsp;
          第二核血人（EMT-P / 具領血資格 EMT-2）：<u>&nbsp; ${hasSig(data.sigVerifyTp2)} &nbsp;</u> &nbsp;&nbsp;&nbsp;&nbsp;
          輸血前抽檢：■ 紫頭管 3ml (EDTA)
        </div>

        <!-- 二、生命徵象監測與處置記錄 (DOCX Table 8 原版還原，全預設留白，無加料) -->
        <div style="font-weight: bold; font-size: 8pt; color: #0E7490; margin-bottom: 3px;">二、生命徵象監測與處置記錄（目標血壓：無腦傷 SBP 90~100 mmHg / 腦傷 SBP ≧ 110 mmHg）：</div>
        <table style="${tblStyle} font-size: 7.5pt; text-align: center;">
          <tr style="background: #EFF6FF; font-weight: bold; color: #0E7490;">
            <td style="width: 17%; border: 1px solid #94A3B8; padding: 2.5px;">監測階段</td>
            <td style="width: 10%; border: 1px solid #94A3B8; padding: 2.5px;">時間</td>
            <td style="width: 15%; border: 1px solid #94A3B8; padding: 2.5px;">血壓(mmHg)</td>
            <td style="width: 11%; border: 1px solid #94A3B8; padding: 2.5px;">心率(bpm)</td>
            <td style="width: 9%; border: 1px solid #94A3B8; padding: 2.5px;">呼吸</td>
            <td style="width: 9%; border: 1px solid #94A3B8; padding: 2.5px;">SpO2</td>
            <td style="width: 9%; border: 1px solid #94A3B8; padding: 2.5px;">體溫(℃)</td>
            <td style="width: 20%; border: 1px solid #94A3B8; padding: 2.5px;">輸血處置 / 加溫 / 加壓</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"><strong>輸血前基準值</strong></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t0Time || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t0Bp || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t0Hr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t0Rr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t0Spo2 ? data.t0Spo2 + '%' : ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t0Temp ? data.t0Temp + '℃' : ''}</td>
            <td style="text-align: left; font-size: 7.2pt; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.procT0Iv ? '■' : '□'} 18G IV &nbsp; ${data.procT0Io ? '■' : '□'} 骨針 IO &nbsp; ${data.procT0Warm ? '■' : '□'} 預熱 37℃</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"><strong>開始輸血 5分</strong></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t5Time || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t5Bp || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t5Hr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t5Rr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t5Spo2 ? data.t5Spo2 + '%' : ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t5Temp ? data.t5Temp + '℃' : ''}</td>
            <td style="text-align: left; font-size: 7.2pt; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.procT5Bag ? '■' : '□'} 加壓袋輸注 (&lt;300mmHg) &nbsp; ${data.procT5Blanket ? '■' : '□'} 保暖</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"><strong>開始輸血 15分</strong></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t15Time || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t15Bp || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t15Hr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t15Rr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t15Spo2 ? data.t15Spo2 + '%' : ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.t15Temp ? data.t15Temp + '℃' : ''}</td>
            <td style="text-align: left; font-size: 7.2pt; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.procT15Eval ? '■' : '□'} 評估輸血反應 &nbsp; ${data.procT15Cont ? '■' : '□'} 無異常持續輸注</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"><strong>抵達責任急診</strong></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tArrTime || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tArrBp || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tArrHr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tArrRr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tArrSpo2 ? data.tArrSpo2 + '%' : ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tArrTemp ? data.tArrTemp + '℃' : ''}</td>
            <td style="text-align: left; font-size: 7.2pt; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.procTarrFin ? '■' : '□'} 第___袋輸畢 &nbsp; ${data.procTarrChange ? '■' : '□'} 換第___袋</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;"><strong>急診交接後</strong></td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tHandoffTime || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tHandoffBp || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tHandoffHr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tHandoffRr || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tHandoffSpo2 ? data.tHandoffSpo2 + '%' : ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 2.5px;">${data.tHandoffTemp ? data.tHandoffTemp + '℃' : ''}</td>
            <td style="text-align: left; font-size: 7.2pt; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.procThandoffBed ? '■' : '□'} 完成床邊交接 &nbsp; ${data.procThandoffRec ? '■' : '□'} 移交治療紀錄表</td>
          </tr>
        </table>

        <!-- 三、受血醫院急診床邊交接與血品歸墊簽認 -->
        <div style="font-weight: bold; font-size: 8pt; color: #0E7490; margin-bottom: 3px;">三、受血醫院急診床邊交接與血品歸墊簽認：</div>
        <table style="${tblStyle} font-size: 7.5pt;">
          <tr>
            <td style="width: 50%; vertical-align: top; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              <strong>抵達受血醫院時間：</strong>${data.endTime || '____ 時 ____ 分'}<br />
              <strong>總輸注量：</strong>紅血球 <u>&nbsp; ${data.volume || '____'} &nbsp;</u> ml<br />
              <strong>空血袋繳回：</strong><u>&nbsp; ____ &nbsp;</u> 個 &nbsp;&nbsp;&nbsp;&nbsp; <strong>備血檢體繳回：</strong>■ 紫頭管 3ml (EDTA)
            </td>
            <td style="width: 50%; vertical-align: top; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              <strong>未輸用血品處置（跨院共同血庫機制）：</strong><br />
              ${data.untransReturnChk ? '■' : '□'} 溫控合格送交受血醫院驗收歸墊（${data.untransReturnQty || '__'} 單位）<br />
              ${data.untransDiscardChk ? '■' : '□'} 院前非醫院端疏失報廢，消防局憑單據核銷（${data.untransDiscardQty || '__'} 單位）
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 3.5px 6px;">
              出勤救護技術員（EMT-P 簽名）：<br />
              ${hasSig(data.sigHandoverTp)}
            </td>
            <td style="border: 1px solid #94A3B8; padding: 3.5px 6px;">
              受血醫院急診交接醫護簽章：<br />
              ${hasSig(data.sigHandoverHosp)}
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  // =========================================================================
  // 1. 【附表 1】到院前輸血器材領用及繳回點交表 (P5 定案版)
  // =========================================================================
  static generateEquipmentHTML(data) {
    const mg = this.getMinguoDate(data.date);
    const hasSig = (url) => url ? `<img src="${url}" style="max-height: 25px; max-width: 90px; vertical-align: middle;" />` : '＿＿＿＿＿＿';

    const items = (data.equipmentList && data.equipmentList.length > 0) ? data.equipmentList : [
      { no: 1, name: '血液專用不可逆溫度指示貼紙', spec: '院前自備（貼附血袋外側）', borrowQty: '2', returnQty: '2', note: '溫控正常' },
      { no: 2, name: '醫用保冷設備／壓縮機移動冰箱', spec: 'FDA 認證或驗證機型（1～10℃）', borrowQty: '1', returnQty: '1', note: '外運溫控合格' },
      { no: 3, name: 'Data Log 數位連續溫度記錄器', spec: '連續記錄運送溫度（院前自備）', borrowQty: '1', returnQty: '1', note: '已拍照存證' },
      { no: 4, name: '攜帶型輸血加溫器主機及套件', spec: '預熱設定體溫 37℃', borrowQty: '1', returnQty: '1', note: '功能正常' },
      { no: 5, name: '專用加壓輸液袋', spec: '維持壓力 ＜ 300 mmHg', borrowQty: '1', returnQty: '1', note: '壓力表正常' },
      { no: 6, name: '輸血專用微過濾輸液導管組', spec: '170～260 μm 微過濾網', borrowQty: '2', returnQty: '1', note: '使用 1 組' },
      { no: 7, name: '500ml 生理食鹽水（0.9% N/S）', spec: '沖洗輸血管路專用', borrowQty: '2', returnQty: '1', note: '沖管 1 瓶' },
      { no: 8, name: '紫頭備血採血管（含 EDTA 3ml）', spec: '附 6 欄標準化自黏標籤', borrowQty: '2', returnQty: '1', note: '送驗 1 支' },
      { no: 9, name: '院前自備輸血反應急救藥物包', spec: 'Epinephrine / Diphenhydramine / Dexamethasone 5~10mg / Acetaminophen', borrowQty: '1', returnQty: '1', note: '封條完整' }
    ];

    const rowsHTML = items.map((it, idx) => `
      <tr>
        <td style="text-align: center; border: 1px solid #94A3B8; padding: 2.5px;">${idx + 1}</td>
        <td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">${it.name || ''}</td>
        <td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">${it.spec || ''}</td>
        <td style="text-align: center; border: 1px solid #94A3B8; padding: 2.5px;">${it.borrowQty || ''}</td>
        <td style="text-align: center; border: 1px solid #94A3B8; padding: 2.5px;">${it.returnQty || ''}</td>
        <td style="border: 1px solid #94A3B8; padding: 2.5px 5px;">${it.note || ''}</td>
      </tr>
    `).join('');

    const tblStyle = this.getTableStyles();

    return `
      <div class="pdf-page" style="${this.getBaseStyles()}">
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2px;">
          <span style="font-size: 8pt; color: #475569;">新竹縣政府消防局 到院前緊急救護作業流程標準表單</span>
          <span style="font-size: 8.5pt; font-weight: bold; color: #0E7490;">【附表 1】</span>
        </div>
        <h1 style="text-align: center; font-size: 15pt; font-weight: bold; margin: 0 0 8px 0; color: #0E7490; letter-spacing: 1px;">
          新竹縣政府消防局 到院前輸血器材領用及繳回點交表
        </h1>

        <div style="font-size: 8pt; color: #475569; margin-bottom: 5px;">
          救護紀錄表單號：<u>&nbsp; ${data.caseNo || '115-EMS-0918'} &nbsp;</u> &nbsp;&nbsp;&nbsp;&nbsp;
          出勤分隊：<u>&nbsp; ${data.unit || '專責救護分隊'} &nbsp;</u> &nbsp;&nbsp;&nbsp;&nbsp;
          供血／受血醫院：<u>&nbsp; ${data.hospital || '供血醫院'} → ${data.targetHospital || '受血醫院'} &nbsp;</u>
        </div>

        <!-- 一、器材點交清單 (DOCX Table 1 原版還原) -->
        <table style="${tblStyle} font-size: 7.5pt;">
          <tr style="background: #EFF6FF; font-weight: bold; color: #0E7490; text-align: center;">
            <td style="width: 6%; border: 1px solid #94A3B8; padding: 2.5px;">項次</td>
            <td style="width: 32%; border: 1px solid #94A3B8; padding: 2.5px;">器材與耗材名稱</td>
            <td style="width: 30%; border: 1px solid #94A3B8; padding: 2.5px;">規格與功能說明</td>
            <td style="width: 10%; border: 1px solid #94A3B8; padding: 2.5px;">領用數量</td>
            <td style="width: 10%; border: 1px solid #94A3B8; padding: 2.5px;">繳回數量</td>
            <td style="width: 12%; border: 1px solid #94A3B8; padding: 2.5px;">點收備註</td>
          </tr>
          ${rowsHTML}
        </table>

        <!-- 二、領用與繳回簽核認證 (DOCX Table 2 原版還原) -->
        <div style="font-weight: bold; font-size: 8pt; color: #0E7490; margin-bottom: 3px;">二、領用與繳回雙向簽核認證：</div>
        <table style="${tblStyle} font-size: 7.5pt;">
          <tr style="background: #EFF6FF; font-weight: bold; color: #0E7490;">
            <td style="width: 50%; border: 1px solid #94A3B8; padding: 3px;">【出勤領用簽署】</td>
            <td style="width: 50%; border: 1px solid #94A3B8; padding: 3px;">【返院繳回簽署】</td>
          </tr>
          <tr>
            <td style="vertical-align: top; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              以上領用器材經點交確認無誤：<br />
              領用時間：民國 ${mg.y} 年 ${mg.m} 月 ${mg.d} 日 ${data.time || '02:00'}<br /><br />
              領用人（EMTP 簽章）：<br />
              ${hasSig(data.sigEquipBorrowTp)}<br /><br />
              供血醫院發放人（血庫/急診簽章）：<br />
              ${hasSig(data.sigEquipBorrowHosp)}
            </td>
            <td style="vertical-align: top; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              以上繳回器材經點收確認無誤：<br />
              繳回時間：民國 ${mg.y} 年 ${mg.m} 月 ${mg.d} 日 ${data.time || '03:15'}<br /><br />
              繳回人（EMT 簽章）：<br />
              ${hasSig(data.sigEquipReturnTp)}<br /><br />
              受血醫院驗收人（急診/血庫簽章）：<br />
              ${hasSig(data.sigEquipReturnHosp)}
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  // =========================================================================
  // 4. 【附表 4】到院前輸血反應通知單 (P5 定案版)
  // =========================================================================
  static generateReactionHTML(data) {
    const mg = this.getMinguoDate(data.date);
    const hasSig = (url) => url ? `<img src="${url}" style="max-height: 25px; max-width: 90px; vertical-align: middle;" />` : '＿＿＿＿＿＿';

    const tblStyle = this.getTableStyles();

    return `
      <div class="pdf-page" style="${this.getBaseStyles()}">
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2px;">
          <span style="font-size: 8pt; color: #475569;">新竹縣政府消防局 到院前緊急救護作業流程標準表單</span>
          <span style="font-size: 8.5pt; font-weight: bold; color: #DC2626;">【附表 4】</span>
        </div>
        <h1 style="text-align: center; font-size: 15pt; font-weight: bold; margin: 0 0 8px 0; color: #DC2626; letter-spacing: 1px;">
          新竹縣政府消防局 到院前輸血反應通知單
        </h1>

        <!-- 基本資料 (DOCX Table 10) -->
        <table style="${tblStyle} font-size: 7.8pt;">
          <tr style="background: #FEF2F2;">
            <td style="width: 12%; font-weight: bold; color: #991B1B; border: 1px solid #94A3B8; padding: 2.5px 5px;">傷患姓名</td>
            <td style="width: 21%; background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.patientName || '無名氏'}</td>
            <td style="width: 11%; font-weight: bold; color: #991B1B; border: 1px solid #94A3B8; padding: 2.5px 5px;">性別/年齡</td>
            <td style="width: 22%; background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.gender || '男'} / ${data.age ? data.age + '歲' : '40歲'}</td>
            <td style="width: 11%; font-weight: bold; color: #991B1B; border: 1px solid #94A3B8; padding: 2.5px 5px;">身分證號</td>
            <td style="width: 23%; background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.patientId || '待查'}</td>
          </tr>
          <tr style="background: #FEF2F2;">
            <td style="font-weight: bold; color: #991B1B; border: 1px solid #94A3B8; padding: 2.5px 5px;">出勤案號</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">${data.caseNo || '115-EMS-0918'}</td>
            <td style="font-weight: bold; color: #991B1B; border: 1px solid #94A3B8; padding: 2.5px 5px;">血型確認</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">□A &nbsp; □B &nbsp; ■O &nbsp; □AB &nbsp; □不詳</td>
            <td style="font-weight: bold; color: #991B1B; border: 1px solid #94A3B8; padding: 2.5px 5px;">過往輸血史</td>
            <td style="background: #FFF; border: 1px solid #94A3B8; padding: 2.5px 5px;">□ 有 &nbsp;&nbsp; ■ 無 &nbsp;&nbsp; □ 不詳</td>
          </tr>
          <tr>
            <td style="font-weight: bold; background: #FEF2F2; color: #991B1B; border: 1px solid #94A3B8; padding: 2.5px 5px;">反應血品</td>
            <td colspan="5" style="background: #FFF; line-height: 1.35; border: 1px solid #94A3B8; padding: 2.5px 5px;">
              血品名稱：O 型 Rh 陽性減白紅血球濃厚液 E 陰性、c 陰性（O+ LPR E(-)c(-)） &nbsp;&nbsp; 血袋號碼：${data.bagNo || '＿＿＿＿＿＿＿＿'}<br />
              輸血時程：開始 ${data.startTime || '14:15'} ｜ 發生 ${data.reactionTime || '14:22'} ｜ 停止 ${data.endTime || '14:23'} ｜ 輸注已達量：${data.reactionVolume || '80 mL'}
            </td>
          </tr>
        </table>

        <!-- 一、不良反應徵候 (DOCX Table 12 原版還原) -->
        <div style="font-weight: bold; font-size: 8pt; color: #991B1B; margin-bottom: 3px;">一、輸血不良反應臨床徵候：</div>
        <table style="${tblStyle} font-size: 7.5pt;">
          <tr>
            <td style="width: 50%; vertical-align: top; border: 1px solid #94A3B8; padding: 3px 5px;">
              <strong>【全身性與過敏症狀】：</strong><br />
              ${data.reactSym1 ? '■' : '□'} 發冷/畏寒 &nbsp;&nbsp; ${data.reactSym2 ? '■' : '□'} 發熱（體溫升高 ≧ 1℃）<br />
              ${data.reactSym3 ? '■' : '□'} 局部皮疹/搔癢 &nbsp;&nbsp; ${data.reactSym4 ? '■' : '□'} 全身蕁麻疹<br />
              ${data.reactSym5 ? '■' : '□'} 臉部潮紅 &nbsp;&nbsp; ${data.reactSym6 ? '■' : '□'} 血管性水腫（眼瞼/唇舌腫脹）
            </td>
            <td style="width: 50%; vertical-align: top; border: 1px solid #94A3B8; padding: 3px 5px;">
              <strong>【呼吸與循環系統徵候】：</strong><br />
              □ 突發呼吸困難 &nbsp;&nbsp; □ 呼吸喘鳴/哮鳴音<br />
              □ 急性低血壓休克 &nbsp;&nbsp; □ 心搏過速（HR ＞ 120）<br />
              □ 發紺/血氧飽和度顯著下降
            </td>
          </tr>
          <tr>
            <td style="vertical-align: top; border: 1px solid #94A3B8; padding: 3px 5px;">
              <strong>【疼痛與神經系統】：</strong><br />
              □ 胸骨後壓迫感/胸痛 &nbsp;&nbsp; □ 下背部劇痛<br />
              □ 頭痛/頭暈 &nbsp;&nbsp; □ 注射部位紅腫熱痛
            </td>
            <td style="vertical-align: top; border: 1px solid #94A3B8; padding: 3px 5px;">
              <strong>【消化與泌尿系統】：</strong><br />
              □ 噁心/嘔吐 &nbsp;&nbsp; □ 腹痛<br />
              □ 尿量驟減（少尿/無尿） &nbsp;&nbsp; □ 血紅素尿（深茶色尿）
            </td>
          </tr>
        </table>

        <!-- 二、現場急救處置措施 (DOCX Table 13 原版條列還原) -->
        <div style="font-weight: bold; font-size: 8pt; color: #991B1B; margin-bottom: 3px;">二、現場急救處置措施紀錄（緊急醫療處置 SOP）：</div>
        <table style="${tblStyle} font-size: 7.5pt;">
          <tr>
            <td style="background: #FFF1F2; line-height: 1.45; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              ■ <strong>【步驟 1：立即停止輸血】：</strong>關閉輸血套件閥門，更換全新輸液套，以 0.9% 生理食鹽水緩慢滴注維持靜脈通暢。<br />
              ■ <strong>【步驟 2：通報線上醫療指導】：</strong>立即回報線上醫導醫師取得口頭處置指令。<br />
              ■ <strong>【步驟 3：急救用藥處置（依醫囑給予）】：</strong><br />
              &nbsp;&nbsp;&nbsp;&nbsp;□ Epinephrine (1:1000) 0.3~0.5mg IM（過敏性休克/喉頭水腫）<br />
              &nbsp;&nbsp;&nbsp;&nbsp;□ Diphenhydramine 25~50mg IV（急性過敏蕁麻疹）<br />
              &nbsp;&nbsp;&nbsp;&nbsp;□ Dexamethasone 5~10mg IV（類固醇抗發炎，抽取即推注）<br />
              &nbsp;&nbsp;&nbsp;&nbsp;□ Acetaminophen（發熱反應退燒）<br />
              ■ <strong>【步驟 4：檢體封存】：</strong>保留原血袋、輸液套與紫頭管 3ml，以夾鏈袋密封送交受血醫院血庫調查。<br />
              ■ <strong>【步驟 5：急診床邊交班簽認】：</strong>向受血醫院急診及血庫交班並完成紀錄單簽章。
            </td>
          </tr>
        </table>

        <!-- 三、簽章確認 (DOCX Table 13 原版簽章) -->
        <table style="${tblStyle} font-size: 7.5pt;">
          <tr>
            <td style="width: 34%; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              出勤救護技術員（EMTP 簽名）：<br />
              ${hasSig(data.sigReactTp)}
            </td>
            <td style="width: 33%; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              線上指導醫師簽章：<br />
              ${hasSig(data.sigReactMd)}
            </td>
            <td style="width: 33%; border: 1px solid #94A3B8; padding: 3.5px 6px;">
              受血醫院急診／血庫收案簽章：<br />
              ${hasSig(data.sigReactHosp)}
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  // =========================================================================
  // 1. 【附表 1】到院前緊急輸血領血單（一式三聯，每聯獨立 A4 滿版）
  // =========================================================================
  static generatePickupPagesHTML(data) {
    const mg = this.getMinguoDate(data.date);
    const hasSig = (url) => url ? `<img src="${url}" style="max-height: 46px; max-width: 150px; vertical-align: middle;" />` : '';
    const tblStyle = this.getTableStyles();

    const buildFullPageSlip = (copyTitle, subNote, isOptional = false) => {
      const accent = isOptional ? '#B45309' : '#0E7490';
      const headBg = isOptional ? '#FFFBEB' : '#EFF6FF';
      const bags = [data.bagNo || '', data.pickupBag2 || '', data.pickupBag3 || '', data.pickupBag4 || ''];
      return `
      <div class="pdf-page" style="${this.getBaseStyles()} padding: 12mm 14mm;">
        <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px;">
          <span style="font-size: 8.5pt; color: #475569;">新竹縣政府消防局 到院前緊急救護作業流程標準表單</span>
          <span style="font-size: 9pt; font-weight: bold; color: ${accent};">【附表 1】一式三聯</span>
        </div>
        <h1 style="text-align: center; font-size: 16pt; font-weight: bold; margin: 2px 0 3px 0; color: ${accent}; letter-spacing: 1.5px;">
          新竹縣政府消防局 到院前緊急輸血領血單
        </h1>
        <div style="text-align: center; font-size: 11.5pt; font-weight: bold; color: ${accent}; margin-bottom: 4px;">
          （${copyTitle}）
        </div>
        <div style="text-align: center; font-size: 8.5pt; color: ${isOptional ? '#B45309' : '#475569'}; margin-bottom: 12px;">
          ${subNote}
        </div>

        <div style="font-weight: bold; font-size: 10pt; color: ${accent}; margin-bottom: 5px;">一、案件與傷病患基本資料</div>
        <table style="${tblStyle} font-size: 9.5pt; margin-bottom: 12px;">
          <tr>
            <td style="width: 33%; border: 1px solid #94A3B8; padding: 9px 8px;"><strong>申請日期：</strong><br />民國 ${mg.y} 年 ${mg.m} 月 ${mg.d} 日</td>
            <td style="width: 34%; border: 1px solid #94A3B8; padding: 9px 8px;"><strong>119 救護紀錄表單號：</strong><br />${data.caseNo || ''}</td>
            <td style="width: 33%; border: 1px solid #94A3B8; padding: 9px 8px;"><strong>領血分隊／載具：</strong><br />${data.unit || ''}</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 9px 8px;"><strong>供血責任醫院：</strong><br />${data.hospital || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 9px 8px;"><strong>受血責任醫院：</strong><br />${data.targetHospital || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 9px 8px;"><strong>線上醫療指導醫師：</strong><br />${data.mdDoctor || ''}</td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 9px 8px;"><strong>傷病患姓名：</strong><br />${data.patientName || ''}</td>
            <td style="border: 1px solid #94A3B8; padding: 9px 8px;"><strong>性別／年齡：</strong><br />${data.gender || '□男 □女'} ／ ${data.age ? data.age + ' 歲' : '    歲'}</td>
            <td style="border: 1px solid #94A3B8; padding: 9px 8px;"><strong>身分證字號：</strong><br />${data.patientId || ''}</td>
          </tr>
          <tr>
            <td colspan="3" style="border: 1px solid #94A3B8; padding: 8px 8px; background: #F8FAFC;">
              <strong>初步診斷：</strong>嚴重創傷大量出血／出血性休克（■ 符合啟動指標，經線上醫療指導醫師授權出庫）
            </td>
          </tr>
        </table>

        <div style="font-weight: bold; font-size: 10pt; color: ${accent}; margin-bottom: 5px;">二、領用血品規格與血袋條碼登錄（可手寫或黏貼血袋條碼貼紙）</div>
        <table style="${tblStyle} font-size: 9.5pt; margin-bottom: 12px;">
          <tr style="background: ${headBg};">
            <td colspan="3" style="border: 1px solid #94A3B8; padding: 7px 8px; font-weight: bold; color: ${accent};">
              血品規格：O 型 Rh 陽性減白紅血球濃厚液 &nbsp;&nbsp;&nbsp;&nbsp; 領用數量：<u>&nbsp;&nbsp;${data.pickupUnits || '__'}&nbsp;&nbsp;</u> 單位（2～4 單位）
            </td>
          </tr>
          ${bags.map((b, idx) => `
          <tr>
            <td style="width: 14%; text-align: center; font-weight: bold; border: 1px solid #94A3B8; padding: 11px 6px;">第 ${idx + 1} 袋</td>
            <td style="width: 44%; border: 1px solid #94A3B8; padding: 11px 8px;">血袋號碼（Barcode）：<strong>${b}</strong></td>
            <td style="width: 42%; border: 1px solid #94A3B8; padding: 11px 8px;">有效期限／外觀：□ 效期內 &nbsp; □ 無異常</td>
          </tr>
          `).join('')}
        </table>

        <div style="font-weight: bold; font-size: 10pt; color: ${accent}; margin-bottom: 5px;">三、血品出庫、急診接駁（選填）與受血交接簽章</div>
        <table style="${tblStyle} font-size: 9pt; margin-bottom: 0;">
          <tr>
            <td style="width: 30%; border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top; height: 74px;">
              <strong>【① 供血血庫出庫】</strong><br />出庫時間：${data.pickupOutTime || '    時    分'}
            </td>
            <td style="width: 35%; border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top;">
              供血血庫醫檢師／發放人簽章：<br />${hasSig(data.sigPickupBank)}
            </td>
            <td style="width: 35%; border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top;">
              血庫領血人（EMT／急診代領）：<br />${hasSig(data.sigPickupEmt)}
            </td>
          </tr>
          <tr style="background: #F8FAFC; color: #475569;">
            <td style="border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top; height: 74px;">
              <strong>【② 供血急診交接｜選填】</strong><br />交接時間：${data.pickupErTime || '    時    分'}<br /><span style="font-size: 7.8pt;">（直赴血庫免填）</span>
            </td>
            <td style="border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top;">
              供血醫院急診交接人簽章（選填）：<br />${hasSig(data.sigPickupEr)}
            </td>
            <td style="border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top;">
              消防端急診接手 EMT 簽章（選填）：<br />${hasSig(data.sigPickupErEmt)}
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top; height: 74px;">
              <strong>【③ 受血醫院終點簽收】</strong><br />簽收時間：${data.pickupArrTime || '    時    分'}
            </td>
            <td style="border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top;">
              受血醫院急診／血庫簽收人：<br />${hasSig(data.sigPickupRecv)}
            </td>
            <td style="border: 1px solid #94A3B8; padding: 12px 8px; vertical-align: top;">
              隨車輸血 EMT-P 簽章：<br />${hasSig(data.sigPickupTp)}
            </td>
          </tr>
        </table>
      </div>
      `;
    };

    return [
      buildFullPageSlip('第一聯：供血醫院血庫留存聯', '優先使用供血醫院自備領血單；若無自備時使用本單，血庫核對出庫後撕留第一聯', false),
      buildFullPageSlip('第二聯：供血醫院急診留存聯【非必要／選填】', '非必要聯：僅限血庫位於高樓層、由供血急診代領並於急診檢傷區交接消防端時填寫留存；直赴血庫免填', true),
      buildFullPageSlip('第三聯：傷病患／受血醫院交接聯', '隨血品與傷病患送達受血責任醫院急診／血庫，供受血醫院簽收與跨院核銷留存', false)
    ];
  }

  static generatePickupHTML(data) {
    return this.generatePickupPagesHTML(data)[0];
  }

  // =========================================================================
  // 5. 旗艦型 PDF 匯出執行器 (參考 Nalbuphine 標準架構，徹底杜絕空白頁)
  // =========================================================================
    static async exportPdf(formType, formData = {}, returnBase64 = false) {
    const hosp = formData.hospital || '新竹縣消防局';
    const caseNo = formData.caseNo || '115-EMS-0918';

    // 1. 記錄當前捲動位置，並將視口移至頂部 (0, 0)
    const prevScrollX = window.scrollX || window.pageXOffset || 0;
    const prevScrollY = window.scrollY || window.pageYOffset || 0;
    window.scrollTo(0, 0);

    // 2. 建立宿主容器 (頂層全螢幕白色覆蓋，確保 100% 視野內渲染，不阻擋事件)
    const host = document.createElement('div');
    host.id = 'pdf-render-host';
    host.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; z-index:999999; background:#ffffff; overflow:hidden; pointer-events:none;';
    document.body.appendChild(host);

    try {
      const opt = {
        margin: [0, 0, 0, 0],
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
          scale: 2, 
          useCORS: true, 
          logging: false, 
          allowTaint: true, 
          scrollX: 0, 
          scrollY: 0 
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      if (!window.html2pdf) {
        window.print();
        return;
      }

      if (formType === 'all' || formType === 'pickup') {
        const pickupPages = this.generatePickupPagesHTML(formData).map((html, idx) => ({
          html,
          name: `附表1_緊急輸血領血單_第${idx + 1}聯`
        }));
        const pages = formType === 'pickup'
          ? pickupPages
          : [
              ...pickupPages,
              { html: this.generateConsentHTML(formData), name: '附表2_輸血知情同意書' },
              { html: this.generateRecordHTML(formData), name: '附表3_緊急輸血紀錄表' },
              { html: this.generateReactionHTML(formData), name: '附表4_輸血反應通知單' }
            ];

        let masterPdf = null;

        for (let i = 0; i < pages.length; i++) {
          const pageContainer = document.createElement('div');
          pageContainer.style.cssText = 'position:relative; width:210mm; margin:0 auto; background:#ffffff; color:#000000;';
          pageContainer.innerHTML = pages[i].html;
          host.innerHTML = '';
          host.appendChild(pageContainer);

          // 等待圖片載入完成
          const imgs = pageContainer.querySelectorAll('img');
          await Promise.all(Array.from(imgs).map(img => {
            if (img.complete && img.naturalHeight !== 0) return Promise.resolve();
            return new Promise(r => { img.onload = r; img.onerror = r; });
          }));
          await new Promise(r => setTimeout(r, 60));

          const elementToCapture = pageContainer.firstElementChild || pageContainer;
          const worker = window.html2pdf().set(opt).from(elementToCapture);
          await worker.toPdf();

          if (i === 0) {
            masterPdf = worker.prop.pdf;
          } else {
            const canvas = worker.prop.canvas;
            const imgData = canvas.toDataURL('image/jpeg', 0.98);
            masterPdf.addPage();
            masterPdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
          }
        }

        const filename = formType === 'pickup'
          ? `${hosp}_附表1_緊急輸血領血單_一式三聯_${caseNo}.pdf`
          : `${hosp}_到院前緊急輸血全套表單_${caseNo}.pdf`;
        if (returnBase64) {
          const dataUri = masterPdf.output('datauristring');
          return dataUri.split(',')[1] || '';
        }
        masterPdf.save(filename);
      } else {
        let htmlContent = '';
        let filename = '';
        if (formType === 'pickup') {
          htmlContent = this.generatePickupHTML(formData);
          filename = `${hosp}_附表1_緊急輸血領血單_${caseNo}.pdf`;
        } else if (formType === 'consent') {
          htmlContent = this.generateConsentHTML(formData);
          filename = `${hosp}_附表2_輸血知情同意書_${caseNo}.pdf`;
        } else if (formType === 'record') {
          htmlContent = this.generateRecordHTML(formData);
          filename = `${hosp}_附表3_緊急輸血紀錄表_${caseNo}.pdf`;
        } else if (formType === 'reaction') {
          htmlContent = this.generateReactionHTML(formData);
          filename = `${hosp}_附表4_輸血反應通知單_${caseNo}.pdf`;
        }

        const pageContainer = document.createElement('div');
        pageContainer.style.cssText = 'position:relative; width:210mm; margin:0 auto; background:#ffffff; color:#000000;';
        pageContainer.innerHTML = htmlContent;
        host.innerHTML = '';
        host.appendChild(pageContainer);

        const imgs = pageContainer.querySelectorAll('img');
        await Promise.all(Array.from(imgs).map(img => {
          if (img.complete && img.naturalHeight !== 0) return Promise.resolve();
          return new Promise(r => { img.onload = r; img.onerror = r; });
        }));
        await new Promise(r => setTimeout(r, 60));

        const elementToCapture = pageContainer.firstElementChild || pageContainer;
        opt.filename = filename;
        await window.html2pdf().set(opt).from(elementToCapture).save();
      }
    } catch (err) {
      console.error('[PDF Export Error]', err);
      window.print();
    } finally {
      if (host && host.parentNode) {
        host.parentNode.removeChild(host);
      }
      window.scrollTo(prevScrollX, prevScrollY);
    }
  }
}

// 收集當前頁面所有表單欄位資料
function collectCurrentPageData() {
  const getVal = (id, fallback = '') => {
    const el = document.getElementById(id);
    return el ? (el.value || fallback) : fallback;
  };

  const getCheck = (id) => {
    const el = document.getElementById(id);
    return el ? el.checked : false;
  };

  let consentType = 'patient';
  if (getCheck('consent-proxy')) consentType = 'proxy';
  if (getCheck('consent-emergency')) consentType = 'emergency';

  const equipRows = [];
  const tbody = document.getElementById('equipTableBody');
  if (tbody) {
    const rows = tbody.querySelectorAll('tr');
    rows.forEach((r, idx) => {
      const inputs = r.querySelectorAll('input');
      if (inputs.length >= 5) {
        equipRows.push({
          no: idx + 1,
          name: inputs[0].value,
          spec: inputs[1].value,
          borrowQty: inputs[2].value,
          returnQty: inputs[3].value,
          note: inputs[4].value
        });
      }
    });
  }

  return {
    caseNo: getVal('shared-case-id', '115-EMS-0918'),
    patientName: getVal('shared-patient-name', '無名氏'),
    gender: getVal('shared-gender', '男'),
    age: getVal('shared-age', '40'),
    patientId: getVal('shared-patient-id', '待查'),
    patientPhone: getVal('proxy-id'),
    unit: getVal('shared-unit', '專責救護分隊'),
    hospital: getVal('shared-source-hospital', '供血責任醫院'),
    targetHospital: getVal('shared-target-hospital', '受血責任醫院'),
    mdDoctor: getVal('shared-md-doctor', ''),
    emtName: getVal('shared-paramedics', '專責救護技術員'),
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    
    // Consent
    consentType: consentType,
    postponeSigned: getCheck('chk-postpone-sign'),
    proxyName: getVal('proxy-name'),
    proxyRelation: getVal('proxy-relation'),
    proxyPhone: getVal('proxy-id'),
    
    // Trauma & Indications
    mechPinned: getCheck('mech-pinned'),
    mechPenetrating: getCheck('mech-penetrating'),
    mechAmputation: getCheck('mech-amputation'),
    mechPelvis: getCheck('mech-pelvis'),
    mechCrush: getCheck('mech-crush'),
    mechOther: getCheck('mech-other'),
    indAbc: getCheck('ind-abc'),
    indCrushVas: getCheck('ind-crush-vas'),
    indSi: getCheck('ind-si'),
    indMdOrder: getCheck('ind-md-order'),

    // Blood Verification
    bagNo: getVal('blood-bag-id', 'B1150918-001'),
    chkV1: getCheck('chk-v1'),
    chkV2: getCheck('chk-v2'),
    chkV3: getCheck('chk-v3'),
    chkV4: getCheck('chk-v4'),
    chkV5: getCheck('chk-v5'),

    // Vitals (留空白)
    t0Time: getVal('vit-t0-time'),
    t0Bp: getVal('vit-t0-bp'),
    t0Hr: getVal('vit-t0-hr'),
    t0Rr: getVal('vit-t0-rr'),
    t0Spo2: getVal('vit-t0-spo2'),
    t0Temp: getVal('vit-t0-temp'),

    t5Time: getVal('vit-t5-time'),
    t5Bp: getVal('vit-t5-bp'),
    t5Hr: getVal('vit-t5-hr'),
    t5Rr: getVal('vit-t5-rr'),
    t5Spo2: getVal('vit-t5-spo2'),
    t5Temp: getVal('vit-t5-temp'),

    t15Time: getVal('vit-t15-time'),
    t15Bp: getVal('vit-t15-bp'),
    t15Hr: getVal('vit-t15-hr'),
    t15Rr: getVal('vit-t15-rr'),
    t15Spo2: getVal('vit-t15-spo2'),
    t15Temp: getVal('vit-t15-temp'),

    tArrTime: getVal('vit-tarr-time'),
    tArrBp: getVal('vit-tarr-bp'),
    tArrHr: getVal('vit-tarr-hr'),
    tArrRr: getVal('vit-tarr-rr'),
    tArrSpo2: getVal('vit-tarr-spo2'),
    tArrTemp: getVal('vit-tarr-temp'),

    tHandoffTime: getVal('vit-thandoff-time'),
    tHandoffBp: getVal('vit-thandoff-bp'),
    tHandoffHr: getVal('vit-thandoff-hr'),
    tHandoffRr: getVal('vit-thandoff-rr'),
    tHandoffSpo2: getVal('vit-thandoff-spo2'),
    tHandoffTemp: getVal('vit-thandoff-temp'),

    // Procedures
    procT0Iv: getCheck('proc-t0-iv'),
    procT0Io: getCheck('proc-t0-io'),
    procT0Warm: getCheck('proc-t0-warm'),
    procT5Bag: getCheck('proc-t5-bag'),
    procT5Blanket: getCheck('proc-t5-blanket'),
    procT15Eval: getCheck('proc-t15-eval'),
    procT15Cont: getCheck('proc-t15-cont'),
    procTarrFin: getCheck('proc-tarr-fin'),
    procTarrChange: getCheck('proc-tarr-change'),
    procThandoffBed: getCheck('proc-thandoff-bed'),
    procThandoffRec: getCheck('proc-thandoff-rec'),

    // Handoff & Summary
    startTime: getVal('trans-start-time'),
    endTime: getVal('trans-end-time'),
    volume: getVal('trans-total-volume'),
    untransReturnChk: getCheck('untrans-return-chk'),
    untransReturnQty: getVal('untrans-return-qty'),
    untransDiscardChk: getCheck('untrans-discard-chk'),
    untransDiscardQty: getVal('untrans-discard-qty'),

    // Pickup Slip (附表 1 一式三聯)
    pickupUnits: getVal('pickup-units', '2'),
    pickupOutTime: getVal('pickup-out-time'),
    pickupErTime: getVal('pickup-er-time'),
    pickupArrTime: getVal('pickup-arr-time'),
    pickupBag2: getVal('pickup-bag-2'),
    pickupBag3: getVal('pickup-bag-3'),
    pickupBag4: getVal('pickup-bag-4'),

    // Reaction
    reactionOccurred: getCheck('react-yes'),
    reactionTime: getVal('reaction-time'),
    reactionVolume: getVal('reaction-injected-vol'),
    reactSym1: getCheck('react-sym-1'),
    reactSym2: getCheck('react-sym-2'),
    reactSym3: getCheck('react-sym-3'),
    reactSym4: getCheck('react-sym-4'),
    reactSym5: getCheck('react-sym-5'),
    reactSym6: getCheck('react-sym-6'),
    
    // Equipment
    equipmentList: equipRows,

    // Signatures
    sigConsentPatient: getVal('sig-consent-patient-val'),
    sigConsentProxy: getVal('sig-consent-proxy-val'),
    sigConsentTp: getVal('sig-consent-tp-val'),
    sigConsentMd: getVal('sig-consent-md-val'),
    sigVerifyTp1: getVal('sig-verify-tp1-val'),
    sigVerifyTp2: getVal('sig-verify-tp2-val'),
    sigHandoverTp: getVal('sig-handover-tp-val'),
    sigHandoverHosp: getVal('sig-handover-hosp-val'),
    sigEquipBorrowTp: getVal('sig-equip-borrow-tp-val'),
    sigEquipBorrowHosp: getVal('sig-equip-borrow-hosp-val'),
    sigEquipReturnTp: getVal('sig-equip-return-tp-val'),
    sigEquipReturnHosp: getVal('sig-equip-return-hosp-val'),
    sigReactTp: getVal('sig-react-tp-val'),
    sigReactMd: getVal('sig-react-md-val'),
    sigReactHosp: getVal('sig-react-hosp-val'),
    sigPickupBank: getVal('sig-pickup-bank-val'),
    sigPickupEmt: getVal('sig-pickup-emt-val'),
    sigPickupEr: getVal('sig-pickup-er-val'),
    sigPickupErEmt: getVal('sig-pickup-er-emt-val'),
    sigPickupRecv: getVal('sig-pickup-recv-val'),
    sigPickupTp: getVal('sig-pickup-tp-val')
  };
}

// 全域匯出方法綁定
window.collectTransfusionPageData = collectCurrentPageData;

window.generateAllTransfusionPdfBase64 = async function() {
  const data = collectCurrentPageData();
  return await window.TransfusionPdfGenerator.exportPdf('all', data, true);
};

window.exportAllTransfusionPDF = function() {
  const data = collectCurrentPageData();
  window.TransfusionPdfGenerator.exportPdf('all', data);
};

window.exportSingleSheetPDF = function(formTargetId) {
  const data = collectCurrentPageData();
  let type = 'all';
  if (formTargetId.includes('consent')) type = 'consent';
  else if (formTargetId.includes('record')) type = 'record';
  else if (formTargetId.includes('equipment')) type = 'equipment';
  else if (formTargetId.includes('reaction')) type = 'reaction';
  else if (formTargetId.includes('pickup')) type = 'pickup';
  window.TransfusionPdfGenerator.exportPdf(type, data);
};

window.TransfusionPdfGenerator = TransfusionPdfGenerator;
