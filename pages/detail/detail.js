// pages/detail/detail.js
const scenicsData = require('../../data/scenics.js');
const locationUtil = require('../../utils/location.js');
const timeMatcher = require('../../utils/timeMatcher.js');
const storageUtil = require('../../utils/storage.js');

Page({
  data: {
    spot: null,
    distanceKm: null,
    distanceFormatted: '',
    spotLogs: [],
    isFav: false,

    // 打卡弹窗
    showModal: false,
    checkinForm: {
      date: '',
      costSaved: 0,
      peopleCount: 1,
      remark: ''
    }
  },

  onLoad(options) {
    const id = options.id;
    const spot = scenicsData.find(s => String(s.id) === String(id));
    if (!spot) {
      wx.showToast({ title: '未找到景点', icon: 'error' });
      setTimeout(() => wx.navigateBack(), 1500);
      return;
    }

    wx.setNavigationBarTitle({
      title: spot.name
    });

    this.initSpotData(spot);
  },

  onShow() {
    if (this.data.spot) {
      this.refreshSpotStatus(this.data.spot);
    }
  },

  initSpotData(spot) {
    // 获取定位计算距离
    locationUtil.getCurrentLocation().then(loc => {
      let distKm = null;
      if (loc && spot.latitude && spot.longitude) {
        distKm = locationUtil.getDistance(loc.latitude, loc.longitude, spot.latitude, spot.longitude);
      }
      this.setData({
        distanceKm: distKm,
        distanceFormatted: locationUtil.formatDistance(distKm)
      });
    });

    this.refreshSpotStatus(spot);
  },

  refreshSpotStatus(spot) {
    const now = new Date();
    const avail = timeMatcher.checkScenicAvailability(spot, now);
    const usage = storageUtil.getSpotUsage(spot);
    const timeSummary = timeMatcher.formatTimeSummary(spot);
    const fav = storageUtil.isFavorite(spot.id);

    // 获取打卡记录
    const allLogs = storageUtil.getCheckinLogs();
    const spotLogs = allLogs.filter(l => {
      if (spot.group_key && l.groupKey === spot.group_key) return true;
      return String(l.scenicId) === String(spot.id);
    });

    this.setData({
      spot: {
        ...spot,
        availability: avail,
        usage: usage,
        timeSummary: timeSummary
      },
      spotLogs: spotLogs,
      isFav: fav
    });
  },

  copyAddress() {
    if (!this.data.spot) return;
    wx.setClipboardData({
      data: this.data.spot.address,
      success() {
        wx.showToast({ title: '地址已复制', icon: 'success' });
      }
    });
  },

  makePhoneCall() {
    if (!this.data.spot || !this.data.spot.tel) return;
    wx.makePhoneCall({
      phoneNumber: this.data.spot.tel
    });
  },

  openNavigation() {
    if (!this.data.spot) return;
    locationUtil.openMapNavigation(this.data.spot);
  },

  toggleFav() {
    if (!this.data.spot) return;
    const res = storageUtil.toggleFavorite(this.data.spot.id);
    this.setData({ isFav: res });
    wx.showToast({
      title: res ? '已加入心愿单' : '已取消收藏',
      icon: 'none'
    });
  },

  // --- 打卡弹窗逻辑 ---

  openCheckinModal() {
    const todayStr = timeMatcher.formatDate(new Date());
    const spot = this.data.spot;
    this.setData({
      showModal: true,
      checkinForm: {
        date: todayStr,
        costSaved: spot.price || 0,
        peopleCount: 1,
        remark: ''
      }
    });
  },

  closeModal() {
    this.setData({ showModal: false });
  },

  onDateChange(e) {
    this.setData({ 'checkinForm.date': e.detail.value });
  },

  onCostChange(e) {
    this.setData({ 'checkinForm.costSaved': Number(e.detail.value) });
  },

  onMinusPeople() {
    if (this.data.checkinForm.peopleCount > 1) {
      const p = this.data.checkinForm.peopleCount - 1;
      const basePrice = this.data.spot.price || 0;
      this.setData({
        'checkinForm.peopleCount': p,
        'checkinForm.costSaved': p * basePrice
      });
    }
  },

  onPlusPeople() {
    const p = this.data.checkinForm.peopleCount + 1;
    const basePrice = this.data.spot.price || 0;
    this.setData({
      'checkinForm.peopleCount': p,
      'checkinForm.costSaved': p * basePrice
    });
  },

  onRemarkChange(e) {
    this.setData({ 'checkinForm.remark': e.detail.value });
  },

  submitCheckin() {
    const { spot, checkinForm } = this.data;
    storageUtil.addCheckin(spot, checkinForm);

    wx.showToast({
      title: '打卡记录已保存',
      icon: 'success'
    });

    this.closeModal();
    this.refreshSpotStatus(spot);
  },

  deleteLog(e) {
    const logId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认撤销打卡',
      content: '撤销后将恢复该次核销额度并扣减已省金额，确定要撤销吗？',
      success: res => {
        if (res.confirm) {
          storageUtil.removeCheckin(logId);
          wx.showToast({ title: '已撤销', icon: 'success' });
          this.refreshSpotStatus(this.data.spot);
        }
      }
    });
  },

  stopBubble() {}
});
