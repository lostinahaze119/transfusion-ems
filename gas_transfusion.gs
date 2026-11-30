/**
 * 新竹縣政府消防局 到院前緊急輸血系統 - Google Apps Script 後端 (gas_transfusion.gs)
 * 職責：
 * 1. Google 雲端硬碟資料庫：自動建立「新竹縣到院前緊急輸血表單」資料夾與「新竹縣到院前緊急輸血紀錄總表」試算表
 * 2. 表單紀錄與全套 5 頁 A4 PDF 上傳雲端硬碟歸檔
 * 3. 一次性遠端醫療指導醫師簽核連結（支援【附表 2】同意書與【附表 4】輸血反應通知單）
 *
 * 部署步驟：
 * 1. 前往 Google 雲端硬碟 -> 新增 -> 更多 -> Google Apps Script
 * 2. 清空裡面所有程式碼，將本檔案內容完整貼上並儲存。
 * 3. 點選右上角「部署」->「新增部署作業」-> 類型選「網頁應用程式」。
 *    - 執行身分：我 (Me)
 *    - 誰可以存取：任何人 (Anyone)
 * 4. 複製產出的 Web App URL (/exec)，貼入線上表單「雲端設定」或寫入預設網址即可。
 */

const FOLDER_NAME = "新竹縣到院前緊急輸血表單";
const SPREADSHEET_NAME = "新竹縣到院前緊急輸血紀錄總表";
const SIGN_SHEET_NAME = "到院前輸血遠端簽核";

const EXPECTED_HEADERS = [
  "記錄識別碼",
  "歸檔時間",
  "119 救護紀錄表單號",
  "出勤分隊／載具",
  "病患姓名",
  "性別",
  "年齡",
  "身分證字號",
  "供血責任醫院",
  "受血責任醫院",
  "出勤 EMT-P／領血人員",
  "線上醫療指導醫師",
  "同意書簽署模式",
  "指導醫師遠端簽核狀態",
  "血袋號碼",
  "輸血總量(ml)",
  "發生不良反應",
  "雲端全套 PDF 連結"
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const postData = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const action = postData.action || "submitRecord";
    const ss = getOrCreateSpreadsheet(SPREADSHEET_NAME);

    if (action === "createSignRequest") {
      return handleCreateSignRequest(ss, postData);
    }
    if (action === "submitMdSign") {
      return handleSubmitMdSign(ss, postData);
    }
    if (action === "submitRecord") {
      return handleSubmitRecord(ss, postData);
    }
    return jsonResponse({ result: "error", message: "未知的 POST action: " + action });
  } catch (err) {
    return jsonResponse({ result: "error", message: err.toString() });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = params.action || "";
    const ss = getOrCreateSpreadsheet(SPREADSHEET_NAME);

    if (action === "getSignStatus") {
      return handleGetSignStatus(ss, params.signId, params.token);
    }
    return jsonResponse({
      result: "ok",
      service: "Hsinchu EMS Prehospital Transfusion API",
      spreadsheetUrl: ss.getUrl()
    });
  } catch (err) {
    return jsonResponse({ result: "error", message: err.toString() });
  }
}

function ensureMainSheetHeaders(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(EXPECTED_HEADERS);
    sheet.getRange(1, 1, 1, EXPECTED_HEADERS.length).setFontWeight("bold").setBackground("#1D1D1F").setFontColor("#FFFFFF");
    sheet.setFrozenRows(1);
  }
}

function handleSubmitRecord(ss, postData) {
  const sheet = ss.getSheets()[0];
  ensureMainSheetHeaders(sheet);

  const folder = getOrCreateFolder(FOLDER_NAME);
  const caseNo = String(postData.caseNo || postData.recordId || "未填案號");
  const unit = String(postData.unit || "救護分隊");
  const targetFileName = postData.fileName || `${unit}_${caseNo}_到院前緊急輸血全套表單.pdf`;

  let driveFileUrl = "";
  if (postData.pdfBase64) {
    const pdfBlob = Utilities.newBlob(
      Utilities.base64Decode(postData.pdfBase64),
      "application/pdf",
      targetFileName
    );
    const pdfFile = folder.createFile(pdfBlob);
    driveFileUrl = pdfFile.getUrl();
  }

  const nowStr = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy/MM/dd HH:mm:ss");
  const rowData = [
    postData.recordId || ("REC_" + Date.now()),
    nowStr,
    caseNo,
    unit,
    postData.patientName || "",
    postData.gender || "",
    postData.age || "",
    postData.patientId || "",
    postData.hospital || "",
    postData.targetHospital || "",
    postData.emtName || "",
    postData.mdDoctor || "",
    postData.consentType || "",
    postData.mdSignStatus || "未遠端簽核",
    postData.bagNo || "",
    postData.volume || "",
    postData.reactionOccurred ? "是" : "否",
    driveFileUrl
  ];

  sheet.appendRow(rowData);
  const lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 3).setNumberFormat("@");

  // 歸檔 PDF 後清除暫存遠端簽名圖檔
  if (Array.isArray(postData.remoteTokens)) {
    postData.remoteTokens.forEach(item => {
      if (item && item.signId && item.token) {
        purgeRemoteSignImage(ss, item.signId, item.token);
      }
    });
  }

  return jsonResponse({
    result: "success",
    sheetRow: lastRow,
    driveUrl: driveFileUrl,
    spreadsheetUrl: ss.getUrl()
  });
}

