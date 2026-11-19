// pages/index/index.js
const app = getApp();
const scenicsData = require('../../data/scenics.js');
const locationUtil = require('../../utils/location.js');
const timeMatcher = require('../../utils/timeMatcher.js');
const storageUtil = require('../../utils/storage.js');

Page({
  data: {
    // 原始与处理后的景点数据
    allScenics: [],
    filteredScenics: [],

    // 统计总览
    stats: {},
    availableCount: 0,
    beijingCount: 0,
    tianjinCount: 0,
    hebeiCount: 0,
    vipCount: 0,
    featuredCount: 0,

    // 用户位置
    userLocation: null,
    userLocationName: '北京 (默认)',

    // 筛选条件
    searchKeyword: '',
    quotaFilter: 'all', // all, vip, featured, unvisited, exhausted, unlimited
    timeFilter: 'all',  // all, available, nobooking, early, upcoming
    selectedRegionKey: 'all', // all, bj_all, tj_all, hb_all, 或具体区县名
    provinceFilter: 'all', // all, 北京, 天津, 河北
    districtFilter: '',    // 区县名称

    // 排序
    currentSort: 'default', // default, distance, price_desc, level
    currentSortLabel: '默认排序',
    sortShortLabel: '排序',

    // 区县聚合列表
    beijingDistricts: [],

    // 打卡模态弹窗
    showCheckinModal: false,
    activeModalSpot: null,
    checkinForm: {
      date: '',
      costSaved: 0,
      peopleCount: 1,
      remark: ''
    }
  },

  onLoad() {
    this.initData();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0, hidden: false });
    }
    // 每次页面展示时重新计算打卡状态和全局统计（因为可能在详情页打卡）
    this.refreshScenicStatus();
  },

  onPullDownRefresh() {
    this.initData();
    wx.stopPullDownRefresh();
  },

  /**
   * 初始化数据
   */
  initData() {
    // 获取定位
    locationUtil.getCurrentLocation().then(loc => {
      this.setData({
        userLocation: loc,
        userLocationName: loc.isDefault ? '北京 (默认)' : '已获取定位'
      });
      this.refreshScenicStatus();
    });

    // 提取北京各区县统计及津冀数量
    const districtMap = {};
    let bjTotal = 0;
    let tjTotal = 0;
    let hbTotal = 0;
    scenicsData.forEach(s => {
      if (s.province === '北京') {
        bjTotal++;
        const d = s.district || '其他';
        districtMap[d] = (districtMap[d] || 0) + 1;
      } else if (s.province === '天津') {
        tjTotal++;
      } else if (s.province === '河北') {
        hbTotal++;
      }
    });

    const bjList = Object.keys(districtMap).map(d => ({
      name: d,
      count: districtMap[d]
    })).sort((a, b) => b.count - a.count);

    this.setData({
      beijingDistricts: bjList,
      beijingCount: bjTotal,
      tianjinCount: tjTotal,
      hebeiCount: hbTotal
    });

    this.refreshScenicStatus();
  },

  /**
   * 刷新景点列表的动态状态（距离、可用性、核销进度）
   */
  refreshScenicStatus() {
    const userLoc = this.data.userLocation;
    const now = new Date();

    let availCount = 0;
    let vipCount = 0;
    let featuredCount = 0;

    const enrichedList = scenicsData.map(spot => {
      if (spot.is_vip_exclusive) vipCount++;
      if (spot.is_featured) featuredCount++;
      // 1. 可用状态诊断
      const avail = timeMatcher.checkScenicAvailability(spot, now);
      if (avail.status === 'available' || avail.status === 'need_booking') {
        availCount++;
      }

      // 2. 距离计算
      let distKm = null;
      if (userLoc && spot.latitude && spot.longitude) {
        distKm = locationUtil.getDistance(
          userLoc.latitude,
          userLoc.longitude,
          spot.latitude,
          spot.longitude
        );
      }

      // 3. 核销打卡使用状态
      const usage = storageUtil.getSpotUsage(spot);

      // 4. 时间段摘要文本
      const timeSummary = timeMatcher.formatTimeSummary(spot);

      return {
        ...spot,
        availability: avail,
        distanceKm: distKm,
        distanceFormatted: locationUtil.formatDistance(distKm),
        usage: usage,
        timeSummary: timeSummary
      };
    });

    // 全局统计
    const stats = storageUtil.getGlobalStats(enrichedList);

    this.setData({
      allScenics: enrichedList,
      availableCount: availCount,
      vipCount: vipCount,
      featuredCount: featuredCount,
      stats: stats
    });

    this.applyFilters();
  },

  /**
   * 核心筛选与排序过滤逻辑
   */
  applyFilters() {
    const {
      allScenics,
      searchKeyword,
      quotaFilter,
      timeFilter,
      provinceFilter,
      districtFilter,
      currentSort
    } = this.data;

    let result = allScenics.filter(spot => {
      // 1. 搜索词匹配
      if (searchKeyword) {
        const kw = searchKeyword.toLowerCase();
        const matchName = spot.name.toLowerCase().includes(kw);
        const matchDistrict = (spot.district || '').toLowerCase().includes(kw);
        const matchCity = (spot.city || '').toLowerCase().includes(kw);
        const matchAddress = (spot.address || '').toLowerCase().includes(kw);
        if (!matchName && !matchDistrict && !matchCity && !matchAddress) {
          return false;
        }
      }

      // 2. 次数/特色筛选 (核心诉求)
      if (quotaFilter === 'vip') {
        if (!spot.is_vip_exclusive) return false;
      } else if (quotaFilter === 'featured') {
        if (!spot.is_featured) return false;
      } else if (quotaFilter === 'unvisited') {
        if (spot.usage.usedCount > 0 || spot.usage.isExhausted) return false;
      } else if (quotaFilter === 'exhausted') {
        if (!spot.usage.isExhausted && spot.usage.usedCount === 0) return false;
      } else if (quotaFilter === 'unlimited') {
        if (!spot.usage.isUnlimited) return false;
      }

      // 3. 可用时间段筛选 (核心诉求)
      if (timeFilter === 'available') {
        if (spot.availability.status !== 'available' && spot.availability.status !== 'need_booking') {
          return false;
        }
      } else if (timeFilter === 'nobooking') {
        if (spot.availability.status !== 'available' || spot.booking_required) {
          return false;
        }
      } else if (timeFilter === 'early') {
        const hasEarly = (spot.date_ranges || []).some(r => r.label === '提前接待');
        if (!hasEarly) return false;
      } else if (timeFilter === 'upcoming') {
        if (spot.availability.status !== 'upcoming') return false;
      }

      // 4. 省市与区县筛选 (核心诉求)
      if (provinceFilter !== 'all') {
        if (spot.province !== provinceFilter) return false;
      }
      if (districtFilter) {
        if (spot.district !== districtFilter) return false;
      }

      return true;
    });

    // 5. 排序处理
    if (currentSort === 'distance') {
      result.sort((a, b) => {
        if (a.distanceKm === null) return 1;
        if (b.distanceKm === null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    } else if (currentSort === 'price_desc') {
      result.sort((a, b) => (b.price || 0) - (a.price || 0));
    } else if (currentSort === 'level') {
      const getLvScore = s => (s.level === '5A' ? 5 : s.level === '4A' ? 4 : s.level === '3A' ? 3 : 0);
      result.sort((a, b) => getLvScore(b) - getLvScore(a));
    }

    this.setData({
      filteredScenics: result
    });
  },

  // --- 交互事件处理 ---

  onSearchInput(e) {
    this.setData({
      searchKeyword: e.detail.value.trim()
    }, () => this.applyFilters());
  },

  onClearSearch() {
    this.setData({
      searchKeyword: ''
    }, () => this.applyFilters());
  },

  setQuotaFilter(e) {
    const val = e.currentTarget.dataset.val;
    this.setData({ quotaFilter: val }, () => this.applyFilters());
  },

  setTimeFilter(e) {
    const val = e.currentTarget.dataset.val;
    this.setData({ timeFilter: val }, () => this.applyFilters());
  },

  onSelectRegion(e) {
    const { key, prov, dist } = e.currentTarget.dataset;
    this.setData({
      selectedRegionKey: key,
      provinceFilter: prov || 'all',
      districtFilter: dist || ''
    }, () => this.applyFilters());
  },

  setProvinceFilter(e) {
    const val = e.currentTarget.dataset.val;
    this.setData({
      provinceFilter: val,
      districtFilter: '' // 切换省份时重置区县
    }, () => this.applyFilters());
  },

  setDistrictFilter(e) {
    const val = e.currentTarget.dataset.val;
    this.setData({ districtFilter: val }, () => this.applyFilters());
  },

  // 快捷看板点击过滤
  quickFilterAll() {
    this.resetFilters();
  },

  quickFilterAvailable() {
    this.setData({
      timeFilter: 'available',
      quotaFilter: 'all'
    }, () => this.applyFilters());
  },

  quickFilterRemaining() {
    this.setData({
      quotaFilter: 'unvisited'
    }, () => this.applyFilters());
  },

  quickFilterExhausted() {
    this.setData({
      quotaFilter: 'exhausted'
    }, () => this.applyFilters());
  },

  resetFilters() {
    this.setData({
      searchKeyword: '',
      quotaFilter: 'all',
      timeFilter: 'all',
      selectedRegionKey: 'all',
      provinceFilter: 'all',
      districtFilter: '',
      currentSort: 'default',
      currentSortLabel: '默认排序',
      sortShortLabel: '排序'
    }, () => this.applyFilters());
  },

  toggleSortMenu() {
    const options = ['默认智能排序', '离我最近 (GPS测距)', '门票价值从高到低 (回本快)', '景区等级 (5A/4A优先)'];
    const shortLabels = ['默认', '最近', '高价', '等级'];
    const keys = ['default', 'distance', 'price_desc', 'level'];

    wx.showActionSheet({
      itemList: options,
      success: res => {
        const idx = res.tapIndex;
        this.setData({
          currentSort: keys[idx],
          currentSortLabel: options[idx],
          sortShortLabel: shortLabels[idx]
        }, () => this.applyFilters());
      }
    });
  },

  refreshLocation() {
    wx.showLoading({ title: '定位中...' });
    // 清理缓存重取
    wx.removeStorageSync('user_last_location');
    locationUtil.getCurrentLocation().then(loc => {
      wx.hideLoading();
      this.setData({
        userLocation: loc,
        userLocationName: loc.isDefault ? '北京 (默认)' : '当前精准定位'
      });
      this.refreshScenicStatus();
      wx.showToast({ title: '定位已更新', icon: 'success' });
    });
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${id}`
    });
  },

  onQuickNav(e) {
    const spot = e.currentTarget.dataset.spot;
    locationUtil.openMapNavigation(spot);
  },

  // --- 打卡记账模态框 ---

  openCheckinModal(e) {
    const spot = e.currentTarget.dataset.spot;
    const todayStr = timeMatcher.formatDate(new Date());

    // iOS 上原生日期选择器会被自定义 tabBar 盖住，弹窗期间隐藏 tabBar
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: true });
    }

    this.setData({
      showCheckinModal: true,
      activeModalSpot: spot,
      checkinForm: {
        date: todayStr,
        costSaved: spot.price || 0,
        peopleCount: 1,
        remark: ''
      }
    });
  },

  closeCheckinModal() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: false });
    }
    this.setData({ showCheckinModal: false, activeModalSpot: null });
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
      const basePrice = this.data.activeModalSpot ? this.data.activeModalSpot.price : 0;
      this.setData({
        'checkinForm.peopleCount': p,
        'checkinForm.costSaved': p * basePrice
      });
    }
  },

  onPlusPeople() {
    const p = this.data.checkinForm.peopleCount + 1;
    const basePrice = this.data.activeModalSpot ? this.data.activeModalSpot.price : 0;
    this.setData({
      'checkinForm.peopleCount': p,
      'checkinForm.costSaved': p * basePrice
    });
  },

  onRemarkChange(e) {
    this.setData({ 'checkinForm.remark': e.detail.value });
  },

  submitCheckin() {
    const { activeModalSpot, checkinForm } = this.data;
    if (!activeModalSpot) return;

    storageUtil.addCheckin(activeModalSpot, checkinForm);

    wx.showToast({
      title: '打卡记录成功！',
      icon: 'success'
    });

    this.closeCheckinModal();
    this.refreshScenicStatus();
  },


  stopBubble() {
    // 阻止卡片冒泡
  }
});
