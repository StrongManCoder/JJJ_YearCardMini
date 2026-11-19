// pages/detail/detail.js
const scenicsData = require('../../data/scenics.js');
const locationUtil = require('../../utils/location.js');
const timeMatcher = require('../../utils/timeMatcher.js');
const storageUtil = require('../../utils/storage.js');

// 官方预约小程序配置（京津冀文旅年卡）
const BOOKING_APP_ID = 'wxe3b22925bc89aafa';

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

    // 地区显示去重：province/city/district 语义重复的只保留一个
    // （"北京 · 北京市 · 昌平区"→"北京 · 昌平区"；比较时忽略结尾"市"字）
    const regionParts = [];
    [spot.province, spot.city, spot.district].forEach(p => {
      if (!p) return;
      const key = p.replace(/市$/, '');
      const dup = regionParts.some(r => r.replace(/市$/, '') === key);
      if (!dup) regionParts.push(p);
    });

    this.setData({
      spot: {
        ...spot,
        regionText: regionParts.join(' · '),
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

  // 跳转到官方预约小程序（京津冀文旅年卡）
  goBooking() {
    wx.navigateToMiniProgram({
      appId: BOOKING_APP_ID,
      // 不传 path，跳对方首页（对方改版不影响入口稳定性），用户自行进入预约模块
      envVersion: 'release',
      fail: (err) => {
        // 开发者工具不支持跨小程序跳转；真机上极少数失败时兜底提示
        console.warn('[预约跳转] 失败:', err);
        wx.showModal({
          title: '请手动预约',
          content: (this.data.spot.booking_notice || '该景区需提前预约') + '\n\n微信搜索小程序「京津冀文旅年卡」即可办理预约。',
          showCancel: false
        });
      }
    });
  },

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