function purgeRemoteSignImage(ss, signId, token) {
  const sheet = ss.getSheetByName(SIGN_SHEET_NAME);
  if (!sheet) return;
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(signId) && String(values[i][1]) === String(token)) {
      sheet.getRange(i + 1, 14).setValue("[已歸檔PDF，原圖已清除]");
      break;
    }
  }
}

function getOrCreateSignSheet(ss) {
  let sheet = ss.getSheetByName(SIGN_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SIGN_SHEET_NAME);
    sheet.appendRow([
      "signId",
      "token",
      "createdAt",
      "expiresAt",
      "status",
      "caseNo",
      "unit",
      "patientInfo",
      "sourceHospital",
      "targetHospital",
      "consentType",
      "emtName",
      "mdDoctor",
      "mdSignature",
      "mdSignedAt",
      "targetType",
      "extraInfo"
    ]);
    sheet.getRange(1, 1, 1, 17).setFontWeight("bold").setBackground("#1D1D1F").setFontColor("#FFFFFF");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function handleCreateSignRequest(ss, postData) {
  const sheet = getOrCreateSignSheet(ss);
  const signId = postData.signId || ("TXSIG_" + Date.now());
  const token = postData.token || Utilities.getUuid().replace(/-/g, "").slice(0, 12);
  const nowMs = Date.now();
  const createdAt = Utilities.formatDate(new Date(nowMs), "Asia/Taipei", "yyyy/MM/dd HH:mm:ss");
  const expiresAt = nowMs + 24 * 60 * 60 * 1000;

  sheet.appendRow([
    signId,
    token,
    createdAt,
    expiresAt,
    "pending",
    String(postData.caseNo || ""),
    String(postData.unit || ""),
    String(postData.patientInfo || ""),
    String(postData.sourceHospital || ""),
    String(postData.targetHospital || ""),
    String(postData.consentType || ""),
    String(postData.emtName || ""),
    String(postData.mdDoctor || ""),
    "",
    "",
    String(postData.targetType || "consent"),
    String(postData.extraInfo || "")
  ]);

  const lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 6).setNumberFormat("@");

  return jsonResponse({
    result: "success",
    signId: signId,
    token: token,
    createdAt: createdAt
  });
}

function handleGetSignStatus(ss, signId, token) {
  if (!signId || !token) {
    return jsonResponse({ result: "error", message: "缺少簽核識別碼或驗證碼" });
  }
  const sheet = getOrCreateSignSheet(ss);
  const values = sheet.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (String(row[0]) === String(signId) && String(row[1]) === String(token)) {
      const expiresAt = Number(row[3] || 0);
      const isExpired = expiresAt > 0 && Date.now() > expiresAt && row[4] === "pending";
      return jsonResponse({
        result: "success",
        signId: row[0],
        status: isExpired ? "expired" : row[4],
        caseNo: row[5],
        unit: row[6],
        patientInfo: row[7],
        sourceHospital: row[8],
        targetHospital: row[9],
        consentType: row[10],
        emtName: row[11],
        mdDoctor: row[12],
        mdSignature: row[13] || "",
        mdSignedAt: row[14] || "",
        targetType: row[15] || "consent",
        extraInfo: row[16] || ""
      });
    }
  }

  return jsonResponse({ result: "error", message: "找不到對應的遠端簽核案件" });
}

function handleSubmitMdSign(ss, postData) {
  const signId = postData.signId;
  const token = postData.token;
  const sig = postData.mdSignature;

  if (!signId || !token || !sig) {
    return jsonResponse({ result: "error", message: "缺少簽核必要資料" });
  }

  if (String(sig).length > 48000) {
    return jsonResponse({ result: "error", message: "簽名圖檔超過試算表儲存上限，請重新簽署" });
  }

  const sheet = getOrCreateSignSheet(ss);
  const values = sheet.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (String(row[0]) === String(signId) && String(row[1]) === String(token)) {
      if (row[4] === "signed") {
        return jsonResponse({ result: "error", message: "此簽核連結已完成簽署，無法重複覆蓋" });
      }
      const expiresAt = Number(row[3] || 0);
      if (expiresAt > 0 && Date.now() > expiresAt) {
        return jsonResponse({ result: "error", message: "此簽核連結已超過 24 小時效期" });
      }

      const signedAt = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy/MM/dd HH:mm:ss");
      const rowIndex = i + 1;
      sheet.getRange(rowIndex, 5).setValue("signed");
      if (postData.mdDoctor) {
        sheet.getRange(rowIndex, 13).setValue(String(postData.mdDoctor));
      }
      sheet.getRange(rowIndex, 14).setValue(sig);
      sheet.getRange(rowIndex, 15).setValue(signedAt);

      return jsonResponse({
        result: "success",
        status: "signed",
        mdSignedAt: signedAt
      });
    }
  }

  return jsonResponse({ result: "error", message: "無效的簽核連結或驗證碼錯誤" });
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateFolder(folderName) {
  const folders = DriveApp.getFoldersByName(folderName);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(folderName);
}

function getOrCreateSpreadsheet(sheetName) {
  const files = DriveApp.getFilesByName(sheetName);
  if (files.hasNext()) {
    return SpreadsheetApp.open(files.next());
  }
  const ss = SpreadsheetApp.create(sheetName);
  const folder = getOrCreateFolder(FOLDER_NAME);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  return ss;
}
