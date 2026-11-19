/**
 * 智能可用时间段与开放状态判定引擎
 */

/**
 * 格式化日期为 YYYY-MM-DD
 */
function formatDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 解析日期字符串
 */
function parseDate(str) {
  if (!str) return null;
  const parts = str.replace(/\./g, '-').split('-');
  if (parts.length === 3) {
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  return null;
}

/**
 * 获取两个日期相差的天数
 */
function diffDays(d1, d2) {
  const t1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate()).getTime();
  const t2 = new Date(d2.getFullYear(), d2.getMonth(), d2.getDate()).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

/**
 * 核心：计算景点在指定日期（默认今日）的可用状态
 * @param {Object} spot 
 * @param {Date} [targetDate] 可选目标日期，默认为当前系统日期
 * @returns {Object} 状态结果详情
 */
function checkScenicAvailability(spot, targetDate = new Date()) {
  const todayStr = formatDate(targetDate);
  const dayOfWeek = targetDate.getDay(); // 0 是周日, 1 是周一
  const month = targetDate.getMonth() + 1;

  const ranges = spot.date_ranges || [];
  let isWithinRange = false;
  let activeRange = null;
  let nextRange = null;
  let minStartDate = null;
  let maxEndDate = null;

  for (const r of ranges) {
    const sDate = parseDate(r.start);
    const eDate = parseDate(r.end);
    if (!sDate || !eDate) continue;

    if (!minStartDate || sDate < minStartDate) minStartDate = sDate;
    if (!maxEndDate || eDate > maxEndDate) maxEndDate = eDate;

    if (todayStr >= r.start && todayStr <= r.end) {
      isWithinRange = true;
      activeRange = r;
      break;
    } else if (todayStr < r.start) {
      if (!nextRange || sDate < parseDate(nextRange.start)) {
        nextRange = r;
      }
    }
  }

  // 1. 如果没有配置时间段，默认视为整年可用
  if (ranges.length === 0) {
    isWithinRange = true;
  }

  // 2. 判定具体状态
  let status = 'available'; // available, need_booking, upcoming, closed_today, holiday_limit, expired
  let statusText = '当前可用';
  let badgeClass = 'badge-success';
  let detailTip = '';

  // 优先检查特殊闭园/停业通告
  let isSpecialClosed = false;
  if (spot.special_notice) {
    const sn = spot.special_notice;
    if (/(?:正式闭园|闭店.*不接待|暂停营业|进入停航期)/.test(sn)) {
      status = 'closed_today';
      statusText = '临时闭园';
      badgeClass = 'badge-danger';
      detailTip = spot.special_notice;
      isSpecialClosed = true;
    } else if (sn.includes('工作日不营业')) {
      // 周一至周五闭馆，周六周日营业 (0是周日, 6是周六)
      if (dayOfWeek >= 1 && dayOfWeek <= 5) {
        status = 'closed_today';
        statusText = '工作日闭馆';
        badgeClass = 'badge-danger';
        detailTip = spot.special_notice;
        isSpecialClosed = true;
      }
    }
  }

  if (isSpecialClosed) {
    // 命中特殊闭馆，保持上述状态
  } else if (!isWithinRange) {
    if (nextRange) {
      const daysLeft = diffDays(targetDate, parseDate(nextRange.start));
      status = 'upcoming';
      statusText = daysLeft > 0 ? `${daysLeft}天后开放` : '即将开放';
      badgeClass = 'badge-warning';
      detailTip = `接待期将于 ${nextRange.start} 开始 (${nextRange.label})`;
    } else if (maxEndDate && todayStr > formatDate(maxEndDate)) {
      status = 'expired';
      statusText = '接待已结束';
      badgeClass = 'badge-disabled';
      detailTip = `已于 ${formatDate(maxEndDate)} 截止接待`;
    } else {
      status = 'upcoming';
      statusText = '未到接待期';
      badgeClass = 'badge-warning';
      detailTip = '请查看景区详细使用时间表';
    }
  } else {
    // 处于有效接待期内，检查周一闭馆或冬季闭园等限制
    if (spot.monday_closed && dayOfWeek === 1) {
      status = 'closed_today';
      statusText = '周一闭馆';
      badgeClass = 'badge-danger';
      detailTip = '该场馆每周一闭馆，请周二至周日前往';
    } else if (spot.winter_closed && (month >= 11 || month <= 3)) {
      status = 'closed_today';
      statusText = '冬季闭园';
      badgeClass = 'badge-info';
      detailTip = '该景区冬季不营业，预计春季恢复接待';
    } else if (spot.booking_required) {
      status = 'need_booking';
      statusText = '需提前预约';
      badgeClass = 'badge-primary';
      detailTip = spot.booking_notice || '需提前在官方公众号预约入园';
    } else {
      status = 'available';
      statusText = '免预约直接去';
      badgeClass = 'badge-success';
      detailTip = activeRange ? `${activeRange.label}进行中 (${activeRange.start} ~ ${activeRange.end})` : '接待中';
    }
  }

  return {
    status,
    statusText,
    badgeClass,
    detailTip,
    isWithinRange,
    activeRange,
    nextRange,
    todayStr
  };
}

/**
 * 格式化景区的可用时间段展示摘要
 * @param {Object} spot 
 * @returns {string} 如 "2027.01.01 - 2027.12.31" 或 "提前接待: 2026.09.01 - 2027.03.31"
 */
function formatTimeSummary(spot) {
  if (!spot.date_ranges || spot.date_ranges.length === 0) {
    return '2027年度全周期可用';
  }
  const parts = spot.date_ranges.map(r => {
    const label = r.label ? `[${r.label}] ` : '';
    return `${label}${r.start.replace(/-/g, '.')} ~ ${r.end.replace(/-/g, '.')}`;
  });
  return parts.join('； ');
}

module.exports = {
  formatDate,
  parseDate,
  diffDays,
  checkScenicAvailability,
  formatTimeSummary
};
