/* 核壳分离适配层：集中对接 TapTap / 抖音小站 / 小红书 / 快手 Yoola / B站 Toy
 * 正式发布到对应平台时，只需修改此文件，不动核心玩法 game.js
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'sheep_escape_2027_save_v1';

  var PlatformAdapter = {
    env: 'web-demo',

    loadProgress: function () {
      try {
        var raw = global.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          return JSON.parse(raw);
        }
      } catch (e) {
        // 忽略受限沙箱错误
      }
      return { level: 1, coins: 0, bestCombo: 0, cleared: 0 };
    },

    saveProgress: function (data) {
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (e) {
        // 忽略受限沙箱错误
      }
    },

    /**
     * 激励点位统一回调接口
     * slotName: 'hint' | 'bomb' | 'revive' | 'triple_coins'
     */
    showRewarded: function (slotName, onSuccess) {
      var titles = {
        hint: '正在召唤放羊向导…',
        bomb: '正在点燃新春炮竹…',
        revive: '正在为你满血续命…',
        triple_coins: '正在派发 3 倍压岁钱…'
      };
      var modal = document.getElementById('adModal');
      var titleEl = document.getElementById('adTitle');
      var fillEl = document.getElementById('adProgressFill');

      if (!modal || !fillEl) {
        if (typeof onSuccess === 'function') onSuccess();
        return;
      }

      titleEl.textContent = titles[slotName] || '正在发放新春加成…';
      fillEl.style.width = '0%';
      modal.classList.remove('hidden');

      var progress = 0;
      var timer = setInterval(function () {
        progress += 10;
        fillEl.style.width = Math.min(progress, 100) + '%';
        if (progress >= 100) {
          clearInterval(timer);
          setTimeout(function () {
            modal.classList.add('hidden');
            if (typeof onSuccess === 'function') onSuccess();
          }, 120);
        }
      }, 95);
    },

    /**
     * 保存 3:4 战绩海报（小红书/抖音可在此替换为原生相册保存 API）
     */
    savePosterDataUrl: function (dataUrl, filename) {
      try {
        var a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename || 'sheep-escape-2027-poster.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return true;
      } catch (e) {
        return false;
      }
    }
  };

  global.PlatformAdapter = PlatformAdapter;
})(window);
