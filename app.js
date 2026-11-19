/**
 * app.js - 小程序全局逻辑
 */
const scenicsData = require('./data/scenics.js');
const locationUtil = require('./utils/location.js');
const storageUtil = require('./utils/storage.js');

App({
  globalData: {
    scenics: scenicsData,
    userLocation: null,
    cardSettings: null
  },

  onLaunch() {
    console.log(`[年卡管家] 初始化完成，已载入 ${scenicsData.length} 个年卡景区数据。`);

    // 读取年卡配置
    this.globalData.cardSettings = storageUtil.getCardSettings();

    // 尝试异步获取定位
    locationUtil.getCurrentLocation().then(loc => {
      this.globalData.userLocation = loc;
      if (this.locationReadyCallback) {
        this.locationReadyCallback(loc);
      }
    });
  }
});
