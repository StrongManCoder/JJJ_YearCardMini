// pages/records/records.js
const scenicsData = require('../../data/scenics.js');
const storageUtil = require('../../utils/storage.js');
const timeMatcher = require('../../utils/timeMatcher.js');

Page({
  data: {
    activeTab: 'timeline', // timeline, visited, favorites
    cardSettings: {},
    stats: {},
    logs: [],
    visitedSpots: [],
    favoritesList: [],

    // 成本编辑弹窗
    showCostModal: false,
    tempCost: 198
  },

  onLoad() {
    this.refreshRecords();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2, hidden: false });
    }
    this.refreshRecords();
  },

  onPullDownRefresh() {
    this.refreshRecords();
    wx.stopPullDownRefresh();
  },

  refreshRecords() {
    const settings = storageUtil.getCardSettings();
    const logs = storageUtil.getCheckinLogs();
    const now = new Date();

    // 统计各景点使用情况
    const spotUsageMap = {};
    const visitedList = [];
    const visitedIds = new Set();

    scenicsData.forEach(s => {
      const usage = storageUtil.getSpotUsage(s);
      spotUsageMap[s.id] = usage;
      if (usage.usedCount > 0) {
        visitedIds.add(s.id);
        visitedList.push({
          ...s,
          usage: usage,
          availability: timeMatcher.checkScenicAvailability(s, now)
        });
      }
    });

    // 收藏列表
    const favIds = storageUtil.getFavorites();
    const favList = scenicsData.filter(s => favIds.includes(String(s.id))).map(s => ({
      ...s,
      usage: spotUsageMap[s.id] || storageUtil.getSpotUsage(s),
      availability: timeMatcher.checkScenicAvailability(s, now)
    }));

    // 全局统计
    const stats = storageUtil.getGlobalStats(scenicsData);

    this.setData({
      cardSettings: settings,
      tempCost: settings.cardPrice,
      logs: logs,
      visitedSpots: visitedList,
      favoritesList: favList,
      stats: stats
    });
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
  },

  deleteCheckin(e) {
    const logId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认撤销该次打卡',
      content: '撤销后该景点的使用次数将恢复，并自动更新回本统计。确定要撤销吗？',
      success: res => {
        if (res.confirm) {
          storageUtil.removeCheckin(logId);
          wx.showToast({ title: '已撤销', icon: 'success' });
          this.refreshRecords();
        }
      }
    });
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${id}`
    });
  },

  goToHome() {
    wx.switchTab({
      url: '/pages/index/index'
    });
  },

  // --- 成本修改弹窗 ---

  openEditCostModal() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: true });
    }
    this.setData({
      showCostModal: true,
      tempCost: this.data.cardSettings.cardPrice
    });
  },

  closeCostModal() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: false });
    }
    this.setData({ showCostModal: false });
  },

  onTempCostInput(e) {
    this.setData({ tempCost: Number(e.detail.value) });
  },

  saveCost() {
    const price = Number(this.data.tempCost);
    if (!price || price <= 0) {
      wx.showToast({ title: '请输入正确的金额', icon: 'none' });
      return;
    }
    const settings = {
      ...this.data.cardSettings,
      cardPrice: price
    };
    storageUtil.saveCardSettings(settings);
    wx.showToast({ title: '保存成功', icon: 'success' });
    this.closeCostModal();
    this.refreshRecords();
  },

  stopBubble() {}
});
