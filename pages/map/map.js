// pages/map/map.js
const scenicsData = require('../../data/scenics.js');
const locationUtil = require('../../utils/location.js');
const timeMatcher = require('../../utils/timeMatcher.js');
const storageUtil = require('../../utils/storage.js');

Page({
  data: {
    centerLat: 39.9042,
    centerLng: 116.4074,
    scale: 10,

    userLat: null,
    userLng: null,

    filterType: 'all', // all, available, unvisited, 5A
    selectedCity: 'beijing', // beijing, tianjin, hebei

    rawSpotMap: {},
    allMarkers: [],
    filteredMarkers: [],

    selectedSpot: null
  },

  onLoad() {
    this.mapCtx = wx.createMapContext('scenicMap', this);
    this.initMap();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 });
    }
    // 每次进入页面时重新根据核销数据刷新点位气泡
    if (Object.keys(this.data.rawSpotMap).length > 0) {
      this.refreshMarkerStates();
    }
  },

  initMap() {
    // 1. 定位自身
    locationUtil.getCurrentLocation().then(loc => {
      this.setData({
        userLat: loc.latitude,
        userLng: loc.longitude,
        centerLat: loc.latitude,
        centerLng: loc.longitude
      });
      this.buildMarkers();
    });
  },

  /**
   * 将 125 个有效景区转换为地图 Marker
   */
  buildMarkers() {
    const spotMap = {};
    const now = new Date();
    const userLat = this.data.userLat;
    const userLng = this.data.userLng;

    scenicsData.forEach((s, idx) => {
      const avail = timeMatcher.checkScenicAvailability(s, now);
      const usage = storageUtil.getSpotUsage(s);
      const timeSummary = timeMatcher.formatTimeSummary(s);

      let distKm = null;
      if (userLat && userLng && s.latitude && s.longitude) {
        distKm = locationUtil.getDistance(userLat, userLng, s.latitude, s.longitude);
      }

      spotMap[s.id] = {
        ...s,
        markerId: idx + 1,
        availability: avail,
        usage: usage,
        timeSummary: timeSummary,
        distanceKm: distKm,
        distanceFormatted: locationUtil.formatDistance(distKm)
      };
    });

    this.setData({ rawSpotMap: spotMap });
    this.refreshMarkerStates();
  },

  refreshMarkerStates() {
    const spotMap = this.data.rawSpotMap;
    const markers = [];

    Object.values(spotMap).forEach(s => {
      // 重新读取可能变化的打卡状态
      s.usage = storageUtil.getSpotUsage(s);

      // 气泡文本
      const stateIcon = s.usage.isExhausted ? '⚪' : (s.availability.status === 'available' ? '🟢' : '⏳');
      const calloutContent = `${stateIcon} ${s.name} ${s.level ? `(${s.level})` : ''}\n${s.price ? `¥${s.price}` : ''} · ${s.usage.statusLabel}`;

      markers.push({
        id: s.markerId,
        scenicId: s.id,
        latitude: s.latitude,
        longitude: s.longitude,
        title: s.name,
        width: 28,
        height: 28,
        iconPath: s.usage.isExhausted 
          ? '/images/marker_gray.png' 
          : (s.level === '5A' || s.level === '4A' ? '/images/marker_gold.png' : '/images/marker_blue.png'),
        callout: {
          content: calloutContent,
          color: '#1E293B',
          fontSize: 11,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: '#E2E8F0',
          bgColor: '#FFFFFF',
          padding: 6,
          display: 'BYCLICK'
        }
      });
    });

    this.setData({ allMarkers: markers });
    this.applyMarkerFilter();
  },

  applyMarkerFilter() {
    const { allMarkers, filterType, rawSpotMap } = this.data;

    let filtered = allMarkers.filter(m => {
      const spot = rawSpotMap[m.scenicId];
      if (!spot) return false;

      if (filterType === 'vip') {
        return spot.is_vip_exclusive;
      } else if (filterType === 'available') {
        return spot.availability.status === 'available' || spot.availability.status === 'need_booking';
      } else if (filterType === 'unvisited') {
        return !spot.usage.isExhausted && spot.usage.usedCount === 0;
      } else if (filterType === '5A') {
        return spot.level === '5A' || spot.level === '4A';
      }
      return true;
    });

    this.setData({ filteredMarkers: filtered });
  },

  setFilter(e) {
    const type = e.currentTarget.dataset.type;
    this.setData({ filterType: type }, () => {
      this.applyMarkerFilter();
    });
  },

  panToCity(e) {
    const city = e.currentTarget.dataset.city;
    this.setData({ selectedCity: city });

    let lat = 39.9042;
    let lng = 116.4074;
    let zoom = 10;

    if (city === 'tianjin') {
      lat = 39.1255;
      lng = 117.1901;
      zoom = 10;
    } else if (city === 'hebei') {
      lat = 38.8739;
      lng = 115.4645;
      zoom = 8;
    }

    this.setData({
      centerLat: lat,
      centerLng: lng,
      scale: zoom
    });
  },

  locateToUser() {
    if (this.data.userLat && this.data.userLng) {
      this.setData({
        centerLat: this.data.userLat,
        centerLng: this.data.userLng,
        scale: 12
      });
      wx.showToast({ title: '已定位到当前位置', icon: 'none' });
    } else {
      locationUtil.getCurrentLocation().then(loc => {
        this.setData({
          userLat: loc.latitude,
          userLng: loc.longitude,
          centerLat: loc.latitude,
          centerLng: loc.longitude,
          scale: 12
        });
      });
    }
  },

  onMarkerTap(e) {
    const markerId = e.detail.markerId;
    const targetMarker = this.data.allMarkers.find(m => m.id === markerId);
    if (!targetMarker) return;

    const spot = this.data.rawSpotMap[targetMarker.scenicId];
    if (spot) {
      this.setData({ selectedSpot: spot });
    }
  },

  onCalloutTap(e) {
    this.onMarkerTap(e);
  },

  closeSpotSheet() {
    this.setData({ selectedSpot: null });
  },

  onSheetNav() {
    if (!this.data.selectedSpot) return;
    locationUtil.openMapNavigation(this.data.selectedSpot);
  },

  onSheetDetail() {
    if (!this.data.selectedSpot) return;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${this.data.selectedSpot.id}`
    });
  }
});
