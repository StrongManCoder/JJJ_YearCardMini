// pages/mine/mine.js
const storageUtil = require('../../utils/storage.js');
const scenicsData = require('../../data/scenics.js');

Page({
  data: {
    cardSettings: {},
    scenicCount: 0
  },

  onLoad() {
    this.setData({
      cardSettings: storageUtil.getCardSettings(),
      scenicCount: scenicsData.length
    });
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3 });
    }
    this.setData({
      cardSettings: storageUtil.getCardSettings()
    });
  },

  exportRecords() {
    const logs = storageUtil.getCheckinLogs();
    const stats = storageUtil.getGlobalStats(scenicsData);

    if (logs.length === 0) {
      wx.showToast({ title: '暂无打卡记录可导出', icon: 'none' });
      return;
    }

    let text = `【京津冀旅游年卡 (臻选版) 出游战报】\n`;
    text += `累计打卡景区: ${stats.visitedSpotsCount} 个\n`;
    text += `累计游玩次数: ${stats.totalCheckinTimes} 次\n`;
    text += `累计已省门票: ¥${stats.totalSaved} 元\n`;
    text += `年卡回本率: ${stats.returnRate}%\n\n`;
    text += `【详细打卡明细】\n`;

    logs.forEach((log, index) => {
      text += `${index + 1}. [${log.date}] ${log.scenicName} (${log.district}) - 省 ¥${log.costSaved}`;
      if (log.remark) text += ` | 备注: ${log.remark}`;
      text += `\n`;
    });

    wx.setClipboardData({
      data: text,
      success() {
        wx.showModal({
          title: '导出成功',
          content: '出游账本与省钱战报已复制到您的剪贴板，您可以粘贴至微信聊天或备忘录中保存！',
          showCancel: false
        });
      }
    });
  },

  backupToClipboard() {
    const backup = storageUtil.exportBackup();
    const json = JSON.stringify(backup);

    wx.setClipboardData({
      data: json,
      success() {
        wx.showModal({
          title: '✅ 备份成功',
          content: `完整备份数据已复制到剪贴板（打卡 ${backup.checkinLogs.length} 条 / 收藏 ${backup.favorites.length} 项 / 年卡设置 1 份）。\n\n请立即粘贴保存到微信收藏、备忘录或发给文件传输助手。换手机或重装小程序后，复制这段备份码即可一键恢复！`,
          confirmText: '知道了',
          showCancel: false
        });
      }
    });
  },

  restoreFromClipboard() {
    wx.getClipboardData({
      success: res => {
        const parsed = storageUtil.parseBackup(res.data);
        if (!parsed.ok) {
          wx.showToast({ title: parsed.message, icon: 'none', duration: 2500 });
          return;
        }

        const { checkinLogs, favorites, cardSettings } = parsed.data;
        const summary = `打卡记录 ${checkinLogs.length} 条 / 收藏 ${favorites.length} 项${cardSettings ? ' / 年卡设置 1 份' : ''}`;

        wx.showModal({
          title: '确认恢复备份？',
          content: `备份内容：${summary}。\n\n⚠️ 恢复将覆盖当前全部数据，且无法撤销！`,
          confirmText: '覆盖恢复',
          confirmColor: '#D97706',
          success: r => {
            if (r.confirm) {
              this.doRestore(parsed.data);
            }
          }
        });
      },
      fail() {
        wx.showToast({ title: '无法读取剪贴板', icon: 'none' });
      }
    });
  },

  doRestore(data) {
    const res = storageUtil.importBackup(data);
    if (res.ok) {
      this.setData({
        cardSettings: storageUtil.getCardSettings()
      });
      wx.showModal({
        title: '🎉 恢复成功',
        content: `已恢复打卡 ${res.counts.checkins} 条、收藏 ${res.counts.favorites} 项${res.counts.hasSettings ? '及年卡设置' : ''}。您的足迹与回本统计已回来啦！`,
        showCancel: false
      });
    } else {
      wx.showToast({ title: res.message, icon: 'none', duration: 2500 });
    }
  },

  openResetModal() {
    wx.showModal({
      title: '高风险操作：重置打卡数据',
      content: '确定要清空所有景区的打卡记录吗？清空后历史记录与回本金额将被归零，且无法撤销！',
      confirmColor: '#EF4444',
      success: res => {
        if (res.confirm) {
          storageUtil.saveCheckinLogs([]);
          wx.showToast({ title: '已清空打卡数据', icon: 'success' });
        }
      }
    });
  },

  copySourceUrl() {
    wx.setClipboardData({
      data: 'https://miniapp.zglynp.com/ml/2027ml/zhenxuan/',
      success() {
        wx.showToast({ title: '官方目录链接已复制', icon: 'success' });
      }
    });
  }
});
