/**
 * 本地存储与核销打卡数据管理模块
 */

const STORAGE_KEYS = {
  CHECKIN_LOGS: 'jjj_checkin_logs_v1',
  CARD_SETTINGS: 'jjj_card_settings_v1',
  FAVORITES: 'jjj_favorites_v1'
};

/**
 * 获取所有打卡记录列表
 */
function getCheckinLogs() {
  try {
    return wx.getStorageSync(STORAGE_KEYS.CHECKIN_LOGS) || [];
  } catch (e) {
    return [];
  }
}

/**
 * 保存打卡记录列表
 */
function saveCheckinLogs(logs) {
  try {
    wx.setStorageSync(STORAGE_KEYS.CHECKIN_LOGS, logs);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * 获取年卡设置 (如本金金额)
 */
function getCardSettings() {
  try {
    const defaultSettings = {
      cardPrice: 198, // 臻选版常见面值
      cardName: '2027京津冀旅游年卡 (臻选版)',
      validYear: '2027'
    };
    return Object.assign(defaultSettings, wx.getStorageSync(STORAGE_KEYS.CARD_SETTINGS) || {});
  } catch (e) {
    return { cardPrice: 198, cardName: '2027京津冀旅游年卡 (臻选版)', validYear: '2027' };
  }
}

/**
 * 保存年卡设置
 */
function saveCardSettings(settings) {
  try {
    wx.setStorageSync(STORAGE_KEYS.CARD_SETTINGS, settings);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * 查询某个景点的核销使用情况
 * @param {Object} spot 
 * @returns {Object} { usedCount: number, quotaCount: number, isExhausted: boolean, statusLabel: string, progressPercent: number }
 */
function getSpotUsage(spot) {
  if (!spot) return { usedCount: 0, quotaCount: 1, isExhausted: false, statusLabel: '未去过', progressPercent: 0 };

  const logs = getCheckinLogs();
  const spotId = String(spot.id);
  const groupKey = spot.group_key;

  // 统计匹配的打卡记录
  let usedCount = 0;
  for (const log of logs) {
    if (groupKey && log.groupKey === groupKey) {
      usedCount++;
    } else if (String(log.scenicId) === spotId) {
      usedCount++;
    }
  }

  const quotaCount = spot.quota_count || 1;
  const isUnlimited = spot.quota_type === 'unlimited';
  const isExhausted = !isUnlimited && usedCount >= quotaCount;

  let statusLabel = '未去过';
  let progressPercent = 0;

  if (isUnlimited) {
    statusLabel = usedCount > 0 ? `已玩 ${usedCount} 次 (不限次)` : '不限次畅玩';
    progressPercent = 100;
  } else if (isExhausted) {
    statusLabel = '次数已用完';
    progressPercent = 100;
  } else if (usedCount > 0) {
    statusLabel = `剩余 ${quotaCount - usedCount} 次`;
    progressPercent = Math.min(100, Math.round((usedCount / quotaCount) * 100));
  } else {
    statusLabel = `可用 ${quotaCount} 次`;
    progressPercent = 0;
  }

  return {
    usedCount,
    quotaCount,
    isUnlimited,
    isExhausted,
    statusLabel,
    progressPercent
  };
}

/**
 * 添加打卡核销记录
 * @param {Object} spot 景点信息
 * @param {Object} logData { date, costSaved, remark, peopleCount }
 */
function addCheckin(spot, logData = {}) {
  const logs = getCheckinLogs();
  const newLog = {
    id: `chk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    scenicId: String(spot.id),
    scenicName: spot.name,
    groupKey: spot.group_key || '',
    district: spot.district || spot.city,
    date: logData.date || new Date().toISOString().substring(0, 10),
    costSaved: Number(logData.costSaved || spot.price || 0),
    peopleCount: Number(logData.peopleCount || 1),
    remark: logData.remark || '',
    createdAt: Date.now()
  };

  logs.unshift(newLog);
  saveCheckinLogs(logs);
  return newLog;
}

/**
 * 删除打卡记录 (撤销)
 * @param {string} logId 
 */
function removeCheckin(logId) {
  let logs = getCheckinLogs();
  logs = logs.filter(l => l.id !== logId);
  saveCheckinLogs(logs);
  return true;
}

/**
 * 获取全局统计与回本看板数据
 * @param {Array} allScenics 全部景点列表
 */
function getGlobalStats(allScenics = []) {
  const logs = getCheckinLogs();
  const settings = getCardSettings();

  let totalSaved = 0;
  const visitedSpotIds = new Set();
  const groupUsedMap = {};

  for (const log of logs) {
    totalSaved += Number(log.costSaved || 0);
    visitedSpotIds.add(String(log.scenicId));
    if (log.groupKey) {
      groupUsedMap[log.groupKey] = (groupUsedMap[log.groupKey] || 0) + 1;
    }
  }

  // 统计已用完的景点数
  let exhaustedCount = 0;
  let remainingCount = 0;

  for (const spot of allScenics) {
    const usage = getSpotUsage(spot);
    if (usage.isExhausted) {
      exhaustedCount++;
    } else {
      remainingCount++;
    }
  }

  const cardCost = Number(settings.cardPrice || 198);
  const returnRate = cardCost > 0 ? Math.round((totalSaved / cardCost) * 100) : 0;
  const isBreakEven = totalSaved >= cardCost;

  return {
    totalScenics: allScenics.length,
    visitedSpotsCount: visitedSpotIds.size,
    totalCheckinTimes: logs.length,
    totalSaved: Math.round(totalSaved * 10) / 10,
    cardCost,
    returnRate,
    isBreakEven,
    surplus: Math.round((totalSaved - cardCost) * 10) / 10,
    exhaustedCount,
    remainingCount
  };
}

/**
 * 收藏功能
 */
function getFavorites() {
  try {
    return wx.getStorageSync(STORAGE_KEYS.FAVORITES) || [];
  } catch (e) {
    return [];
  }
}

function toggleFavorite(spotId) {
  let favs = getFavorites();
  const sid = String(spotId);
  const index = favs.indexOf(sid);
  let isFav = false;
  if (index > -1) {
    favs.splice(index, 1);
    isFav = false;
  } else {
    favs.unshift(sid);
    isFav = true;
  }
  wx.setStorageSync(STORAGE_KEYS.FAVORITES, favs);
  return isFav;
}

function isFavorite(spotId) {
  const favs = getFavorites();
  return favs.includes(String(spotId));
}

/**
 * 数据备份：导出全部业务数据为可序列化对象
 */
function exportBackup() {
  return {
    app: 'jjj-yearcard',
    version: 1,
    exportedAt: new Date().toISOString(),
    checkinLogs: getCheckinLogs(),
    cardSettings: getCardSettings(),
    favorites: getFavorites()
  };
}

/**
 * 数据备份：解析备份字符串（JSON）
 * @param {string} raw 剪贴板原始文本
 * @returns {Object} { ok: true, data } 或 { ok: false, message }
 */
function parseBackup(raw) {
  if (!raw || typeof raw !== 'string') {
    return { ok: false, message: '剪贴板中没有内容' };
  }
  const text = raw.trim();
  if (!text.startsWith('{') || text.indexOf('jjj-yearcard') === -1) {
    return { ok: false, message: '剪贴板内容不是本小程序的备份数据' };
  }
  try {
    const data = JSON.parse(text);
    if (!data || data.app !== 'jjj-yearcard' || !Array.isArray(data.checkinLogs)) {
      return { ok: false, message: '备份数据格式不正确或已损坏' };
    }
    return { ok: true, data };
  } catch (e) {
    return { ok: false, message: '备份数据解析失败，请确认复制的是完整备份' };
  }
}

/**
 * 数据备份：恢复（覆盖式写入全部业务数据）
 * @param {Object} data parseBackup 返回的备份对象
 * @returns {Object} { ok: true, counts } 或 { ok: false, message }
 */
function importBackup(data) {
  try {
    if (!data || data.app !== 'jjj-yearcard' || !Array.isArray(data.checkinLogs)) {
      return { ok: false, message: '备份数据格式不正确' };
    }
    saveCheckinLogs(data.checkinLogs);
    if (data.cardSettings && typeof data.cardSettings === 'object') {
      saveCardSettings(data.cardSettings);
    }
    if (Array.isArray(data.favorites)) {
      wx.setStorageSync(STORAGE_KEYS.FAVORITES, data.favorites);
    }
    return {
      ok: true,
      counts: {
        checkins: data.checkinLogs.length,
        favorites: Array.isArray(data.favorites) ? data.favorites.length : 0,
        hasSettings: !!(data.cardSettings && typeof data.cardSettings === 'object')
      }
    };
  } catch (e) {
    return { ok: false, message: '恢复失败：数据写入异常' };
  }
}

module.exports = {
  getCheckinLogs,
  saveCheckinLogs,
  getCardSettings,
  saveCardSettings,
  getSpotUsage,
  addCheckin,
  removeCheckin,
  getGlobalStats,
  getFavorites,
  toggleFavorite,
  isFavorite,
  exportBackup,
  parseBackup,
  importBackup
};
