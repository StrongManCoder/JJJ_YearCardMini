/**
 * 地理位置与导航工具库
 */

// 地球半径 (km)
const EARTH_RADIUS = 6371;

/**
 * 角度转弧度
 */
function toRad(d) {
  return (d * Math.PI) / 180;
}

/**
 * 计算两个经纬度坐标之间的距离 (km)
 * @param {number} lat1 
 * @param {number} lng1 
 * @param {number} lat2 
 * @param {number} lng2 
 * @returns {number} 距离 (公里)
 */
function getDistance(lat1, lng1, lat2, lng2) {
  if (!lat1 || !lng1 || !lat2 || !lng2) return null;
  const radLat1 = toRad(lat1);
  const radLat2 = toRad(lat2);
  const deltaLat = radLat1 - radLat2;
  const deltaLng = toRad(lng1) - toRad(lng2);

  const s =
    2 *
    Math.asin(
      Math.sqrt(
        Math.pow(Math.sin(deltaLat / 2), 2) +
          Math.cos(radLat1) *
            Math.cos(radLat2) *
            Math.pow(Math.sin(deltaLng / 2), 2)
      )
    );
  return s * EARTH_RADIUS;
}

/**
 * 格式化距离显示
 * @param {number} distanceKm 
 * @returns {string} 比如 '850m' 或 '12.4km'
 */
function formatDistance(distanceKm) {
  if (distanceKm === null || distanceKm === undefined) return '';
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)}m`;
  }
  return `${distanceKm.toFixed(1)}km`;
}

/**
 * 获取当前用户位置 (微信定位)
 * 优先使用缓存或获取当前GPS
 */
function getCurrentLocation() {
  return new Promise((resolve) => {
    // 检查缓存
    const cached = wx.getStorageSync('user_last_location');
    if (cached && Date.now() - cached.time < 5 * 60 * 1000) {
      resolve(cached);
      return;
    }

    wx.getLocation({
      type: 'gcj02',
      success(res) {
        const loc = {
          latitude: res.latitude,
          longitude: res.longitude,
          time: Date.now()
        };
        wx.setStorageSync('user_last_location', loc);
        resolve(loc);
      },
      fail() {
        // 定位失败时默认以北京天安门为基准参考
        const defaultLoc = {
          latitude: 39.9042,
          longitude: 116.4074,
          isDefault: true
        };
        resolve(defaultLoc);
      }
    });
  });
}

/**
 * 打开微信内置地图导航
 * @param {Object} spot 景点对象
 */
function openMapNavigation(spot) {
  if (!spot || !spot.latitude || !spot.longitude) {
    wx.showToast({
      title: '暂无该景点精确坐标',
      icon: 'none'
    });
    return;
  }

  wx.openLocation({
    latitude: Number(spot.latitude),
    longitude: Number(spot.longitude),
    name: spot.name,
    address: spot.address || spot.name,
    scale: 16
  });
}

module.exports = {
  getDistance,
  formatDistance,
  getCurrentLocation,
  openMapNavigation
};
