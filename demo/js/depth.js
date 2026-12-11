/* 2.5D 深度契约（三模块共用，勿改签名）
 * 逻辑坐标 (x, y)：x 横向推进方向，y 越大越靠近镜头（画面越下方）。
 * 屏幕投影：单位站在 (pos.x, pos.y) 的地面点上，按 y 映射纵深 d∈[0,1]。
 */
window.XY = window.XY || {};
XY.Depth = {
  HORIZON: 186,   // 地平线：y < HORIZON 画天，y > HORIZON 画透视地面
  FAR: 190,       // 最远（后场）逻辑 y
  NEAR: 375,      // 最近（前场）逻辑 y

  norm: function (y) {
    var n = (y - this.FAR) / (this.NEAR - this.FAR);
    return Math.max(0, Math.min(1, n));
  },

  // 单位整体缩放：后场 0.76 → 前场 1.06
  scale: function (y) {
    return 0.76 + 0.30 * this.norm(y);
  },

  // 地面软阴影（ellipse 扩散），r 为基准半径
  shadow: function (c, x, y, r) {
    var s = this.scale(y);
    c.fillStyle = 'rgba(30,27,22,.13)';
    c.beginPath();
    c.ellipse(x, y + r * 0.86 * s, r * 1.0 * s, r * 0.30 * s, 0, 0, Math.PI * 2);
    c.fill();
  }
};
