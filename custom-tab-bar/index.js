// custom-tab-bar/index.js

Component({
  data: {
    selected: 0,
    hidden: false,
    list: [
      {
        pagePath: "/pages/index/index",
        iconPath: "/images/tabbar/hall.png",
        selectedIconPath: "/images/tabbar/hall_active.png",
        text: "景区大厅"
      },
      {
        pagePath: "/pages/map/map",
        iconPath: "/images/tabbar/map.png",
        selectedIconPath: "/images/tabbar/map_active.png",
        text: "地图寻景"
      },
      {
        pagePath: "/pages/records/records",
        iconPath: "/images/tabbar/records.png",
        selectedIconPath: "/images/tabbar/records_active.png",
        text: "我的足迹"
      },
      {
        pagePath: "/pages/mine/mine",
        iconPath: "/images/tabbar/mine.png",
        selectedIconPath: "/images/tabbar/mine_active.png",
        text: "年卡管家"
      }
    ]
  },

  methods: {
    switchTab(e) {
      const data = e.currentTarget.dataset;
      const url = data.path;
      const index = data.index;

      if (this.data.selected === index) return;

      // 触感反馈
      wx.vibrateShort({ type: 'light' });

      wx.switchTab({ url });
    }
  }
});
